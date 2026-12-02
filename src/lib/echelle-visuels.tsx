/**
 * Visuels en haute définition (02/12/2026).
 *
 * Les gabarits sont dessinés pour un cadre de 1080 de large. Les réseaux
 * recompressent tout ce qu'on leur envoie : leur donner une image deux fois
 * plus définie (2160 de large) laisse de la marge avant que la perte se voie.
 * Le gabarit n'est pas redessiné : on le pose tel quel dans une toile deux
 * fois plus grande, agrandi par une transformation — texte, dégradés et
 * formes restent vectoriels jusqu'au rendu, donc nets.
 */
import type { ReactElement } from 'react';

/** 2 = 2160 × 2700 pour un 4:5, 2160 × 3840 pour un 9:16. */
export const ECHELLE_VISUELS = 2;

export function enGrand(el: ReactElement, largeur: number, hauteur: number, echelle = ECHELLE_VISUELS): ReactElement {
  if (echelle === 1) return el;
  return (
    <div style={{ display: 'flex', width: largeur * echelle, height: hauteur * echelle }}>
      <div style={{ display: 'flex', width: largeur, height: hauteur, transform: `scale(${echelle})`, transformOrigin: 'top left' }}>{el}</div>
    </div>
  );
}
