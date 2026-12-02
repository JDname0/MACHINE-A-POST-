/**
 * Base unique — `data/machine.db`. Source de vérité, comme dans les deux
 * machines à prospection : on n'a jamais deux vérités, et les données
 * volumineuses vivent ici plutôt qu'en markdown.
 *
 * Le semis est **déterministe** : relancer ne duplique rien, parce que les
 * créneaux portent une clé (entité + date + format + sujet). On peut donc
 * étendre le calendrier sans écraser ce qui a été écrit à la main.
 */

import { ouvrirBase, type Base } from './sqlite';
import { ENTITES, type EntiteSlug } from './marques';
import { auteurCourant } from './auteur';
import { CHEMIN_BASE, EN_SERVERLESS, MODE_FICHIERS, hydrater, sauvegardeDatee, sauvegarder } from './persistance';
import { deroule } from './calendrier';
import { ARTICLES, articlesDe, sujet, sujetsDe } from './sujets';
import { fabriquer } from './gabarits';
import { REVISIONS_SUJETS } from './sujets-revisions';
import { VIDEOS } from './videos';
import { POSTS_FONDATEUR } from './posts-fondateur';

/**
 * Initialisation au chargement du module — une fois par instance, dans un
 * contexte asynchrone. C'est ce qui permet à `db()` de rester **synchrone**
 * ensuite : tout le reste du code appelle `db()` sans `await`.
 *
 * Le semis est poussé vers le Blob **immédiatement**, et c'est le point
 * important : le calendrier est daté du jour du semis. Sans cette poussée, une
 * instance démarrée la semaine suivante sèmerait un calendrier décalé, et deux
 * visiteurs ne verraient pas les mêmes dates ni les mêmes identifiants.
 */
async function initialiser() {
  const niveau = await hydrater();
  // Mode fichiers (serveur à disque durable) : un instantané daté de la base
  // telle qu'elle est trouvée, avant que le démarrage (migrations, semis) ne
  // la touche.
  if (MODE_FICHIERS) await sauvegardeDatee(true);
  const d = ouvrirBase(CHEMIN_BASE);
  // Plusieurs processus Node peuvent servir l'application (Passenger) : on
  // attend un verrou au lieu d'échouer aussitôt sur « database is locked ».
  if (MODE_FICHIERS) d.pragma('busy_timeout = 5000');
  // WAL en local (plus rapide), DELETE en serverless : un instantané Blob doit
  // tenir dans un seul fichier, sinon on sauvegarde une base amputée.
  d.pragma(EN_SERVERLESS ? 'journal_mode = DELETE' : 'journal_mode = WAL');
  d.pragma('foreign_keys = ON');
  schema(d);
  migrer(d);
  const aSeme = semer(d);
  const articlesPoses = poserArticles(d);
  const carrouselsApprofondis = approfondirCarrousels(d);
  const pagesFinales = poserPagesFinales(d);
  const voix = poserVoixVeolt(d);
  const series = poserSeriesVeolt(d) + appliquerRevisions(d);
  const courts = raccourcirCarrousels(d);
  const recales = recalerMardiJeudiVeolt(d);
  const doublons = retirerDoublonsVeolt(d) + lancerLe7Decembre(d);
  if (aSeme || articlesPoses || carrouselsApprofondis || pagesFinales || voix || series || courts || recales || doublons) await sauvegarder();
  return { d, niveau };
}


function schema(d: Base) {
  d.exec(`
    CREATE TABLE IF NOT EXISTS publications (
      id INTEGER PRIMARY KEY,
      entite TEXT NOT NULL,
      format_slug TEXT NOT NULL,
      pilier TEXT NOT NULL,
      persona TEXT,
      sujet_ref TEXT,
      date_prevue TEXT NOT NULL,
      semaine INTEGER,
      phase TEXT,
      raison TEXT,
      statut TEXT NOT NULL DEFAULT 'brouillon',
      titre TEXT,
      accroche TEXT DEFAULT '',
      corps TEXT DEFAULT '',
      appel TEXT DEFAULT '',
      hashtags TEXT DEFAULT '',
      consignes_visuel TEXT DEFAULT '',
      preuve TEXT,
      indicateur TEXT,
      sous_forum TEXT,
      url_publiee TEXT,
      publie_le TEXT,
      cree_le TEXT NOT NULL DEFAULT (datetime('now')),
      maj_le TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (entite, date_prevue, format_slug, pilier)
    );

    CREATE TABLE IF NOT EXISTS metriques (
      id INTEGER PRIMARY KEY,
      publication_id INTEGER NOT NULL REFERENCES publications(id) ON DELETE CASCADE,
      impressions INTEGER,
      interactions INTEGER,
      clics INTEGER,
      duree_s REAL,
      note TEXT,
      releve_le TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS grappes (
      id INTEGER PRIMARY KEY,
      entite TEXT NOT NULL,
      nom TEXT NOT NULL,
      page_pilier TEXT NOT NULL,
      UNIQUE (entite, nom)
    );

    CREATE TABLE IF NOT EXISTS articles (
      id INTEGER PRIMARY KEY,
      entite TEXT NOT NULL,
      grappe_id INTEGER REFERENCES grappes(id) ON DELETE SET NULL,
      titre TEXT NOT NULL,
      requete TEXT NOT NULL,
      intention TEXT,
      statut TEXT NOT NULL DEFAULT 'a-ecrire',
      url TEXT,
      mots INTEGER,
      top10 INTEGER DEFAULT 0,
      cite_par_ia INTEGER DEFAULT 0,
      maj_le TEXT,
      UNIQUE (entite, titre)
    );

    CREATE TABLE IF NOT EXISTS backlinks (
      id INTEGER PRIMARY KEY,
      entite TEXT NOT NULL,
      domaine TEXT NOT NULL,
      type TEXT NOT NULL,
      priorite INTEGER NOT NULL DEFAULT 3,
      contact TEXT,
      statut TEXT NOT NULL DEFAULT 'a-contacter',
      note TEXT,
      url TEXT,
      UNIQUE (entite, domaine)
    );

    CREATE TABLE IF NOT EXISTS campagnes (
      id INTEGER PRIMARY KEY,
      entite TEXT NOT NULL,
      nom TEXT NOT NULL,
      canal TEXT NOT NULL,
      objectif TEXT,
      audience TEXT,
      budget REAL,
      debut TEXT,
      fin TEXT,
      statut TEXT NOT NULL DEFAULT 'projet',
      note TEXT,
      UNIQUE (entite, nom)
    );

    CREATE TABLE IF NOT EXISTS campagne_releves (
      id INTEGER PRIMARY KEY,
      campagne_id INTEGER NOT NULL REFERENCES campagnes(id) ON DELETE CASCADE,
      depense REAL,
      impressions INTEGER,
      clics INTEGER,
      conversations INTEGER,
      releve_le TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sous_forums (
      id INTEGER PRIMARY KEY,
      nom TEXT NOT NULL UNIQUE,
      regle TEXT NOT NULL,
      plafond_jours INTEGER,
      promotion_interdite INTEGER NOT NULL DEFAULT 0,
      dernier_post TEXT,
      note TEXT
    );

    CREATE TABLE IF NOT EXISTS connexions (
      id INTEGER PRIMARY KEY,
      entite TEXT NOT NULL,
      reseau TEXT NOT NULL,
      barreau INTEGER NOT NULL DEFAULT 1,
      note TEXT,
      maj_le TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (entite, reseau)
    );

    CREATE TABLE IF NOT EXISTS medias (
      id INTEGER PRIMARY KEY,
      entite TEXT NOT NULL,
      cle TEXT NOT NULL UNIQUE,
      nom TEXT NOT NULL,
      type_mime TEXT NOT NULL,
      octets INTEGER NOT NULL,
      largeur INTEGER,
      hauteur INTEGER,
      duree_s REAL,
      legende TEXT,
      publication_id INTEGER REFERENCES publications(id) ON DELETE SET NULL,
      cree_le TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Réécritures proposées par l'IA. Elles n'entrent dans le brouillon que
    -- sur « Adopter » : la publication elle-même n'est jamais modifiée ici.
    CREATE TABLE IF NOT EXISTS propositions_ia (
      id INTEGER PRIMARY KEY,
      publication_id INTEGER NOT NULL REFERENCES publications(id) ON DELETE CASCADE,
      accroche TEXT NOT NULL DEFAULT '',
      corps TEXT NOT NULL DEFAULT '',
      appel TEXT NOT NULL DEFAULT '',
      hashtags TEXT NOT NULL DEFAULT '',
      note TEXT,
      consigne TEXT,
      statut TEXT NOT NULL DEFAULT 'en-attente',
      cree_le TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Réglages choisis dans l'interface (clé → valeur). Ex. : quand produire
    -- les vidéos (la veille, trois jours avant…), et comment (bouton, rappel, auto).
    CREATE TABLE IF NOT EXISTS reglages (
      cle TEXT PRIMARY KEY,
      valeur TEXT NOT NULL
    );

    -- Commentaires de validation (ajout du 18/11/2026) : le fil d'échange sur
    -- un post entre celui qui l'écrit et celui qui le valide. Un commentaire
    -- ne modifie jamais le post ; « résolu » le range sans l'effacer.
    -- Liens de partage d'un média (25/11/2026) : 2 h, 30 jours ou permanents,
    -- révocables un par un. Le jeton est aléatoire ; la route publique /p/<jeton>
    -- sert le fichier tant que le lien n'est ni expiré ni révoqué.
    CREATE TABLE IF NOT EXISTS liens_partage (
      id INTEGER PRIMARY KEY,
      entite TEXT NOT NULL,
      media_id INTEGER NOT NULL REFERENCES medias(id) ON DELETE CASCADE,
      jeton TEXT NOT NULL UNIQUE,
      duree TEXT NOT NULL,
      expire_le TEXT,
      revoque_le TEXT,
      cree_le TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS commentaires (
      id INTEGER PRIMARY KEY,
      publication_id INTEGER NOT NULL REFERENCES publications(id) ON DELETE CASCADE,
      entite TEXT NOT NULL,
      auteur TEXT,
      texte TEXT NOT NULL,
      resolu INTEGER NOT NULL DEFAULT 0,
      le TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Relevés SEO datés (ajout du 18/11/2026) : chaque saisie sur la page SEO
    -- (position, top 10, citation IA d'un article ; état d'un lien) laisse une
    -- ligne datée. C'est ce qui permet au rapport mensuel de montrer
    -- l'évolution d'un mois sur l'autre. Un mois sans ligne = non disponible.
    CREATE TABLE IF NOT EXISTS seo_releves (
      id INTEGER PRIMARY KEY,
      entite TEXT NOT NULL,
      article_id INTEGER REFERENCES articles(id) ON DELETE CASCADE,
      backlink_id INTEGER REFERENCES backlinks(id) ON DELETE CASCADE,
      position INTEGER,
      top10 INTEGER,
      cite_par_ia INTEGER,
      statut TEXT,
      releve_le TEXT NOT NULL DEFAULT (date('now'))
    );
    CREATE INDEX IF NOT EXISTS seo_releves_mois ON seo_releves (entite, releve_le);

    CREATE TABLE IF NOT EXISTS journal (
      id INTEGER PRIMARY KEY,
      entite TEXT,
      action TEXT NOT NULL,
      detail TEXT,
      le TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

/**
 * Colonnes ajoutées après coup.
 *
 * `CREATE TABLE IF NOT EXISTS` ne touche pas une table qui existe déjà : sur
 * une base en production — et l'instantané du Blob en est une — la colonne
 * manquerait, et chaque lecture tomberait. D'où cette reprise, qui coûte une
 * lecture de `table_info` au démarrage.
 */
function migrer(d: Base) {
  const ajouts: Array<[string, string, string]> = [
    ['medias', 'duree_s', 'REAL'],
    // D'où vient le fichier : 'apporte' (déposé), 'genere' (visuel de l'outil),
    // 'video' (montée dans le studio). C'est la mémoire des visuels.
    ['medias', 'origine', "TEXT NOT NULL DEFAULT 'apporte'"],
    // Signature du contenu d'un visuel généré : évite d'en mémoriser deux fois le même.
    ['medias', 'empreinte', 'TEXT'],
    // Rang d'un fichier dans un post fourni (« livrable ») : l'ordre des pages
    // d'un carrousel fait ailleurs. Vide pour tout le reste.
    ['medias', 'ordre', 'INTEGER'],
    // Le lien a publier, celui qui porte la reference du post. Sans lui, un
    // post ne peut rien prouver : voir `suite-veolt.ts`.
    ['publications', 'lien_suivi', 'TEXT'],
    // Heure de publication prévue (« 08:30 »), facultative. Sans elle, les
    // rappels .ics gardent l'heure par défaut. Ajout du 18/11/2026.
    ['publications', 'heure_prevue', 'TEXT'],
    // Envoi par API en cours (horodatage) : verrou en base contre le double
    // envoi d'un même post (deux clics, deux onglets, deux personnes, deux
    // processus). Vide le reste du temps. Ajout du 25/11/2026.
    ['publications', 'envoi_en_cours', 'TEXT'],
    // Qui a fait l'action : 'direction' ou 'equipe' (deux comptes, 25/11/2026).
    // Vide pour ce que fait la machine elle-même (démarrage, semis).
    ['journal', 'auteur', 'TEXT'],
  ];
  for (const [table, colonne, type] of ajouts) {
    const colonnes = d.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (colonnes.length === 0 || colonnes.some((c) => c.name === colonne)) continue;
    try {
      d.exec(`ALTER TABLE ${table} ADD COLUMN ${colonne} ${type}`);
    } catch (e) {
      // Deux processus qui démarrent sur le même fichier — le `next build`
      // en lance plusieurs — peuvent lire `table_info` avant que l'autre
      // n'ait ajouté la colonne. Le perdant n'a rien à faire.
      if (!/duplicate column name/i.test((e as Error).message)) throw e;
    }
  }
}

/**
 * Les créneaux « blog » semés avant l'écriture des articles (11/11/2026)
 * reprenaient six sujets courts — le même article jusqu'à dix fois, ce qui
 * aurait publié du contenu dupliqué. Chaque créneau reçoit désormais un
 * article du plan de référencement (`articles-*.ts`), dans l'ordre du
 * calendrier.
 *
 * Gardé, parce qu'il réécrit du contenu : seulement les brouillons du
 * calendrier dont le texte est encore **exactement** celui que le moule tire
 * de leur sujet — rien de retouché à la main n'est touché. Un post qui porte
 * déjà un article est ignoré : la migration ne joue qu'une fois par post.
 * Chaque remplacement est tracé au journal avec la référence d'origine.
 */
function poserArticles(d: Base): number {
  const refsArticles = new Set([...ARTICLES.veolt, ...ARTICLES.magistria].map((a) => a.ref));
  let poses = 0;
  for (const ent of ENTITES) {
    const posts = d
      .prepare(
        "SELECT * FROM publications WHERE entite=? AND format_slug='blog-article' AND semaine IS NOT NULL ORDER BY date_prevue, id",
      )
      .all(ent.slug) as Array<Record<string, string | null> & { id: number }>;
    const dejaPris = new Set(
      (d.prepare("SELECT sujet_ref FROM publications WHERE entite=? AND format_slug='blog-article'").all(ent.slug) as Array<{
        sujet_ref: string | null;
      }>).map((x) => x.sujet_ref),
    );
    const libres = articlesDe(ent.slug).filter((a) => !dejaPris.has(a.ref));
    for (const p of posts) {
      if (!libres.length) break;
      if (p.statut !== 'brouillon' || !p.sujet_ref || refsArticles.has(p.sujet_ref)) continue;
      const ancien = sujet(p.sujet_ref);
      if (!ancien) continue;
      const avant = fabriquer(ancien, 'blog-article', ent.slug);
      const intact =
        [avant.titre ?? ancien.titre, avant.accroche, avant.corps, avant.appel, avant.hashtags].join('\u0000') ===
        [p.titre, p.accroche, p.corps, p.appel, p.hashtags].join('\u0000');
      if (!intact) continue;
      const a = libres.shift()!;
      const b = fabriquer(a, 'blog-article', ent.slug);
      d.prepare(
        `UPDATE publications SET sujet_ref=?, pilier=?, persona=?, titre=?, accroche=?, corps=?, appel=?, hashtags=?,
           consignes_visuel=?, preuve=?, indicateur=?, maj_le=datetime('now') WHERE id=?`,
      ).run(a.ref, a.pilier, a.persona, b.titre ?? a.titre, b.accroche, b.corps, b.appel, b.hashtags, b.consignesVisuel.join('\n'), a.preuve, a.indicateur, p.id);
      d.prepare('INSERT INTO journal (entite, action, detail) VALUES (?, ?, ?)').run(
        ent.slug,
        'article posé sur le calendrier',
        `publication ${p.id} (${p.date_prevue}) : sujet ${p.sujet_ref} → article ${a.ref} « ${a.titre} »`,
      );
      poses++;
    }
  }
  return poses;
}

/**
 * Veolt (25/11/2026) : les carrousels prennent leurs pages écrites pour le
 * format (`carrousels-veolt.ts`, 10 à 11 pages au lieu de 6 à 8). Seulement les
 * brouillons **non retouchés** — leur texte est encore exactement celui que le
 * moule produisait avant —, comme `poserArticles`. Un carrousel retouché garde
 * son texte : « Régénérer le texte » sur sa fiche le met à jour si on le veut.
 * Tracé au journal, une ligne par post. Relancer ne refait rien.
 */
function approfondirCarrousels(d: Base): number {
  let faits = 0;
  const posts = d
    .prepare("SELECT * FROM publications WHERE entite='veolt' AND format_slug IN ('li-carrousel','ig-carrousel') AND statut='brouillon'")
    .all() as Array<Record<string, string | null> & { id: number }>;
  for (const p of posts) {
    if (!p.sujet_ref) continue;
    const s = sujet(p.sujet_ref);
    if (!s) continue;
    const fmt = p.format_slug as 'li-carrousel' | 'ig-carrousel';
    const avant = fabriquer(s, fmt, 'veolt', { sansPagesEcrites: true, sansVoix: true });
    const apres = fabriquer(s, fmt, 'veolt', { sansPageFinale: true, sansVoix: true });
    if (apres.corps === avant.corps || p.corps === apres.corps) continue;
    const intact = [avant.accroche, avant.corps, avant.appel].join('\u0000') === [p.accroche, p.corps, p.appel].join('\u0000');
    if (!intact) continue;
    d.prepare("UPDATE publications SET corps=?, consignes_visuel=?, maj_le=datetime('now') WHERE id=?").run(
      apres.corps,
      apres.consignesVisuel.join('\n'),
      p.id,
    );
    const n = [...apres.corps.matchAll(/PAGE\s+\d+/g)].length;
    d.prepare('INSERT INTO journal (entite, action, detail) VALUES (?, ?, ?)').run(
      'veolt',
      'carrousel approfondi',
      `publication ${p.id} (${p.date_prevue}) : ${n} pages écrites pour le format, au lieu du corps du sujet`,
    );
    faits++;
  }
  return faits;
}

/**
 * Veolt (25/11/2026, suite) : la page « version finale, en situation » avant
 * « À retenir » (`PAGES_FINALES_VEOLT`). Même règle que l'approfondissement :
 * seulement les brouillons dont le texte est encore exactement celui du moule
 * sans cette page. Un carrousel retouché garde son texte. Relancer ne refait rien.
 */
function poserPagesFinales(d: Base): number {
  let faits = 0;
  const posts = d
    .prepare("SELECT * FROM publications WHERE entite='veolt' AND format_slug IN ('li-carrousel','ig-carrousel') AND statut='brouillon'")
    .all() as Array<Record<string, string | null> & { id: number }>;
  for (const p of posts) {
    if (!p.sujet_ref) continue;
    const s = sujet(p.sujet_ref);
    if (!s) continue;
    const fmt = p.format_slug as 'li-carrousel' | 'ig-carrousel';
    const avant = fabriquer(s, fmt, 'veolt', { sansPageFinale: true, sansVoix: true });
    const apres = fabriquer(s, fmt, 'veolt', { sansVoix: true });
    if (apres.corps === avant.corps || p.corps === apres.corps) continue;
    const intact = [avant.accroche, avant.corps, avant.appel].join('\u0000') === [p.accroche, p.corps, p.appel].join('\u0000');
    if (!intact) continue;
    d.prepare("UPDATE publications SET corps=?, consignes_visuel=?, maj_le=datetime('now') WHERE id=?").run(apres.corps, apres.consignesVisuel.join('\n'), p.id);
    d.prepare('INSERT INTO journal (entite, action, detail) VALUES (?, ?, ?)').run(
      'veolt',
      'carrousel : version finale',
      `publication ${p.id} (${p.date_prevue}) : page « en situation » ajoutée avant « À retenir »`,
    );
    faits++;
  }
  return faits;
}

/**
 * Veolt (25/11/2026, suite) : la voix plus humaine et les emojis mesurés
 * (`voixVeolt`, `gabarits.ts`) sur les posts LinkedIn, Instagram et TikTok.
 * Seulement les brouillons au texte encore exactement celui du moule sans
 * cette voix ; un post retouché garde son texte. Relancer ne refait rien.
 */
function poserVoixVeolt(d: Base): number {
  let faits = 0;
  const posts = d
    .prepare("SELECT * FROM publications WHERE entite='veolt' AND statut='brouillon' AND (format_slug LIKE 'li-%' OR format_slug LIKE 'ig-%' OR format_slug LIKE 'tiktok-%')")
    .all() as Array<Record<string, string | null> & { id: number }>;
  for (const p of posts) {
    if (!p.sujet_ref) continue;
    const s = sujet(p.sujet_ref);
    if (!s) continue;
    const fmt = p.format_slug as Parameters<typeof fabriquer>[1];
    const avant = fabriquer(s, fmt, 'veolt', { sansVoix: true });
    const apres = fabriquer(s, fmt, 'veolt');
    const cle = (b: { accroche: string | null; corps: string | null; appel: string | null }) => [b.accroche, b.corps, b.appel].join('\u0000');
    if (cle(avant) === cle(apres) || cle(p as never) === cle(apres) || cle(p as never) !== cle(avant)) continue;
    d.prepare("UPDATE publications SET accroche=?, corps=?, appel=?, maj_le=datetime('now') WHERE id=?").run(apres.accroche, apres.corps, apres.appel, p.id);
    d.prepare('INSERT INTO journal (entite, action, detail) VALUES (?, ?, ?)').run(
      'veolt',
      'texte : voix humaine',
      `publication ${p.id} (${p.format_slug}, ${p.date_prevue}) : phrase de ton et emojis mesurés`,
    );
    faits++;
  }
  return faits;
}

/**
 * Carrousels Veolt raccourcis (25/11/2026, 22 h 30) : 7 pages au plus, une
 * image par page, sous-textes réécrits. Un brouillon (ou un post « à relire »)
 * dont le texte est encore celui de la première version — avec ou sans la voix
 * — prend la version courte. Un post retouché, validé ou publié garde le sien ;
 * le superviseur qualité le signale alors (page Qualité).
 */
function raccourcirCarrousels(d: Base): number {
  let faits = 0;
  const posts = d
    .prepare("SELECT * FROM publications WHERE entite='veolt' AND statut IN ('brouillon','a-relire') AND format_slug IN ('li-carrousel','ig-carrousel')")
    .all() as Array<Record<string, string | null> & { id: number }>;
  const cle = (b: { accroche: string | null; corps: string | null; appel: string | null }) => [b.accroche, b.corps, b.appel].join('\u0000');
  for (const p of posts) {
    if (!p.sujet_ref) continue;
    const s = sujet(p.sujet_ref);
    if (!s) continue;
    const fmt = p.format_slug as Parameters<typeof fabriquer>[1];
    // La première version du carrousel, écrite sur le sujet actuel ou sur sa
    // version précédente (`sujets-revisions.ts`, ex. un titre corrigé).
    const sujets = [s, REVISIONS_SUJETS[p.sujet_ref]].filter((x): x is NonNullable<typeof x> => !!x);
    const anciens = sujets
      .flatMap((x) => ([true, 'b'] as const).flatMap((v) => [fabriquer(x, fmt, 'veolt', { carrouselV1: v }), fabriquer(x, fmt, 'veolt', { carrouselV1: v, sansVoix: true })]))
      .map(cle);
    if (!anciens.includes(cle(p as never))) continue;
    const b = fabriquer(s, fmt, 'veolt');
    if (cle(b) === cle(p as never)) continue;
    d.prepare("UPDATE publications SET titre=?, accroche=?, corps=?, appel=?, maj_le=datetime('now') WHERE id=?").run(b.titre ?? p.titre, b.accroche, b.corps, b.appel, p.id);
    const n = (b.corps.match(/^PAGE \d+/gm) ?? []).length;
    d.prepare('INSERT INTO journal (entite, action, detail) VALUES (?, ?, ?)').run(
      'veolt',
      'carrousel : version courte',
      `publication ${p.id} (${p.format_slug}, ${p.date_prevue}) : ${n} pages, une image par page, sous-textes réécrits`,
    );
    faits++;
  }
  return faits;
}

/**
 * Un sujet réécrit (`sujets-revisions.ts` garde l'ancienne version) : les
 * brouillons dont le texte est encore celui de l'ancienne version, avec ou
 * sans la voix, prennent la nouvelle. Un post retouché garde son texte.
 */
function appliquerRevisions(d: Base): number {
  let faits = 0;
  for (const [ref, ancien] of Object.entries(REVISIONS_SUJETS)) {
    const s = sujet(ref);
    if (!s) continue;
    // Un titre corrigé suit sur les posts pas encore validés qui portent l'ancien.
    if (ancien.titre !== s.titre) {
      const r = d
        .prepare("UPDATE publications SET titre=?, maj_le=datetime('now') WHERE sujet_ref=? AND titre=? AND statut IN ('brouillon','a-relire')")
        .run(s.titre, ref, ancien.titre);
      if (r.changes) d.prepare('INSERT INTO journal (entite, action, detail) VALUES (?, ?, ?)').run(s.ref.startsWith('m-') ? 'magistria' : 'veolt', 'titre revu', `${r.changes} post(s) du sujet ${ref} : « ${ancien.titre} » → « ${s.titre} »`);
    }
    const posts = d.prepare("SELECT * FROM publications WHERE sujet_ref=? AND statut='brouillon'").all(ref) as Array<Record<string, string | null> & { id: number }>;
    for (const p of posts) {
      const fmt = p.format_slug as Parameters<typeof fabriquer>[1];
      const ent = p.entite as EntiteSlug;
      const cle = (b: { accroche: string | null; corps: string | null; appel: string | null }) => [b.accroche, b.corps, b.appel].join('\u0000');
      const anciens = [fabriquer(ancien, fmt, ent), fabriquer(ancien, fmt, ent, { sansVoix: true })].map(cle);
      if (!anciens.includes(cle(p as never))) continue;
      const b = fabriquer(s, fmt, ent);
      if (cle(b) === cle(p as never)) continue;
      d.prepare("UPDATE publications SET accroche=?, corps=?, appel=?, maj_le=datetime('now') WHERE id=?").run(b.accroche, b.corps, b.appel, p.id);
      d.prepare('INSERT INTO journal (entite, action, detail) VALUES (?, ?, ?)').run(p.entite, 'texte revu', `publication ${p.id} (${p.format_slug}) : nouvelle version du sujet ${ref}`);
      faits++;
    }
  }
  return faits;
}

/**
 * Veolt (25/11/2026, suite) : les séries tirées de veolt.fr
 * (`sujets-series-veolt.ts`) prennent les créneaux **en doublon** des
 * semaines 4 à 10 — le carrousel LinkedIn, le Reel et le TikTok qui
 * répétaient le même post qu'une semaine précédente. Seulement un brouillon
 * non retouché (texte encore celui du moule) dont le même sujet, au même
 * format, est déjà au calendrier plus tôt : la première occurrence reste.
 * Les anciennes vidéos et visuels du post sont détachés (pas supprimés : ils
 * restent dans la médiathèque). Tracé au journal ; relancer ne refait rien.
 */
function poserSeriesVeolt(d: Base): number {
  const PAR_SEMAINE: Record<number, string> = { 4: 'v-vf-2', 5: 'v-vf-1', 6: 'v-vf-5', 7: 'v-vf-3', 8: 'v-vf-4', 9: 'v-vf-6', 10: 'v-vf-7' };
  const posts = d
    .prepare(
      `SELECT * FROM publications WHERE entite='veolt' AND statut='brouillon' AND semaine BETWEEN 4 AND 10
        AND format_slug IN ('li-carrousel','ig-reel','tiktok-video') ORDER BY date_prevue, id`,
    )
    .all() as Array<Record<string, string | null> & { id: number; semaine: number }>;
  const avant = d.prepare("SELECT 1 FROM publications WHERE entite='veolt' AND sujet_ref=? AND format_slug=? AND date_prevue<? AND id<>?");
  let faits = 0;
  for (const p of posts) {
    const nouveau = PAR_SEMAINE[p.semaine];
    if (!nouveau || !p.sujet_ref || p.sujet_ref === nouveau) continue;
    const ancien = sujet(p.sujet_ref);
    const s = sujet(nouveau);
    if (!ancien || !s) continue;
    if (!avant.get(p.sujet_ref, p.format_slug, p.date_prevue, p.id)) continue; // pas un doublon : on garde
    const fmt = p.format_slug as Parameters<typeof fabriquer>[1];
    const cle = (b: { accroche: string | null; corps: string | null; appel: string | null }) => [b.accroche, b.corps, b.appel].join('\u0000');
    // Le texte de la machine, quelle que soit la version : courte ou première
    // version des carrousels (`carrouselV1`), avec ou sans la voix.
    const moules = [{}, { sansVoix: true }, { carrouselV1: true }, { carrouselV1: true, sansVoix: true }, { carrouselV1: 'b' as const }, { carrouselV1: 'b' as const, sansVoix: true }].map((o) => cle(fabriquer(ancien, fmt, 'veolt', o)));
    if (!moules.includes(cle(p as never))) continue; // retouché : on garde
    const b = fabriquer(s, fmt, 'veolt');
    d.prepare(
      `UPDATE publications SET sujet_ref=?, persona=?, titre=?, accroche=?, corps=?, appel=?, hashtags=?, consignes_visuel=?,
         preuve=?, indicateur=?, maj_le=datetime('now') WHERE id=?`,
    ).run(nouveau, s.persona, b.titre ?? s.titre, b.accroche, b.corps, b.appel, b.hashtags, b.consignesVisuel.join('\n'), s.preuve, s.indicateur, p.id);
    d.prepare(
      "UPDATE medias SET publication_id=NULL, legende=TRIM(COALESCE(legende,'') || ' (détaché le 25/11/2026 : sujet du post remplacé)') WHERE publication_id=? AND origine IN ('video','genere')",
    ).run(p.id);
    d.prepare('INSERT INTO journal (entite, action, detail) VALUES (?, ?, ?)').run(
      'veolt',
      'série posée',
      `publication ${p.id} (${p.format_slug}, ${p.date_prevue}) : doublon de « ${ancien.titre} » → « ${s.titre} »`,
    );
    faits++;
  }
  return faits;
}

/**
 * Le calendrier Veolt démarre le lundi 7 décembre 2026 (décision de Jonathan,
 * le 02/12 : rien n'avait été publié depuis le 25/11). **Une seule fois**,
 * marque au journal ; MagistrIA n'est pas touché. Deux gestes :
 *  1. chaque post du calendrier garde sa semaine et son jour de semaine, la
 *     semaine 1 devient celle du 7 décembre (même calcul que « Recaler ») ;
 *     (un post hors des jours de la règle — blog le lundi, réseaux du mardi au
 *     jeudi — prend le jour de son format) ;
 *  2. la vidéo de présentation ouvre la série : un post LinkedIn, un Reel et
 *     un TikTok le lundi 7 décembre, jour du lancement, en brouillon — c'est
 *     le fil conducteur, tout le reste s'y réfère.
 * Un post publié ne bouge jamais ; un post abandonné suit, pour rester à sa place.
 */
function lancerLe7Decembre(d: Base): number {
  const MARQUE = 'calendrier : départ le 7 décembre 2026';
  if (d.prepare("SELECT 1 FROM journal WHERE entite='veolt' AND action=?").get(MARQUE)) return 0;
  const DEPART = '2026-12-07';
  const jourIso = (s: string) => new Date(`${s}T12:00:00Z`);
  const ajouter = (s: string, n: number) => {
    const x = jourIso(s);
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  };
  const lignes = d
    .prepare("SELECT id, date_prevue, semaine FROM publications WHERE entite='veolt' AND semaine IS NOT NULL AND statut != 'publie'")
    .all() as Array<{ id: number; date_prevue: string; semaine: number }>;
  // Jour de semaine gardé s'il respecte la règle (blog le lundi, réseaux du
  // mardi au jeudi). Sinon — la semaine 1, lancée un mercredi, avait des posts
  // jusqu'au samedi — le post prend le jour de son format.
  const formats = new Map(
    (d.prepare("SELECT id, format_slug, pilier FROM publications WHERE entite='veolt'").all() as Array<{ id: number; format_slug: string; pilier: string }>).map((x) => [x.id, x]),
  );
  const occupes = new Set<string>();
  const cibles = [...lignes]
    .sort((a, b) => a.date_prevue.localeCompare(b.date_prevue) || a.id - b.id)
    .map((l) => {
      const f = formats.get(l.id)!;
      const blog = f.format_slug === 'blog-article';
      const actuel = (jourIso(l.date_prevue).getUTCDay() + 6) % 7;
      const voulus = blog
        ? [0]
        : actuel >= 1 && actuel <= 3
          ? [actuel, 1, 3, 2]
          : f.format_slug === 'li-texte-image' || f.format_slug === 'ig-reel'
            ? [1, 3, 2]
            : f.format_slug === 'tiktok-video' || f.format_slug === 'ig-video'
              ? [3, 2, 1]
              : [2, 3, 1];
      let date = '';
      for (const j of voulus) {
        date = ajouter(DEPART, (l.semaine - 1) * 7 + j);
        if (!occupes.has(`${date}|${f.format_slug}|${f.pilier}`)) break;
      }
      occupes.add(`${date}|${f.format_slug}|${f.pilier}`);
      return [l.id, date] as const;
    });
  // En deux temps : la contrainte d'unicité (date, format, pilier) refuserait un décalage ligne à ligne.
  const temp = d.prepare("UPDATE publications SET date_prevue = '~' || id WHERE id = ?");
  const finale = d.prepare("UPDATE publications SET date_prevue = ?, maj_le = datetime('now') WHERE id = ?");
  for (const [id] of cibles) temp.run(id);
  for (const [id, date] of cibles) finale.run(date, id);

  const pris = d.prepare("SELECT 1 FROM publications WHERE entite='veolt' AND date_prevue=? AND format_slug=? AND pilier=?");
  const existe = d.prepare("SELECT 1 FROM publications WHERE entite='veolt' AND sujet_ref=? AND format_slug=?");
  const HEURE: Record<string, string> = { 'li-video': '16:00', 'ig-reel': '18:00', 'tiktok-video': '19:00' };
  let poses = 0;
  for (const ref of ['vid-v-intro', 'vid-v-intro-ig', 'vid-v-intro-tt']) {
    const s = VIDEOS.find((v) => v.ref === ref && v.entite === 'veolt');
    if (!s || existe.get(ref, s.formatSlug)) continue;
    let jour = DEPART;
    for (let k = 0; k < 14 && pris.get(jour, s.formatSlug, s.pilier); k++) jour = ajouter(jour, 1);
    const [accroche, ...suite] = s.legende.split('\n\n');
    const titre = s.titre.replace(/^TikTok · /, '').replace(/ \(Instagram\)$/, '');
    d.prepare(
      `INSERT INTO publications (entite, format_slug, pilier, persona, sujet_ref, date_prevue, heure_prevue, semaine, phase, raison,
        statut, titre, accroche, corps, appel, hashtags, consignes_visuel, preuve, indicateur)
       VALUES ('veolt',?,?,NULL,?,?,?,NULL,NULL,?, 'brouillon', ?,?,?,'','','',NULL,?)`,
    ).run(s.formatSlug, s.pilier, ref, jour, HEURE[s.formatSlug] ?? null, 'Présentation de Veolt : le post qui ouvre la série.', titre, accroche, suite.join('\n\n'), s.indicateur);
    poses++;
  }
  // Les posts du fondateur, écrits hors machine : leur place au calendrier.
  for (const f of POSTS_FONDATEUR) {
    if (existe.get(f.ref, f.formatSlug)) continue;
    let jour = f.date;
    for (let k = 0; k < 14 && pris.get(jour, f.formatSlug, f.pilier); k++) jour = ajouter(jour, 1);
    const [accroche, ...suite] = f.texte.split('\n\n');
    d.prepare(
      `INSERT INTO publications (entite, format_slug, pilier, persona, sujet_ref, date_prevue, heure_prevue, semaine, phase, raison,
        statut, titre, accroche, corps, appel, hashtags, consignes_visuel, preuve, indicateur)
       VALUES ('veolt',?,?,NULL,?,?,?,NULL,NULL,?, 'brouillon', ?,?,?,'','',?,NULL,?)`,
    ).run(f.formatSlug, f.pilier, f.ref, jour, f.heure, 'Post du fondateur, écrit avec Jonathan le 02/12/2026.', f.titre, accroche, suite.join('\n\n'), f.consignes, 'commentaires');
    poses++;
  }
  d.prepare('INSERT INTO journal (entite, action, detail) VALUES (?, ?, ?)').run('veolt', MARQUE, `${cibles.length} post(s) redatés, ${poses} post(s) posés en ouverture (présentation et fondateur)`);
  return cibles.length + poses;
}

/**
 * Un sujet, un format, une fois (02/12/2026, demande de Jonathan après l'audit
 * du calendrier : 27 posts sur 89 répétaient un post plus ancien, jusqu'à six
 * fois le même texte LinkedIn). **Une seule fois**, marque au journal.
 *
 * Pour chaque couple sujet × format de Veolt, le premier post du calendrier
 * reste. Les suivants, s'ils sont encore en brouillon :
 *  - vidéo verticale (TikTok, Reel) : le créneau reçoit une des vidéos TikTok
 *    courtes (`vid-v-tt-*`) pas encore posée ; l'ancienne vidéo est détachée,
 *    pas supprimée ;
 *  - autre format : le créneau reçoit un sujet qui n'a pas encore servi dans
 *    ce format (`ORDRE`), écrit par le gabarit ; visuels de l'ancien sujet
 *    détachés. S'il ne reste aucun sujet, le post passe « abandonné » (texte
 *    gardé) : mieux vaut un jour sans post qu'un sixième passage du même.
 * Un post à relire, validé ou publié n'est jamais touché.
 */
function retirerDoublonsVeolt(d: Base): number {
  const MARQUE = 'doublons : un sujet, un format, une fois';
  if (d.prepare("SELECT 1 FROM journal WHERE entite='veolt' AND action=?").get(MARQUE)) return 0;
  const posts = d
    .prepare("SELECT id, sujet_ref, format_slug, date_prevue, statut, titre FROM publications WHERE entite='veolt' AND statut NOT IN ('abandonne') AND sujet_ref IS NOT NULL ORDER BY date_prevue, id")
    .all() as Array<{ id: number; sujet_ref: string; format_slug: string; date_prevue: string; statut: string; titre: string | null }>;
  const dejaLa = new Set(posts.map((p) => p.sujet_ref));
  const reserve = VIDEOS.filter((v) => v.entite === 'veolt' && /^vid-v-tt-/.test(v.ref) && !dejaLa.has(v.ref));
  // Les sujets qui n'ont pas encore servi dans un format : un même sujet dit
  // autrement sur un autre format n'est pas un doublon, c'est une déclinaison.
  const ORDRE: Record<string, string[]> = {
    'li-texte-image': ['v-vf-1', 'v-cm-4', 'v-vf-2', 'v-cm-1', 'v-vf-6', 'v-pp-3', 'v-vf-4', 'v-cm-2', 'v-vf-5', 'v-cm-5', 'v-vf-7', 'v-mt-2', 'v-vf-3', 'v-pp-2', 'v-cm-3'],
    'ig-carrousel': ['v-vf-1', 'v-vf-2', 'v-vf-4', 'v-vf-6', 'v-vf-7', 'v-mt-2', 'v-pp-2', 'v-dc-1'],
    'li-carrousel': ['v-pp-2', 'v-cm-1', 'v-cm-3', 'v-dc-3'],
  };
  const reseauDe = (f: string) => f.split('-')[0];
  const pris = new Set(posts.map((p) => `${p.sujet_ref}|${p.format_slug}`));
  const semaineDe = new Map(
    (d.prepare("SELECT id, semaine FROM publications WHERE entite='veolt'").all() as Array<{ id: number; semaine: number | null }>).map((x) => [x.id, x.semaine]),
  );
  // « sujet|réseau|semaine » : pas deux fois le même sujet sur un réseau la même semaine.
  const memeSemaine = new Set(posts.map((p) => `${p.sujet_ref}|${reseauDe(p.format_slug)}|${semaineDe.get(p.id) ?? ''}`));
  const vus = new Set<string>();
  const journal = d.prepare('INSERT INTO journal (entite, action, detail) VALUES (?, ?, ?)');
  const detacher = d.prepare(
    "UPDATE medias SET publication_id=NULL, legende=TRIM(COALESCE(legende,'') || ' (détaché le 02/12/2026 : doublon remplacé)') WHERE publication_id=? AND origine IN ('video','genere')",
  );
  let faits = 0;
  for (const p of posts) {
    const cle = `${p.sujet_ref}|${p.format_slug}`;
    if (!vus.has(cle)) {
      vus.add(cle);
      continue;
    }
    if (p.statut !== 'brouillon') continue;
    const vertical = p.format_slug === 'tiktok-video' || p.format_slug === 'ig-reel';
    const v = vertical ? reserve.shift() : undefined;
    const sem = semaineDe.get(p.id) ?? '';
    const ref = vertical
      ? undefined
      : (ORDRE[p.format_slug] ?? []).find((r) => !pris.has(`${r}|${p.format_slug}`) && !memeSemaine.has(`${r}|${reseauDe(p.format_slug)}|${sem}`) && sujet(r));
    if (v) {
      const [accroche, ...suite] = v.legende.split('\n\n');
      const titre = v.titre.replace(/^TikTok · /, '');
      d.prepare(
        `UPDATE publications SET sujet_ref=?, titre=?, accroche=?, corps=?, appel='', hashtags='', consignes_visuel='', preuve=NULL,
           indicateur=?, raison=?, maj_le=datetime('now') WHERE id=?`,
      ).run(v.ref, titre, accroche, suite.join('\n\n'), v.indicateur, `Vidéo courte : ${titre}.`, p.id);
      detacher.run(p.id);
      journal.run('veolt', 'doublon remplacé', `publication ${p.id} (${p.format_slug}, ${p.date_prevue}) : « ${p.titre ?? ''} » → « ${titre} »`);
    } else if (ref) {
      const s = sujet(ref)!;
      const b = fabriquer(s, p.format_slug as Parameters<typeof fabriquer>[1], 'veolt');
      d.prepare(
        `UPDATE publications SET sujet_ref=?, persona=?, titre=?, accroche=?, corps=?, appel=?, hashtags=?, consignes_visuel=?,
           preuve=?, indicateur=?, maj_le=datetime('now') WHERE id=?`,
      ).run(ref, s.persona, b.titre ?? s.titre, b.accroche, b.corps, b.appel, b.hashtags, b.consignesVisuel.join('\n'), s.preuve, s.indicateur, p.id);
      detacher.run(p.id);
      pris.add(`${ref}|${p.format_slug}`);
      memeSemaine.add(`${ref}|${reseauDe(p.format_slug)}|${sem}`);
      journal.run('veolt', 'doublon remplacé', `publication ${p.id} (${p.format_slug}, ${p.date_prevue}) : « ${p.titre ?? ''} » → « ${s.titre} »`);
    } else {
      d.prepare("UPDATE publications SET statut='abandonne', maj_le=datetime('now') WHERE id=?").run(p.id);
      journal.run('veolt', 'doublon retiré', `publication ${p.id} (${p.format_slug}, ${p.date_prevue}) : « ${p.titre ?? ''} », déjà au calendrier plus tôt`);
    }
    faits++;
  }
  journal.run('veolt', MARQUE, `${faits} post(s) traité(s)`);
  return faits;
}

/**
 * Veolt publie sur les réseaux le mardi, le mercredi et le jeudi, l'article
 * de blog le lundi (décision de Jonathan, le 25/11/2026 ; même répartition
 * que `SEMAINE_TYPE`). **Une seule fois** : la
 * ligne de journal « calendrier : mardi-mercredi-jeudi » sert de marque, pour
 * qu'un post déplacé à la main plus tard ne soit jamais ramené au démarrage
 * suivant. Seule la date bouge (et l'heure, si aucune n'était posée) ; texte et
 * statut restent. Chaque post garde sa semaine. Un post publié ou abandonné,
 * ou daté avant aujourd'hui dans une semaine passée, ne bouge pas.
 *
 * Dans une semaine : un seul post par réseau et par jour. Mardi : texte +
 * image, Reel, article ; mercredi : carrousels (LinkedIn vers 16 h) ; jeudi :
 * second texte + image, TikTok. Un créneau déjà passé cède la place au
 * premier jour permis à venir de la même semaine.
 */
function recalerMardiJeudiVeolt(d: Base): number {
  const MARQUE = 'calendrier : lundi blog, mardi-mercredi-jeudi réseaux';
  if (d.prepare("SELECT 1 FROM journal WHERE entite='veolt' AND action=?").get(MARQUE)) return 0;
  const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const posts = d
    .prepare("SELECT id, date_prevue, format_slug, pilier, heure_prevue FROM publications WHERE entite='veolt' AND statut NOT IN ('publie','abandonne') ORDER BY date_prevue, id")
    .all() as Array<{ id: number; date_prevue: string; format_slug: string; pilier: string; heure_prevue: string | null }>;
  const reseau = (f: string) => (f.startsWith('li-') ? 'linkedin' : f.startsWith('ig-') ? 'instagram' : f.startsWith('tiktok') ? 'tiktok' : f.startsWith('blog') ? 'blog' : f.startsWith('reddit') ? 'reddit' : f);
  const HEURE: Record<string, string> = { linkedin: '16:00', instagram: '18:00', tiktok: '19:00', blog: '09:00', reddit: '17:00' };
  const jourIso = (s: string) => new Date(`${s}T12:00:00Z`);
  const ajouter = (s: string, n: number) => {
    const x = jourIso(s);
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  };
  const lundi = (s: string) => ajouter(s, -((jourIso(s).getUTCDay() + 6) % 7));
  const semaines = new Map<string, typeof posts>();
  for (const p of posts) {
    const l = lundi(p.date_prevue);
    if (ajouter(l, 3) < auj) continue; // semaine passée (son jeudi est avant aujourd'hui)
    semaines.set(l, [...(semaines.get(l) ?? []), p]);
  }
  const occupe = d.prepare("SELECT 1 FROM publications WHERE entite='veolt' AND date_prevue=? AND format_slug=? AND pilier=? AND id<>?");
  let faits = 0;
  for (const [l, liste] of semaines) {
    const pris = new Set<string>(); // « date|réseau »
    let texteImage = 0;
    const cibles = liste.map((p) => {
      let j = 3;
      if (p.format_slug === 'li-texte-image') j = [2, 4, 3][Math.min(texteImage++, 2)];
      else if (p.format_slug === 'blog-article') j = 1;
      else if (p.format_slug === 'ig-reel' || p.format_slug === 'ig-image') j = 2;
      else if (p.format_slug === 'tiktok-video' || p.format_slug === 'ig-video' || p.format_slug === 'reddit-texte') j = 4;
      return { p, j };
    });
    // Les créneaux les plus contraints d'abord (LinkedIn), et parmi eux le post
    // le plus fort (carrousel, vidéo) : dans une semaine déjà entamée, c'est lui
    // qui garde le dernier jour libre.
    const fort = (f: string) => Number(f === 'li-carrousel' || f === 'li-video');
    cibles.sort(
      (a, b) =>
        Number(reseau(b.p.format_slug) === 'linkedin') - Number(reseau(a.p.format_slug) === 'linkedin') ||
        fort(b.p.format_slug) - fort(a.p.format_slug) ||
        a.j - b.j,
    );
    for (const { p, j } of cibles) {
      const r = reseau(p.format_slug);
      // L'article de blog se pose le lundi (à défaut, le premier jour permis à venir).
      const essais = [j, ...[2, 3, 4].filter((x) => x !== j)].map((x) => ajouter(l, x - 1)).filter((x) => x >= auj);
      const date = essais.find((x) => (r === 'blog' || !pris.has(`${x}|${r}`)) && !occupe.get(x, p.format_slug, p.pilier, p.id));
      if (!date) {
        d.prepare('INSERT INTO journal (entite, action, detail) VALUES (?, ?, ?)').run(
          'veolt',
          'calendrier : à replacer',
          `publication ${p.id} (${p.format_slug}, ${p.date_prevue}) : pas de mardi-jeudi libre cette semaine, laissée à sa date — à déplacer à la main`,
        );
        continue;
      }
      pris.add(`${date}|${r}`);
      const heure = p.heure_prevue || HEURE[r] || null;
      if (date !== p.date_prevue || heure !== p.heure_prevue) {
        d.prepare("UPDATE publications SET date_prevue=?, heure_prevue=?, maj_le=datetime('now') WHERE id=?").run(date, heure, p.id);
        d.prepare('INSERT INTO journal (entite, action, detail) VALUES (?, ?, ?)').run(
          'veolt',
          'post déplacé',
          `publication ${p.id} (${p.format_slug}) : ${p.date_prevue} → ${date}${heure ? ` à ${heure}` : ''} (lundi blog, mardi-jeudi réseaux)`,
        );
        faits++;
      }
    }
  }
  d.prepare('INSERT INTO journal (entite, action, detail) VALUES (?, ?, ?)').run('veolt', MARQUE, `${faits} post(s) recalé(s) : articles le lundi, réseaux le mardi, le mercredi et le jeudi`);
  return faits + 1;
}

export function tracer(action: string, detail?: string, entite?: string) {
  // L'auteur vient de la session de l'action en cours (voir `auteur.ts`).
  db()
    .prepare('INSERT INTO journal (entite, action, detail, auteur) VALUES (?, ?, ?, ?)')
    .run(entite ?? null, action, detail ?? null, auteurCourant());
}

// ─────────────────────────────────────────────────────────────────────────────
// Semis
// ─────────────────────────────────────────────────────────────────────────────

const GRAPPES: Record<EntiteSlug, Array<{ nom: string; pilier: string; articles: Array<[string, string, string]> }>> = {
  veolt: [
    {
      nom: 'Business plan et financement',
      pilier: 'Faire un business plan qui passe en banque',
      articles: [
        ['Business plan pour un prêt bancaire : ce que la banque regarde', 'business plan pour prêt bancaire création entreprise', 'informationnelle'],
        ['Combien coûte un business plan réalisé par un professionnel', 'prix business plan professionnel', 'commerciale'],
        ['Prévisionnel financier : les trois lignes qui décident', 'prévisionnel financier lignes importantes banque', 'informationnelle'],
        ['Besoin en fonds de roulement : le calculer sans comptable', 'calculer besoin en fonds de roulement création', 'informationnelle'],
        ['Scénario dégradé dans un prévisionnel : pourquoi il est obligatoire', 'scénario pessimiste prévisionnel banque', 'informationnelle'],
        ['Business plan refusé : les motifs les plus fréquents', 'pourquoi mon business plan a été refusé banque', 'informationnelle'],
      ],
    },
    {
      nom: 'Site web sur mesure',
      pilier: "Combien coûte vraiment un site, et pourquoi",
      articles: [
        ['Combien coûte un site vitrine sur mesure en 2026', 'prix site vitrine sur mesure', 'commerciale'],
        ["Devis de site web : comment comparer deux devis ligne à ligne", 'comparer devis site internet', 'commerciale'],
        ['Refaire son site : trois signes qui le justifient', 'faut-il refaire son site internet', 'informationnelle'],
        ['Site vitrine ou site e-commerce : lequel pour démarrer', 'site vitrine ou ecommerce choisir', 'informationnelle'],
        ['Web 3D : quand ça sert vraiment, et quand ça ralentit', 'site web 3D intérêt performance', 'informationnelle'],
        ['Qui écrit les textes de votre site, et pourquoi ça change le prix', 'rédaction contenu site web prix', 'commerciale'],
      ],
    },
    {
      nom: '3D produit et publicité',
      pilier: 'Packshot 3D contre photo : le vrai arbitrage',
      articles: [
        ['Packshot 3D ou photo produit : lequel choisir', 'packshot 3D ou photo produit', 'commerciale'],
        ['Prix d\'un visuel produit en 3D, par référence', 'prix visuel 3D produit', 'commerciale'],
        ['Publicité 3D : les sept étapes de production', 'étapes production publicité 3D', 'informationnelle'],
        ['Motion design : à quoi ça sert dans une page de vente', 'motion design page de vente utilité', 'informationnelle'],
        ['Combien de visuels par référence avant que la 3D soit rentable', 'rentabilité 3D produit nombre visuels', 'informationnelle'],
      ],
    },
  ],
  magistria: [
    {
      nom: 'Sinistre et garantie',
      pilier: "Refus de garantie : ce que l'assureur doit prouver",
      articles: [
        ['Refus de garantie : ce que l\'assureur doit prouver', 'refus de garantie assureur charge de la preuve', 'informationnelle'],
        ['Clause d\'exclusion formelle et limitée : ce que dit l\'article L. 113-1', 'clause exclusion formelle et limitée L113-1', 'informationnelle'],
        ['Délai de déclaration de sinistre : à partir de quand il court', 'délai déclaration sinistre point de départ', 'informationnelle'],
        ['Rapport d\'expertise cyber : les trois phrases qui décident', 'lire rapport expertise cyber assurance', 'informationnelle'],
        ['Déchéance pour déclaration tardive : les conditions', 'déchéance garantie déclaration tardive conditions', 'informationnelle'],
        ['Courrier de refus de garantie : les quatre vérifications', 'rédiger courrier refus garantie assurance', 'commerciale'],
      ],
    },
    {
      nom: 'Conformité datée',
      pilier: 'NIS 2 et RGPD : les échéances qui engagent',
      articles: [
        ['NIS 2 : qui est concerné et à quelles dates', 'NIS 2 entités concernées échéances', 'informationnelle'],
        ['Notification d\'incident NIS 2 : le délai et la clause à prévoir', 'NIS2 notification incident délai clause contrat', 'informationnelle'],
        ['Clause de limitation de responsabilité et faute lourde', 'clause limitation responsabilité faute lourde inopposable', 'informationnelle'],
        ['RGPD et sous-traitance : les mentions obligatoires du contrat', 'contrat sous-traitance RGPD article 28 mentions', 'informationnelle'],
        ['Registre des traitements : ce qui est réellement exigé', 'registre des traitements contenu obligatoire', 'informationnelle'],
      ],
    },
    {
      nom: 'IA et droit',
      pilier: 'Une IA qui montre son raisonnement : pourquoi ça change tout',
      articles: [
        ['IA juridique : comment vérifier ce qu\'elle avance', 'vérifier fiabilité IA juridique sources', 'informationnelle'],
        ['Syllogisme juridique et IA : pourquoi le découpage compte', 'syllogisme juridique IA raisonnement', 'informationnelle'],
        ['Méthode FAIR : quantifier un risque cyber en euros', 'méthode FAIR quantification risque cyber', 'informationnelle'],
        ['EBIOS Risk Manager pour un juriste : les cinq ateliers', 'EBIOS Risk Manager ateliers juridique', 'informationnelle'],
        ['Comparatif des outils d\'IA juridique français', 'comparatif outils IA juridique France prix', 'commerciale'],
        ['Ce qu\'une IA juridique ne doit pas faire', 'limites IA juridique avis juridique', 'informationnelle'],
      ],
    },
  ],
};

const BACKLINKS: Record<EntiteSlug, Array<[string, string, number, string]>> = {
  veolt: [
    ['annuaire des agences web (type sortlist, la-fabrique-du-net)', 'annuaire légitime', 1, "Lent, propre, durable. C'est le socle : on y est ou on n'existe pas pour un acheteur qui compare."],
    ['CCI / réseaux d\'accompagnement à la création', 'annuaire légitime', 1, 'Pertinent pour l\'offre business plan, et le lien est thématiquement juste.'],
    ['médias e-commerce et retail (publication invitée)', 'publication invitée', 2, 'Pour la 3D produit. Un seul article dans un média réellement lu vaut des dizaines d\'annuaires.'],
    ['étude chiffrée « coût réel d\'un visuel produit »', 'donnée propriétaire', 1, "La seule chose qui attire un lien sans le demander. À produire une fois nos premiers chiffres disponibles."],
    ['partenaires complémentaires (comptables, courtiers)', 'partenariat', 3, 'Mentions croisées. Volume faible, mais pertinence maximale.'],
    ['fermes d\'annuaires génériques', 'à éviter', 5, "⛔ Jamais. Un lien d'une publication sectorielle respectée vaut des dizaines de liens génériques."],
  ],
  magistria: [
    ['annuaires legaltech (type village-justice, legaltech-hub)', 'annuaire légitime', 1, 'Le socle pour une legaltech. Pertinence thématique maximale.'],
    ['médias assurance et courtage (publication invitée)', 'publication invitée', 1, 'Le cœur de cible MVP est assureur : c\'est là que le lien a une double valeur, trafic et crédibilité.'],
    ['médias juridiques (Village de la Justice, Actu-Juridique)', 'publication invitée', 2, 'Un arrêt commenté y est publiable, et c\'est notre pilier n° 1.'],
    ['étude chiffrée sur les refus de garantie', 'donnée propriétaire', 1, "Donnée propriétaire. [?] suppose d'avoir un volume de dossiers analysés — à rouvrir plus tard."],
    ['CNB / ordres et fédérations professionnelles', 'annuaire légitime', 2, "[?] Le CNB a été contacté côté prospection (DEMANDE-CNB.md). Même porte, autre sujet."],
    ['achat de liens', 'à éviter', 5, "⛔ Jamais. Sur un produit qui vend de la conformité, c'est un risque disproportionné."],
  ],
};

const SOUS_FORUMS: Array<[string, string, number | null, number, string]> = [
  ['r/entrepreneur', 'promotion tolérée si le post apporte une analyse ; ratio 9:1 attendu', 30, 0, 'Le plus accessible. Un chiffre réel y passe bien.'],
  ['r/SaaS', 'une auto-promotion tous les 60 jours (resserré en avril 2026)', 60, 0, "Dépassement = retrait, bannissement et mise en liste noire de l'URL du produit."],
  ['r/france', 'promotion mal tolérée ; aucun lien commercial', null, 1, 'À traiter comme un forum de discussion, pas comme un canal.'],
  ['r/marketing', 'promotion interdite', null, 1, '⛔ Interdiction pure. Réponses uniquement.'],
  ['r/SEO', 'promotion interdite', null, 1, '⛔ Interdiction pure. Réponses uniquement.'],
  ['r/b2bmarketing', 'promotion interdite', null, 1, '⛔ Interdiction pure. Réponses uniquement.'],
  ['r/LeadGeneration', 'promotion interdite', null, 1, '⛔ Interdiction pure. Réponses uniquement.'],
  ['r/juridique', 'promotion mal tolérée ; contributions de fond acceptées', null, 1, "Pour MagistrIA : y répondre, ne rien y vendre. L'affiliation doit être déclarée."],
  ['r/assurance', 'à vérifier avant tout post', null, 1, '[?] Règles non relevées. À lire avant la première contribution.'],
];

const CAMPAGNES: Record<EntiteSlug, Array<[string, string, string, string, number, string]>> = {
  veolt: [
    ['Retargeting analyse gratuite', 'Meta Ads', 'conversations engagées', 'visiteurs du site 30 jours, hors convertis', 300, "⛔ Bloquée : le paquet de consentement n'est pas posé sur veoltproduction.fr. Pixel impossible avant. Matomo d'abord (exempté de consentement)."],
    ['Notoriété 3D produit', 'Meta Ads', 'portée et coût par visionnage complet', 'marques produit et e-commerce, France', 400, 'Pas avant la semaine 5 : amplifier un message qui n\'a pas tenu en organique, c\'est payer pour apprendre ce que l\'organique apprend gratuitement.'],
  ],
  magistria: [
    ['Gestionnaires de sinistres — ciblage par fonction', 'LinkedIn Ads', 'conversations engagées', 'fonction « gestionnaire de sinistres », « indemnisation » ; assurance et mutuelles, France', 600, "LinkedIn Ads est le seul moyen d'atteindre cette fonction. Pas avant la semaine 5."],
    ['Document sponsorisé — méthode FAIR', 'LinkedIn Ads', 'téléchargements du document', 'directions juridiques et risk managers, France', 400, 'Le carrousel est notre meilleur format organique : c\'est lui qu\'on amplifie, pas un visuel neuf.'],
  ],
};

/** Renvoie `true` si le calendrier vient d'être créé — donc s'il faut pousser. */
function semer(d: Base): boolean {
  const dejaFait = d.prepare('SELECT COUNT(*) AS n FROM publications').get() as { n: number };

  // ── Référentiels (idempotents) ─────────────────────────────────────────
  const insGrappe = d.prepare('INSERT OR IGNORE INTO grappes (entite, nom, page_pilier) VALUES (?, ?, ?)');
  const insArticle = d.prepare(
    'INSERT OR IGNORE INTO articles (entite, grappe_id, titre, requete, intention) VALUES (?, ?, ?, ?, ?)',
  );
  const insBacklink = d.prepare(
    'INSERT OR IGNORE INTO backlinks (entite, domaine, type, priorite, note) VALUES (?, ?, ?, ?, ?)',
  );
  const insCampagne = d.prepare(
    'INSERT OR IGNORE INTO campagnes (entite, nom, canal, objectif, audience, budget, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const insSousForum = d.prepare(
    'INSERT OR IGNORE INTO sous_forums (nom, regle, plafond_jours, promotion_interdite, note) VALUES (?, ?, ?, ?, ?)',
  );
  const insConnexion = d.prepare('INSERT OR IGNORE INTO connexions (entite, reseau, barreau, note) VALUES (?, ?, ?, ?)');

  d.transaction(() => {
    for (const ent of ENTITES) {
      for (const g of GRAPPES[ent.slug]) {
        insGrappe.run(ent.slug, g.nom, g.pilier);
        const row = d.prepare('SELECT id FROM grappes WHERE entite = ? AND nom = ?').get(ent.slug, g.nom) as { id: number };
        for (const [titre, requete, intention] of g.articles) {
          insArticle.run(ent.slug, row.id, titre, requete, intention);
        }
      }
      for (const [domaine, type, prio, note] of BACKLINKS[ent.slug]) insBacklink.run(ent.slug, domaine, type, prio, note);
      for (const [nom, canal, objectif, audience, budget, note] of CAMPAGNES[ent.slug])
        insCampagne.run(ent.slug, nom, canal, objectif, audience, budget, note);
      for (const reseau of Object.keys(ent.reseaux)) {
        if (reseau === 'blog') continue;
        // Barreau 1 pour tous : les quatre comptes existent (confirmé le 2026-10-06).
        insConnexion.run(ent.slug, reseau, 1, 'Compte existant. Application développeur non créée.');
      }
    }
    for (const sf of SOUS_FORUMS) insSousForum.run(...sf);
  })();

  if (dejaFait.n > 0) return false;

  // ── Calendrier : 12 semaines, brouillons pré-remplis ───────────────────
  const ins = d.prepare(`
    INSERT OR IGNORE INTO publications
      (entite, format_slug, pilier, persona, sujet_ref, date_prevue, semaine, phase, raison,
       statut, titre, accroche, corps, appel, hashtags, consignes_visuel, preuve, indicateur)
    VALUES (@entite, @format_slug, @pilier, @persona, @sujet_ref, @date_prevue, @semaine, @phase, @raison,
            @statut, @titre, @accroche, @corps, @appel, @hashtags, @consignes_visuel, @preuve, @indicateur)
  `);

  const depart = new Date();
  d.transaction(() => {
    for (const ent of ENTITES) {
      const compteur = new Map<string, number>();
      // Un même sujet ne doit pas revenir deux fois dans la même semaine : pendant
      // les quatre semaines de lancement le pilier est forcé, et un pilier à deux
      // sujets se répéterait sinon du lundi au jeudi.
      const vusSemaine = new Map<number, Set<string>>();
      // Les créneaux « blog » prennent les articles du plan de référencement,
      // dans l'ordre du calendrier (les grappes alternent), pas les sujets courts.
      const articles = articlesDe(ent.slug);
      let rangArticle = 0;
      for (const c of deroule(ent.slug, depart, 12)) {
        if (c.formatSlug === 'blog-article' && articles.length) {
          const a = articles[rangArticle++ % articles.length];
          const b = fabriquer(a, c.formatSlug, ent.slug);
          ins.run({
            entite: ent.slug,
            format_slug: c.formatSlug,
            pilier: a.pilier,
            persona: a.persona,
            sujet_ref: a.ref,
            date_prevue: c.date,
            semaine: c.semaine,
            phase: c.phase,
            raison: c.raison,
            statut: 'brouillon',
            titre: b.titre ?? a.titre,
            accroche: b.accroche,
            corps: b.corps,
            appel: b.appel,
            hashtags: b.hashtags,
            consignes_visuel: b.consignesVisuel.join('\n'),
            preuve: a.preuve,
            indicateur: a.indicateur,
          });
          continue;
        }
        const candidats = sujetsDe(ent.slug, c.pilier);
        const pool = candidats.length ? candidats : sujetsDe(ent.slug);
        const i = compteur.get(c.pilier) ?? 0;
        compteur.set(c.pilier, i + 1);
        if (!vusSemaine.has(c.semaine)) vusSemaine.set(c.semaine, new Set());
        const vus = vusSemaine.get(c.semaine)!;
        let s = pool[i % pool.length];
        if (vus.has(s.ref)) {
          // D'abord le reste du pilier, puis tout le réservoir de l'entité.
          const secours =
            pool.find((x) => !vus.has(x.ref)) ?? sujetsDe(ent.slug).find((x) => !vus.has(x.ref));
          if (secours) s = secours;
        }
        vus.add(s.ref);
        const b = fabriquer(s, c.formatSlug, ent.slug);
        ins.run({
          entite: ent.slug,
          format_slug: c.formatSlug,
          pilier: c.pilier,
          persona: s.persona,
          sujet_ref: s.ref,
          date_prevue: c.date,
          semaine: c.semaine,
          phase: c.phase,
          raison: c.raison,
          statut: 'brouillon',
          titre: b.titre ?? s.titre,
          accroche: b.accroche,
          corps: b.corps,
          appel: b.appel,
          hashtags: b.hashtags,
          consignes_visuel: b.consignesVisuel.join('\n'),
          preuve: s.preuve,
          indicateur: s.indicateur,
        });
      }
    }
  })();

  d.prepare('INSERT INTO journal (entite, action, detail) VALUES (NULL, ?, ?)').run(
    'semis',
    '12 semaines de calendrier générées pour les deux entités',
  );
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// Démarrage
// ─────────────────────────────────────────────────────────────────────────────
//
// Volontairement en **fin de fichier** : `initialiser()` sème, et le semis lit
// les tables de référence (GRAPPES, BACKLINKS, CAMPAGNES, SOUS_FORUMS) déclarées
// plus haut avec `const`. Lancer l'attente au milieu du module les attrape dans
// leur zone morte temporelle — l'erreur, peu lisible, est « Cannot access 'p'
// before initialization » au moment de la compilation des pages.

const { d: _db, niveau: NIVEAU } = await initialiser();

export function niveauStockage() {
  return NIVEAU;
}

export function db(): Base {
  return _db;
}
