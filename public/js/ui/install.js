// Installer l'appli : carte sur l'accueil, aide détaillée (lien ?installer=1), entrée dans le profil.
import { html, useEffect, useState } from '../../vendor/htm-preact.js';
import { Btn, Card, Modal } from './components.js';
import { installState, promptInstall, onInstallChange, installLater, installPromptDue } from '../services/install.js';

export function useInstallState() {
  const [st, setSt] = useState(installState);
  useEffect(() => onInstallChange(() => setSt(installState())), []);
  return st;
}

const SHARE_ICON = html`<span class="ios-share" aria-label="Partager">⬆︎</span>`;

/** Étapes selon le téléphone. */
export function InstallSteps({ st, ctx }) {
  const install = async () => {
    const ok = await promptInstall();
    if (ok) ctx?.toast('Parkavoo est installé : retrouvez son icône sur votre écran d’accueil.', 'success', 6000);
  };
  if (st === 'installed') return html`<p class="account-ok">✓ Parkavoo est installé sur cet appareil.</p>`;
  if (st === 'prompt')
    return html`<p class="muted small">Une icône sur l'écran d'accueil, en plein écran. Gratuit, sans passer par un magasin d'applications.</p>
      <${Btn} big kind="primary" onClick=${install}>Installer Parkavoo</${Btn}>`;
  if (st === 'ios')
    return html`<ol class="install-steps">
        <li>En bas de Safari, touchez <b>Partager</b> ${SHARE_ICON}</li>
        <li>Faites défiler et touchez <b>Sur l'écran d'accueil</b></li>
        <li>Touchez <b>Ajouter</b> : l'icône Parkavoo apparaît avec vos applis</li>
      </ol>
      <p class="muted small">Ouvrez ensuite Parkavoo depuis cette icône : plein écran, et notifications possibles (iOS 16.4 ou plus récent).
        Dans l'appli installée, connectez-vous avec le même compte pour retrouver votre profil. Pas encore de compte ? Créez-le d'abord dans « Mon profil ».</p>`;
  if (st === 'inapp')
    return html`<p class="small">Cette page est ouverte dans une autre application (TikTok, Instagram…). Ouvrez-la d'abord dans <b>Safari</b> (iPhone) ou <b>Chrome</b> (Android) : menu <b>•••</b> › <b>Ouvrir dans le navigateur</b>.</p>`;
  if (st === 'android')
    return html`<ol class="install-steps">
      <li>Touchez le menu <b>⋮</b> en haut à droite du navigateur</li>
      <li>Choisissez <b>Installer l'application</b> (ou <b>Ajouter à l'écran d'accueil</b>)</li>
    </ol>`;
  return html`<p class="muted small">Sur ordinateur : dans Chrome ou Edge, icône d'installation à droite de la barre d'adresse. Sur téléphone, ouvrez ${location.host} et suivez les étapes proposées.</p>`;
}

/** Carte sur l'accueil (seulement quand l'installation est possible, et pas après « Plus tard »). */
export function shouldShowInstallCard(st) {
  return ['prompt', 'ios'].includes(st) && installPromptDue();
}

export function InstallCard({ ctx }) {
  const st = useInstallState();
  const [, force] = useState(0);
  if (!shouldShowInstallCard(st)) return null;
  return html`<${Card} class="install-card">
    <p class="q-title">📲 Installer Parkavoo sur votre téléphone</p>
    <${InstallSteps} st=${st} ctx=${ctx} />
    <div class="row"><${Btn} kind="ghost" onClick=${() => (installLater(), force((x) => x + 1))}>Plus tard</${Btn}></div>
  </${Card}>`;
}

/** Aide complète, ouverte par un lien « Installer » (site de présentation : ?installer=1). */
export function InstallHelp({ ctx, onClose }) {
  const st = useInstallState();
  return html`<${Modal} onClose=${onClose}>
    <h2>Installer Parkavoo</h2>
    <p class="muted small">Gratuit, sans App Store ni Play Store : Parkavoo s'ajoute à votre écran d'accueil comme une application.</p>
    <${InstallSteps} st=${st} ctx=${ctx} />
    <${Btn} kind="ghost" onClick=${onClose}>${st === 'installed' ? 'OK' : 'Plus tard'}</${Btn}>
  </${Modal}>`;
}
