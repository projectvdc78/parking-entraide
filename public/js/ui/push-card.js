// Activer les notifications push : proposé sur l'accueil, réglable dans « Mon profil ».
import { html, useEffect, useState } from '../../vendor/htm-preact.js';
import { Btn, Card } from './components.js';
import { pushSupport, pushPermission, pushEnabledHere, pushPromptDue, pushLater, enablePush, disablePush, isIos, pushWasOn } from '../services/push.js';

const standalone = () => navigator.standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;

/** Où réautoriser les notifications, selon le téléphone. */
function BlockedHelp() {
  if (isIos()) return html`Sur iPhone : Réglages › Notifications › <b>Parkavoo</b> › Autoriser les notifications.`;
  if (standalone()) return html`Appui long sur l'icône Parkavoo › Infos sur l'appli › Notifications › Autoriser.`;
  return html`Touchez le cadenas (ou ⓘ) à gauche de l'adresse du site › Autorisations › Notifications › Autoriser. Vérifiez aussi : Paramètres du téléphone › Applications › Chrome › Notifications.`;
}

const WHAT = 'une place se libère pour vous, quelqu’un veut votre place, votre conducteur arrive…';

function IosHomeScreen() {
  return html`<p class="muted small">
    Sur iPhone, Apple n'autorise les notifications qu'une fois Parkavoo ajouté à l'écran d'accueil :
    touchez <b>Partager</b> (le carré avec une flèche) › <b>Sur l'écran d'accueil</b>, puis ouvrez Parkavoo depuis sa nouvelle icône.
  </p>`;
}

/** @param {{ ctx: object, place: 'home' | 'profile' }} p */
export function PushCard({ ctx, place }) {
  const [, force] = useState(0);
  const [busy, setBusy] = useState(false);
  const online = ctx.backend.mode === 'online';
  const support = pushSupport();
  const perm = pushPermission();
  const enabled = pushEnabledHere();
  // retour dans l'appli (après un passage dans les réglages) : on relit l'autorisation
  useEffect(() => {
    const h = () => document.visibilityState === 'visible' && force((x) => x + 1);
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, []);

  if (place === 'home') {
    // bloquées alors qu'elles étaient activées : on le signale, sinon carte proposée de temps en temps
    const blockedAfterOn = perm === 'denied' && pushWasOn();
    if (!online || enabled || (perm === 'denied' && !blockedAfterOn) || !['ok', 'ios-home'].includes(support) || (!blockedAfterOn && !pushPromptDue())) return null;
  }

  const enable = async () => {
    setBusy(true);
    const r = await enablePush(ctx.backend);
    setBusy(false);
    if (r.ok) ctx.toast('Notifications activées sur ce téléphone.', 'success');
    else if (r.reason === 'denied') ctx.toast('Notifications toujours bloquées : autorisez-les dans les réglages (voir les étapes), puis réessayez.', 'warn', 8000);
    else if (r.reason === 'error') ctx.toast(r.message || 'Activation impossible pour le moment.', 'warn');
    force((x) => x + 1);
  };
  const later = () => (pushLater(), force((x) => x + 1));

  let content;
  if (!online) content = html`<p class="muted small">Notifications : disponibles en mode en ligne.</p>`;
  else if (support === 'native') content = html`<p class="muted small">Notifications : bientôt disponibles dans l'application.</p>`;
  else if (support === 'unsupported') content = html`<p class="muted small">Ce navigateur ne permet pas de recevoir des notifications. Essayez Chrome, Safari ou Firefox à jour.</p>`;
  else if (support === 'ios-home') content = html`<${IosHomeScreen} />`;
  else if (perm === 'denied')
    content = html`<p class="small"><b>Notifications bloquées pour Parkavoo.</b> <${BlockedHelp} /></p>
      <div class="row">
        <${Btn} kind="primary" busy=${busy} onClick=${enable}>Réessayer</${Btn}>
        <${Btn} kind="ghost" onClick=${() => location.reload()}>Recharger</${Btn}>
      </div>`;
  else if (enabled)
    content = html`<p class="account-ok">✓ Activées sur ce téléphone</p>
      <p class="muted small">Vous êtes prévenu même appli fermée : ${WHAT}</p>
      <button type="button" class="link small" onClick=${async () => (await disablePush(ctx.backend), force((x) => x + 1))}>Désactiver sur ce téléphone</button>`;
  else
    content = html`<p class="muted small">${place === 'home' ? 'Une place se libère pour vous, quelqu’un veut votre place, votre conducteur arrive…' : `Soyez prévenu même appli fermée : ${WHAT}`}</p>
      <div class="row">
        <${Btn} kind="primary" busy=${busy} onClick=${enable}>Activer les notifications</${Btn}>
        ${place === 'home' ? html`<${Btn} kind="ghost" onClick=${later}>Plus tard</${Btn}>` : null}
      </div>`;

  if (place === 'home') {
    return html`<${Card} tone="highlight" class="push-card">
      <p class="q-title">🔔 Être prévenu même appli fermée</p>
      ${content}
      ${support === 'ios-home' ? html`<div class="row"><${Btn} kind="ghost" onClick=${later}>Plus tard</${Btn}></div>` : null}
    </${Card}>`;
  }
  return content;
}
