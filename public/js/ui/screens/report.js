// §32 — signaler une place libre vue en passant.
import { html, useEffect, useState } from '../../../vendor/htm-preact.js';
import { Btn, Chips, Section, Banner } from '../components.js';
import { LocationNotice } from '../location-notice.js';
import { REPORT_OPTIONS } from '../options.js';
import { RULES } from '../../core/rules.js';
import { spotLengthCm } from '../../core/engine.js';
import { meters } from '../../core/format.js';

export function ReportForm({ ctx }) {
  const { view, ui, setUi, go } = ctx;
  const def = view.vehicles.find((v) => v.id === view.me.defaultVehicleId) || view.vehicles[0];
  const draft = { place: null, quality: null, useRef: false, ...(ui.draft || {}) };
  const setDraft = (d) => setUi({ draft: d });
  useEffect(() => {
    if (!draft.place && ctx.pos) setDraft({ ...draft, place: { lat: ctx.pos.lat, lng: ctx.pos.lng } });
  }, [!!ctx.pos]);

  const send = async () => {
    const r = await ctx.act('reportSpot', {
      lat: draft.place.lat,
      lng: draft.place.lng,
      quality: draft.quality,
      refVehicleId: draft.useRef ? def.id : undefined,
    });
    if (r.ok) go('home');
  };

  return html`<div class="form">
    <${LocationNotice} ctx=${ctx} />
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
      <${Chips}
        options=${draft.useRef ? REPORT_OPTIONS.map((o) => ({ ...o, hint: `≈ ${meters(spotLengthCm(def, o.value))}` })) : REPORT_OPTIONS}
        value=${draft.quality}
        onChange=${(q) => setDraft({ ...draft, quality: q })}
        columns=${2}
        label="Taille de la place"
      />
      <label class="check">
        <input type="checkbox" checked=${draft.useRef} onChange=${(e) => setDraft({ ...draft, useRef: e.target.checked })} />
        <span>Prendre ma voiture comme repère (${def.label}, ${meters(def.lengthCm)})</span>
      </label>
    </${Section}>
    <${Banner} tone="info" icon="i">PLACE SIGNALÉE – DISPONIBILITÉ NON GARANTIE. Le signalement expire après ${RULES.reportTtlMin} min. Un « Merci » peut vous être envoyé, mais pas de points.</${Banner}>
    <div class="sticky-actions">
      <${Btn} big kind="report" disabled=${!draft.place || !draft.quality} busy=${ctx.busy === 'reportSpot'} onClick=${send}>Signaler cette place</${Btn}>
      <${Btn} kind="ghost" onClick=${() => go('home')}>Annuler</${Btn}>
    </div>
  </div>`;
}
