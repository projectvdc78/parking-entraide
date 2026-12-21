// §4 / §5 / §17 — enregistrer un véhicule : le modèle, puis la couleur, puis la plaque.
import { html } from '../../../vendor/htm-preact.js';
import { useSessionState, writeSession } from '../session-state.js';
import { Btn, Chips, Field, Section, Stepper, Banner, Swatch, Plate } from '../components.js';
import { suggestVehicles, vehicleFromEntry } from '../../core/vehicle-parser.js';
import { normalizePlate } from '../../core/plate.js';
import { DB_SOURCE } from '../../core/vehicles-db.js';
import { COLORS, COLOR_SWATCH, meters, colorFem, vehicleLabel } from '../../core/format.js';
import { COMFORT_OPTIONS } from '../options.js';
import { RULES } from '../../core/rules.js';

function ColorPicker({ value, onChange }) {
  return html`<div class="colors" role="radiogroup" aria-label="Couleur">
    ${Object.keys(COLORS).map(
      (c) => html`<button
        type="button"
        role="radio"
        aria-checked=${value === c ? 'true' : 'false'}
        class=${`color${value === c ? ' on' : ''}`}
        onClick=${() => onChange(c)}
        title=${colorFem(c)}
      >
        <${Swatch} color=${COLOR_SWATCH[c]} /><span>${colorFem(c)}</span>
      </button>`,
    )}
  </div>`;
}

function yearsText(v) {
  return `${v.from}–${v.to ?? 'aujourd’hui'}`;
}

const EXAMPLES = ['Renault Captur', 'Peugeot 208', 'Renault Clio', 'Tesla Model 3'];
const STEPS = { model: 1, manual: 1, color: 2, plate: 3 };

function Progress({ step }) {
  const n = STEPS[step];
  return html`<ol class="wizard-steps" aria-label=${`Étape ${n} sur 3`}>
    ${['Modèle', 'Couleur', 'Plaque'].map((label, i) => html`<li class=${i + 1 < n ? 'done' : i + 1 === n ? 'on' : ''}>${label}</li>`)}
  </ol>`;
}

function VehicleSummary({ v }) {
  return html`<p class="muted">
    <b>${v.brand} ${v.model}</b>${v.generation ? ` (${v.generation})` : ''} · ${meters(v.lengthCm)} × ${meters(v.widthCm)}${v.source === 'base' ? ' · base automobile' : ' · saisi par vous'}
  </p>`;
}

/** Saisie de la plaque, avec aperçu au bon format. */
export function PlateInput({ value, onInput, autofocus = false }) {
  const p = normalizePlate(value);
  const typed = value.replace(/[^a-z0-9]/gi, '').length;
  return html`<${Field}
      label="Plaque d'immatriculation"
      hint=${p ? null : typed >= 4 ? 'Format non reconnu. Exemple : AB-123-CD.' : 'Exemple : AB-123-CD'}
    >
      <input
        class="input plate-input"
        value=${value}
        placeholder="AB-123-CD"
        maxlength="14"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        autofocus=${autofocus}
        onInput=${(e) => onInput(e.target.value)}
      />
    </${Field}>
    ${p ? html`<p class="plate-preview"><${Plate} plate=${p.plate} french=${p.kind !== 'autre'} />${p.kind === 'autre' ? html` <span class="muted small">plaque étrangère ?</span>` : null}</p>` : null}`;
}

export function VehicleWizard({ ctx, onDone, first = false }) {
  // (gardé pour la session : un rafraîchissement ne renvoie pas à la première étape)
  const [step, setStepRaw] = useSessionState('pe-wiz-step', 'model');
  // chaque étape commence en haut de l'écran (écran d'accueil ou fenêtre « Ajouter un véhicule »)
  const setStep = (next) => {
    setStepRaw(next);
    document.querySelectorAll('.panel, .overlay').forEach((el) => (el.scrollTop = 0));
  };
  const [text, setText] = useSessionState('pe-wiz-text', '');
  const [choice, setChoice] = useSessionState('pe-wiz-choice', null); // véhicule (sans id) en cours de création
  const [manual, setManual] = useSessionState('pe-wiz-manual', { brand: '', model: '', length: 4.2, width: 1.8 });
  const [plate, setPlate] = useSessionState('pe-wiz-plate', '');
  const [comfort, setComfort] = useSessionState('pe-wiz-comfort', 'normal');
  // une étape « couleur » ou « plaque » sans véhicule choisi (données effacées) : on reprend au début
  if (step !== 'model' && step !== 'manual' && !choice) setStepRaw('model');

  const sugg = text.trim().length >= 2 ? suggestVehicles(text) : null;

  const pick = (entry) => {
    // une couleur tapée avec le modèle (« Captur rouge ») est reprise à l'étape suivante
    setChoice(vehicleFromEntry(entry, { year: sugg?.year, color: choice?.color || sugg?.color }));
    setStep('color');
  };

  const save = async () => {
    const v = { ...choice, plate, comfort, comfortCustomCm: null };
    const r = await ctx.act('addVehicle', v, { okToast: 'Véhicule enregistré.' });
    if (r.ok) {
      for (const k of ['step', 'text', 'choice', 'manual', 'plate', 'comfort']) writeSession(`pe-wiz-${k}`, undefined);
      onDone && onDone();
    }
  };

  const title = html`<${Progress} step=${step} />`;

  if (step === 'model') {
    return html`<div class="wizard">
      ${title}
      <${Section} title="Quel est votre modèle ?">
        <${Field} label="Marque et modèle">
          <input
            class="input"
            value=${text}
            placeholder="ex. Renault Captur"
            autocomplete="off"
            onInput=${(e) => setText(e.target.value)}
            onKeyDown=${(e) => e.key === 'Enter' && sugg?.vehicles.length && pick(sugg.vehicles[0])}
          />
        </${Field}>
        ${sugg
          ? html`<div class="list" role="list">
                ${sugg.vehicles.map(
                  (v) => html`<button type="button" class="list-item" onClick=${() => pick(v)}>
                    <div class="li-main"><b>${v.brand} ${v.model}</b> <span class="muted">(${v.generation}, ${yearsText(v)})</span></div>
                    <div class="li-sub">${meters(v.lengthCm)} × ${meters(v.widthCm)} · base automobile</div>
                  </button>`,
                )}
              </div>
              ${sugg.more ? html`<p class="muted small">Précisez la marque ou le modèle pour voir les autres.</p>` : null}
              ${!sugg.vehicles.length
                ? html`<${Banner} tone="warn" icon="?">Aucun modèle de la base ne correspond. Vérifiez l'orthographe ou saisissez les dimensions.</${Banner}>`
                : null}`
          : html`<p class="muted small">Tapez la marque ou le modèle, puis choisissez dans la liste : les dimensions viennent de la base automobile.</p>
              <div class="examples">
                ${EXAMPLES.map((ex) => html`<button type="button" class="link" onClick=${() => setText(ex)}>${ex}</button>`)}
              </div>`}
        <button type="button" class="link center" onClick=${() => setStep('manual')}>Mon modèle n'est pas dans la liste</button>
      </${Section}>
    </div>`;
  }

  if (step === 'manual') {
    const valid = manual.brand.trim() && manual.model.trim();
    return html`<div class="wizard">
      ${title}
      <${Section} title="Saisie manuelle">
        <${Banner} tone="warn" icon="!">Ces dimensions seront indiquées comme « saisies par vous ». Vérifiez-les sur la carte grise ou la fiche constructeur (longueur et largeur hors rétroviseurs).</${Banner}>
        <div class="grid2">
          <${Field} label="Marque"><input class="input" value=${manual.brand} onInput=${(e) => setManual({ ...manual, brand: e.target.value })} /></${Field}>
          <${Field} label="Modèle"><input class="input" value=${manual.model} onInput=${(e) => setManual({ ...manual, model: e.target.value })} /></${Field}>
        </div>
        <${Field} label="Longueur"><${Stepper} value=${manual.length} min=${2.2} max=${6.5} step=${0.05} unit="m" onChange=${(v) => setManual({ ...manual, length: v })} /></${Field}>
        <${Field} label="Largeur (hors rétroviseurs)"><${Stepper} value=${manual.width} min=${1.3} max=${2.5} step=${0.05} unit="m" onChange=${(v) => setManual({ ...manual, width: v })} /></${Field}>
        <${Btn}
          big
          kind="primary"
          disabled=${!valid}
          onClick=${() => {
            setChoice({ brand: manual.brand.trim(), model: manual.model.trim(), generation: null, year: null, color: choice?.color || null, lengthCm: Math.round(manual.length * 100), widthCm: Math.round(manual.width * 100), source: 'manuel' });
            setStep('color');
          }}
        >Continuer</${Btn}>
        <button type="button" class="link center" onClick=${() => setStep('model')}>Revenir à la liste des modèles</button>
      </${Section}>
    </div>`;
  }

  if (step === 'color') {
    return html`<div class="wizard">
      ${title}
      <${Section} title="Quelle est sa couleur ?">
        <${VehicleSummary} v=${choice} />
        <${ColorPicker} value=${choice.color} onChange=${(c) => setChoice({ ...choice, color: c })} />
      </${Section}>
      <${Btn} big kind="primary" disabled=${!choice.color} onClick=${() => setStep('plate')}>Continuer</${Btn}>
      <button type="button" class="link center" onClick=${() => setStep(choice.source === 'base' ? 'model' : 'manual')}>Changer de modèle</button>
    </div>`;
  }

  // plaque + préférence de stationnement (§5)
  const plateOk = !!normalizePlate(plate);
  const margin = RULES.comfortMarginCm[comfort];
  const need = choice.lengthCm + margin;
  return html`<div class="wizard">
    ${title}
    <${Section} title="Votre plaque d'immatriculation">
      <p class="muted">${vehicleLabel(choice)}</p>
      <${PlateInput} value=${plate} onInput=${setPlate} />
      <p class="muted small">Elle sert à reconnaître la bonne voiture au moment de l'échange. L'autre conducteur n'en voit que la fin (par exemple ••-•23-CD), et seulement une fois la place réservée.</p>
    </${Section}>
    <${Section} title="Pour vous garer, vous préférez…">
      <${Chips} options=${COMFORT_OPTIONS} value=${comfort} onChange=${setComfort} columns=${1} label="Préférence de stationnement" />
      <p class="hint-box">Votre voiture ${meters(choice.lengthCm)} + ${margin} cm de marge = besoin estimé de <b>${meters(need)}</b>. Modifiable pour chaque recherche.</p>
    </${Section}>
    <${Btn} big kind="primary" disabled=${!plateOk} busy=${ctx.busy === 'addVehicle'} onClick=${save}>Enregistrer ce véhicule</${Btn}>
    <button type="button" class="link center" onClick=${() => setStep('color')}>Changer la couleur</button>
    <p class="muted small center">Base : ${DB_SOURCE}</p>
  </div>`;
}
