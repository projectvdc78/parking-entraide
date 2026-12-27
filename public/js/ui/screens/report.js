// §32 — signaler une place libre vue en passant.
import { html, useEffect, useState } from '../../../vendor/htm-preact.js';
import { Btn, Chips, Section } from '../components.js';
import { LocationNotice } from '../location-notice.js';
import { REPORT_OPTIONS } from '../options.js';
import { RULES } from '../../core/rules.js';
import { spotLengthCm } from '../../core/engine.js';
import { meters } from '../../core/format.js';
import { KindFields } from '../spot-kind.js';
import { PlacePicker } from '../place-picker.js';

export function ReportForm({ ctx }) {
  const { view, ui, setUi, go } = ctx;
  const def = view.vehicles.find((v) => v.id === view.me.defaultVehicleId) || view.vehicles[0];
  const draft = { place: null, quality: null, price: null, zone: null, useRef: false, ...(ui.draft || {}) };
  const setDraft = (d) => setUi({ draft: d });
  useEffect(() => {
    if (!draft.place && ctx.pos) setDraft({ ...draft, place: { kind: 'me', lat: ctx.pos.lat, lng: ctx.pos.lng, title: 'Ma position', sub: '', label: 'Ma position' } });
  }, [!!ctx.pos]);

  const send = async () => {
    const r = await ctx.act('reportSpot', {
      lat: draft.place.lat,
      lng: draft.place.lng,
      quality: draft.quality,
      price: draft.price,
      zone: draft.zone,
      refVehicleId: draft.useRef ? def.id : undefined,
    });
    if (r.ok) go('home');
  };

  return html`<div class="form">
    <${LocationNotice} ctx=${ctx} />
    <${Section} title="Où est la place ?" step="1">
      <${PlacePicker}
        ctx=${ctx}
        placeholder="Adresse de la place"
        pickTitle="Où est la place libre ?"
        value=${draft.place}
        onChange=${(p) => setUi((u) => ({ draft: { ...draft, ...(u.draft || {}), place: p } }))}
      />
      ${!draft.place && !ctx.pos ? html`<p class="muted small">En attente de votre position…</p>` : null}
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
        <span>Comparer à ma voiture (${def.label}, ${meters(def.lengthCm)})</span>
      </label>
    </${Section}>
    <${Section} title="Gratuite ou payante ? (facultatif)" step="3"><${KindFields} draft=${draft} setDraft=${setDraft} /></${Section}>
    <p class="muted small">Place affichée ${RULES.reportTtlMin} min, sans garantie qu'elle soit encore libre. Un « Merci » peut vous être envoyé, mais pas de points.</p>
    <div class="sticky-actions duo">
      <${Btn} kind="ghost" onClick=${() => go('home')}>Annuler</${Btn}>
      <${Btn} big kind="report" disabled=${!draft.place || !draft.quality} busy=${ctx.busy === 'reportSpot'} onClick=${send}>Signaler cette place</${Btn}>
    </div>
  </div>`;
}
