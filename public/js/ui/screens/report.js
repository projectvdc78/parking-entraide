// §32 — signaler une place libre vue en passant.
import { html, useEffect, useState } from '../../../vendor/htm-preact.js';
import { Btn, Chips, Section, Stepper, Banner } from '../components.js';
import { REPORT_OPTIONS } from '../options.js';
import { RULES } from '../../core/rules.js';

export function ReportForm({ ctx }) {
  const { view, ui, setUi, go } = ctx;
  const def = view.vehicles.find((v) => v.id === view.me.defaultVehicleId) || view.vehicles[0];
  const draft = { place: null, quality: null, lengthM: 5, useRef: false, ...(ui.draft || {}) };
  const setDraft = (d) => setUi({ draft: d });
  useEffect(() => {
    if (!draft.place && ctx.pos) setDraft({ ...draft, place: { lat: ctx.pos.lat, lng: ctx.pos.lng } });
  }, [!!ctx.pos]);

  const send = async () => {
    const r = await ctx.act('reportSpot', {
      lat: draft.place.lat,
      lng: draft.place.lng,
      quality: draft.quality,
      customLengthM: draft.quality === 'perso' ? draft.lengthM : undefined,
      refVehicleId: draft.useRef && draft.quality !== 'perso' ? def.id : undefined,
    });
    if (r.ok) go('home');
  };

  return html`<div class="form">
    <${Section} title="Où est la place ?" step="1">
      <p class="chosen">${draft.place ? 'Emplacement choisi (épingle ＋ sur la carte).' : 'En attente de votre position…'}</p>
      <div class="row">
        <${Btn} kind="ghost" disabled=${!ctx.pos} onClick=${() => setDraft({ ...draft, place: { lat: ctx.pos.lat, lng: ctx.pos.lng } })}>Ici</${Btn}>
        <${Btn}
          kind="ghost"
          onClick=${() => setUi({ pick: { label: 'Touchez la place libre sur la carte', onPick: (p) => setUi((u) => ({ draft: { ...u.draft, place: p }, pick: null })) } })}
        >Toucher la carte</${Btn}>
      </div>
    </${Section}>
    <${Section} title="Comment est la place ?" step="2">
      <${Chips} options=${REPORT_OPTIONS} value=${draft.quality} onChange=${(q) => setDraft({ ...draft, quality: q })} columns=${2} label="Taille de la place" />
      ${draft.quality === 'perso'
        ? html`<${Stepper} value=${draft.lengthM} min=${RULES.reportCustomRangeM[0]} max=${RULES.reportCustomRangeM[1]} step=${0.25} unit="m" onChange=${(v) => setDraft({ ...draft, lengthM: v })} />`
        : html`<label class="check">
            <input type="checkbox" checked=${draft.useRef} onChange=${(e) => setDraft({ ...draft, useRef: e.target.checked })} />
            <span>Comparer à mon véhicule (${def.label}) : « ma voiture y serait ${draft.quality ? REPORT_OPTIONS.find((o) => o.value === draft.quality).label.toLowerCase() : '…'} »</span>
          </label>`}
    </${Section}>
    <${Banner} tone="info" icon="i">PLACE SIGNALÉE – DISPONIBILITÉ NON GARANTIE. Le signalement expire après ${RULES.reportTtlMin} min. Un « Merci » peut vous être envoyé, mais pas de points.</${Banner}>
    <div class="sticky-actions">
      <${Btn} big kind="report" disabled=${!draft.place || !draft.quality} busy=${ctx.busy === 'reportSpot'} onClick=${send}>Signaler cette place</${Btn}>
      <${Btn} kind="ghost" onClick=${() => go('home')}>Annuler</${Btn}>
    </div>
  </div>`;
}
