/**
 * Les posts du fondateur (02/12/2026) : écrits avec Jonathan hors de la
 * machine, rangés ici pour qu'ils aient leur place au calendrier.
 *
 * Ils se publient depuis le **profil personnel** de Jonathan (LinkedIn) ou son
 * compte Reddit, pas depuis la page Veolt. Les carrousels ont été composés à
 * part : leur PDF se téléverse sur la fiche (« Téléverser un post fait
 * ailleurs »). Le texte, lui, est là, modifiable comme n'importe quel brouillon.
 */
import type { FormatSlug } from './formats';

export interface PostFondateur {
  ref: string;
  titre: string;
  formatSlug: FormatSlug;
  pilier: string;
  /** Jour visé ; le premier jour libre ensuite si le créneau est pris. */
  date: string;
  heure: string;
  texte: string;
  consignes: string;
}

export const POSTS_FONDATEUR: PostFondateur[] = [
  {
    ref: 'v-fond-1',
    titre: 'On lance Veolt',
    formatSlug: 'li-carrousel',
    pilier: 'positionnement-prix',
    date: '2026-12-08',
    heure: '09:00',
    texte: "On lance Veolt.\n\nUn site d’un côté, une vidéo de l’autre, un business plan chez un troisième : trois devis, trois plannings, et personne pour tenir l’ensemble. Séparer la création et les chiffres, c’est payer deux fois et perdre des mois.\n\nVeolt réunit les trois métiers dans une seule équipe :\n\n→ Sites web : dès 799 € HT pour les petits budgets, 1 490 € HT en formule classique\n→ Vidéo et 3D : dès 119 € HT la vidéo\n→ Business plan : dès 490 € HT, prévisionnel sur 3 ans et dossier de financement\n\nÇa démarre par dix questions en ligne. Vous recevez sous 24 h un périmètre, un délai et un prix, par écrit. Et on commence par une analyse gratuite : vous jugez le travail avant de signer quoi que ce soit.\n\nCôté coulisses, Veolt ne tourne pas seul : il communique avec nos autres outils. Un outil de cybersécurité, pour gérer notre propre sécurité. Et un outil de supervision, notre « QG », d’où l’on garde l’ensemble sous les yeux.\n\n👉 Pour démarrer, le questionnaire (10 questions, réponse sous 24 h, sans engagement) : https://veolt.fr/analyse.html\n\nLe site : https://veolt.fr\nLa présentation en 60 secondes est sur la page Veolt.\n\nVous avez un projet à lancer, ou quelqu’un autour de vous en a un ?\n\n#Veolt #CréationDEntreprise #SiteWeb #Vidéo3D #BusinessPlan",
    consignes:
      'Profil personnel de Jonathan, le lendemain de la vidéo de présentation. Carrousel de 5 pages composé hors machine (veolt-annonce-fondateur-carrousel.pdf) : le téléverser sur cette fiche. Mentionner la page Veolt au moment de poster. Le prix à 799 € HT doit être sur veolt.fr avant publication.',
  },
  {
    ref: 'v-fond-2',
    titre: 'Voici comment on travaille',
    formatSlug: 'li-carrousel',
    pilier: 'coulisses-methode',
    date: '2026-12-10',
    heure: '09:00',
    texte: "Voici comment on travaille chez Veolt. Notre studio, nos outils, notre méthode, sans rien cacher.\n\nPour vous, ça se passe en cinq temps. Dix questions en ligne. Une analyse gratuite de votre projet, avant de vendre quoi que ce soit. Un devis sous 24 h : périmètre, délai et prix, par écrit. Un espace client pour suivre le projet. Puis la production, avec des livrables à chaque étape.\n\nCe process, on se l’applique d’abord. On a construit notre propre studio en interne : une machine à post qui gère notre calendrier, nos scripts, nos visuels et nos vidéos. Rien n’en sort sans validation à la main.\n\nNos outils : Blender pour la 3D, Higgsfield pour la génération d’images et de vidéos par IA, Claude pour nous assister sur le code et l’écriture, Adobe pour la création graphique, et du code (React, Three.js, WebGL), zéro template. L’outil ne choisit pas à notre place : le graphisme reste notre métier.\n\nUn site, c’est un zoning, une maquette, puis le développement.\n\nUne vidéo, c’est d’abord de la 3D : on travaille les objets et l’univers, on crée de vrais composants pour votre vidéo. Avec des livrables et des intentions graphiques en accord avec votre métier et votre existant. Ensuite on anime et on monte, à la main. L’intelligence artificielle arrive à la fin, pour sublimer : plus de performance, plus de personnalisation.\n\nUn business plan, c’est un dossier travaillé par un financier qui a 40 ans de métier.\n\n👉 Pour démarrer : dix questions, réponse sous 24 h, sans engagement.\nhttps://veolt.fr/analyse.html\n\nEt vous, vous préférez savoir comment votre prestataire travaille, ou seulement voir le résultat ?\n\n#Veolt #Coulisses #SiteWeb #Vidéo3D #BusinessPlan",
    consignes:
      'Profil personnel de Jonathan. Carrousel de 7 pages composé hors machine (veolt-comment-on-travaille-carrousel.pdf) : le téléverser sur cette fiche. À confirmer avant publication : « un financier qui a 40 ans de métier », au mot près.',
  },
  {
    ref: 'v-fond-3',
    titre: "Je viens de lancer mon studio (site, vidéo 3D, business plan) et j'affiche tous mes prix. Dites-moi franchement ce que vous en pensez 👀",
    formatSlug: 'reddit-texte',
    pilier: 'positionnement-prix',
    date: '2026-12-09',
    heure: '18:00',
    texte: "Salut à tous,\n\nJe préfère le dire tout de suite : c'est mon projet, donc je ne suis pas neutre. Mais je ne viens pas vous vendre quoi que ce soit, je viens chercher des avis avant d'aller plus loin. Et j'encaisse bien la critique 😅\n\nD'où ça part : quand on lance un projet, on se retrouve vite avec une agence pour le site, un studio pour la vidéo et un cabinet pour les chiffres. Trois devis, trois plannings, et personne pour tenir l'ensemble. Ça m'a toujours paru absurde, alors j'ai monté Veolt pour réunir les trois dans une seule équipe.\n\nTrois choix que j'ai faits et qui me font encore douter :\n\n1. Les prix sont publics. Un site dès 799 € HT pour les petits budgets (1 490 € HT en formule classique), une vidéo dès 119 € HT, un business plan dès 490 € HT. Je trouve que ça fait gagner du temps à tout le monde. Mais j'ai peur que ça donne une image « pas cher, donc pas sérieux ».\n\n2. On commence par une analyse gratuite. Dix questions en ligne, et sous 24 h vous avez un périmètre, un délai et un prix par écrit. L'idée, c'est que vous puissiez juger avant de signer. Le risque, c'est d'y passer nos soirées pour des demandes qui n'iront nulle part.\n\n3. La main d'abord, l'IA ensuite. En vidéo, on travaille les objets et l'univers en 3D, on anime et on monte à la main, et l'IA n'arrive qu'à la fin pour peaufiner. On a même construit notre propre outil en interne pour préparer nos contenus. Honnêtement, je ne sais pas si ça intéresse un client ou s'il veut juste le résultat 🤷\n\nDu coup, mes questions :\n- Un prestataire qui affiche ses prix, ça vous rassure ou ça vous fait douter ?\n- Trois métiers dans une même équipe : vrai avantage ou manque de spécialisation ?\n- L'analyse gratuite avant le devis, vous l'utiliseriez ?\n\nJ'ai mis une image pour que vous voyiez à quoi ça ressemble, et le site est là si vous voulez regarder de plus près : https://veolt.fr\n\nIl y a aussi une petite vidéo d'une minute, je la partage en commentaire si ça vous dit.\n\nMerci d'avance pour vos retours, même les plus durs 🙏",
    consignes:
      'Compte Reddit de Jonathan. Sous-forum à choisir et règles à relire le jour même : le texte contient un lien (veolt.fr). Image au choix : le schéma, la planche des six réalisations ou l’outil interne. Rester présent pour répondre aux commentaires.',
  },
];
