// Message sur la localisation : demandée dès l'ouverture, expliquée si elle est refusée.
import { html } from '../../vendor/htm-preact.js';
import { Banner, Btn } from './components.js';

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** @param {{ ctx: object, waiting?: boolean }} p  waiting : afficher aussi « en attente » (inscription) */
export function LocationNotice({ ctx, waiting = false }) {
  const st = ctx.posStatus;
  const retry = () => ctx.position.retryGps();
  if (st === 'denied') {
    return html`<${Banner} tone="warn" icon="📍">
      <b>Localisation refusée.</b> Parklib en a besoin pour trouver les places autour de vous et guider l'échange.
      ${isIos()
        ? html`<br />Sur iPhone : Réglages › Confidentialité et sécurité › Service de localisation › Safari (ou Parklib) › « Lorsque l'app est active ».`
        : html`<br />Touchez le cadenas à gauche de l'adresse du site › Position › Autoriser.`}
      <div class="row"><${Btn} kind="ghost" onClick=${() => location.reload()}>C'est fait, recharger</${Btn}></div>
    </${Banner}>`;
  }
  if (st === 'unavailable') {
    return html`<${Banner} tone="warn" icon="📍">Ce navigateur ne donne pas accès à votre position : ouvrez Parklib dans Safari ou Chrome.</${Banner}>`;
  }
  if (st === 'error') {
    return html`<${Banner} tone="info" icon="📍">
      Position introuvable pour l'instant (signal GPS faible). Nouvel essai en cours…
      <div class="row"><${Btn} kind="ghost" onClick=${retry}>Réessayer</${Btn}></div>
    </${Banner}>`;
  }
  if (waiting && (st === 'pending' || st === 'idle')) {
    return html`<${Banner} tone="info" icon="📍">Votre téléphone va vous demander d'autoriser la localisation : acceptez, Parklib en a besoin pour fonctionner.</${Banner}>`;
  }
  return null;
}
