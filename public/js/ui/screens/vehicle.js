// §4 / §5 — enregistrer un véhicule avec l'assistant d'identification.
import { html, useState } from '../../../vendor/htm-preact.js';
import { Btn, Chips, Field, Section, Stepper, Banner, Swatch } from '../components.js';
import { identifyVehicle, vehicleFromEntry } from '../../core/vehicle-parser.js';
import { DB_SOURCE } from '../../core/vehicles-db.js';
import { COLORS, COLOR_SWATCH, meters, colorFem } from '../../core/format.js';
import { COMFORT_OPTIONS } from '../options.js';
import { RULES } from '../../core/rules.js';

const EXAMPLES = ['Renault Captur 2023 rouge', 'Peugeot 208 blanche 2021', 'Clio 5 grise', 'Tesla Model 3 noire'];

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

export function VehicleWizard({ ctx, onDone, first = false }) {
  const [step, setStep] = useState('describe');
  const [text, setText] = useState('');
  const [result, setResult] = useState(null);
  const [choice, setChoice] = useState(null); // véhicule (sans id) en cours de création
  const [manual, setManual] = useState({ brand: '', model: '', length: 4.2, width: 1.8 });
  const [comfort, setComfort] = useState('normal');
  const [custom, setCustom] = useState(60);

  const identify = (q = text) => {
    const r = identifyVehicle(q);
    setText(q);
    setResult(r);
    setStep('choose');
  };

  const pick = (entry) => {
    setChoice({ ...vehicleFromEntry(entry, { year: result.year, color: result.color }) });
    setStep('confirm');
  };

  const save = async () => {
    const v = { ...choice, comfort, comfortCustomCm: comfort === 'perso' ? custom : null };
    const r = await ctx.act('addVehicle', v, { okToast: 'Véhicule enregistré.' });
    if (r.ok) onDone && onDone();
  };

  if (step === 'describe') {
    return html`<div class="wizard">
      <${Section} title="Votre véhicule" step=${first ? '2' : null}>
        <p class="muted">Décrivez-le simplement : l'assistant le reconnaît, puis les dimensions viennent de la base automobile.</p>
        <${Field} label="Marque, modèle, année, couleur">
          <input
            class="input"
            value=${text}
            placeholder="ex. Renault Captur 2023 rouge"
            autocomplete="off"
            onInput=${(e) => setText(e.target.value)}
            onKeyDown=${(e) => e.key === 'Enter' && text.trim() && identify()}
          />
        </${Field}>
        <div class="examples">
          ${EXAMPLES.map((ex) => html`<button type="button" class="link" onClick=${() => identify(ex)}>${ex}</button>`)}
        </div>
        <${Btn} big kind="primary" disabled=${!text.trim()} onClick=${() => identify()}>Identifier mon véhicule</${Btn}>
        <button type="button" class="link center" onClick=${() => setStep('manual')}>Saisir les dimensions moi-même</button>
      </${Section}>
    </div>`;
  }

  if (step === 'choose') {
    const cands = result?.candidates || [];
    return html`<div class="wizard">
      <${Section} title="Est-ce votre véhicule ?">
        ${cands.length
          ? html`<p class="muted">
              Reconnu dans « ${result.query} »${result.year ? html` · année <b>${result.year}</b>` : ''}${result.color ? html` · couleur <b>${colorFem(result.color)}</b>` : ''}
            </p>`
          : html`<${Banner} tone="warn" icon="?">Aucun véhicule de la base ne correspond. Essayez une autre formulation ou saisissez les dimensions.</${Banner}>`}
        <div class="list">
          ${cands.map(
            (c) => html`<button type="button" class="list-item" onClick=${() => pick(c.vehicle)}>
              <div class="li-main">
                <b>${c.vehicle.brand} ${c.vehicle.model}</b> <span class="muted">(${c.vehicle.generation}, ${yearsText(c.vehicle)})</span>
              </div>
              <div class="li-sub">${meters(c.vehicle.lengthCm)} × ${meters(c.vehicle.widthCm)} · source : base automobile</div>
              <span class=${`badge badge-${c.confidence}`}>${c.confidence === 'haute' ? 'Très probable' : c.confidence === 'moyenne' ? 'Probable' : 'Possible'}</span>
            </button>`,
          )}
        </div>
        <div class="row">
          <${Btn} kind="ghost" onClick=${() => setStep('describe')}>Modifier ma saisie</${Btn}>
          <${Btn} kind="ghost" onClick=${() => setStep('manual')}>Saisie manuelle</${Btn}>
        </div>
      </${Section}>
    </div>`;
  }

  if (step === 'manual') {
    const valid = manual.brand.trim() && manual.model.trim();
    return html`<div class="wizard">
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
            setChoice({ brand: manual.brand.trim(), model: manual.model.trim(), generation: null, year: null, color: null, lengthCm: Math.round(manual.length * 100), widthCm: Math.round(manual.width * 100), source: 'manuel' });
            setStep('confirm');
          }}
        >Continuer</${Btn}>
        <button type="button" class="link center" onClick=${() => setStep('describe')}>Retour à l'assistant</button>
      </${Section}>
    </div>`;
  }

  // confirmation : couleur + préférence de stationnement (§5)
  const need = choice.lengthCm + (comfort === 'perso' ? custom : RULES.comfortMarginCm[comfort]);
  return html`<div class="wizard">
    <${Section} title="Couleur">
      <p class="muted">${choice.brand} ${choice.model}${choice.generation ? ` (${choice.generation})` : ''} · ${meters(choice.lengthCm)} × ${meters(choice.widthCm)}
        ${choice.source === 'base' ? ' · source : base automobile' : ' · saisi par vous'}</p>
      <${ColorPicker} value=${choice.color} onChange=${(c) => setChoice({ ...choice, color: c })} />
    </${Section}>
    <${Section} title="Pour vous garer, vous préférez…">
      <${Chips} options=${COMFORT_OPTIONS} value=${comfort} onChange=${setComfort} columns=${2} label="Préférence de stationnement" />
      ${comfort === 'perso'
        ? html`<${Field} label="Marge souhaitée (devant + derrière)"><${Stepper} value=${custom} min=${10} max=${300} step=${10} unit="cm" onChange=${setCustom} /></${Field}>`
        : null}
      <p class="hint-box">Votre voiture ${meters(choice.lengthCm)} + ${COMFORT_OPTIONS.find((o) => o.value === comfort).label} = besoin estimé de <b>${meters(need)}</b>. Modifiable pour chaque recherche.</p>
    </${Section}>
    <${Btn} big kind="primary" disabled=${!choice.color} busy=${ctx.busy === 'addVehicle'} onClick=${save}>Enregistrer ce véhicule</${Btn}>
    ${!choice.color ? html`<p class="muted center">Choisissez la couleur : l'autre conducteur s'en sert pour vous reconnaître.</p>` : null}
    <p class="muted small center">Base : ${DB_SOURCE}</p>
  </div>`;
}
