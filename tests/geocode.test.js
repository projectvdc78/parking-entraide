import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromGeopf, rankPlaces, searchPlaces, reverseAddress } from '../public/js/services/geocode.js';
import { donationUrl } from '../public/js/services/donation.js';

const addr = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [2.3611, 48.8554] },
  properties: { _type: 'address', label: '12 Rue de Rivoli 75004 Paris', name: '12 Rue de Rivoli', postcode: '75004', city: 'Paris', type: 'housenumber', score: 0.97 },
};
const poi = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [2.3735, 48.8443] },
  properties: { _type: 'poi', name: ['Gare de Lyon'], toponym: 'Gare de Lyon', category: ['gare voyageurs uniquement', 'transport'], city: ['Paris 12e Arrondissement', 'Paris'], postcode: ['75012'], score: 0.86 },
};

test('adresses et lieux de la Géoplateforme : nom, précision, libellé', () => {
  assert.deepEqual(fromGeopf(addr), { kind: 'address', title: '12 Rue de Rivoli', sub: '75004 Paris', label: '12 Rue de Rivoli 75004 Paris', lat: 48.8554, lng: 2.3611 });
  assert.deepEqual(fromGeopf(poi), {
    kind: 'poi',
    title: 'Gare de Lyon',
    sub: 'Paris 12e Arrondissement · gare voyageurs uniquement',
    label: 'Gare de Lyon, Paris 12e Arrondissement',
    lat: 48.8443,
    lng: 2.3735,
  });
});

test('classement : pertinence, bonus de proximité, sans doublon', () => {
  const near = { lat: 48.8566, lng: 2.3522 };
  const far = { kind: 'address', title: '12 Rue de Rivoli', sub: '06000 Nice', lat: 43.7, lng: 7.27, score: 0.95 };
  const close = { kind: 'address', title: '12 Rue de Rivoli', sub: '75004 Paris', lat: 48.8554, lng: 2.3611, score: 0.9 };
  const dup = { ...close, score: 0.5 };
  const out = rankPlaces([far, close, dup], near);
  assert.deepEqual(out.map((r) => r.sub), ['75004 Paris', '06000 Nice']);
  assert.equal('score' in out[0], false);
});

test('recherche : service suivant si le premier échoue, rien sous 3 lettres', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u) => {
    calls.push(String(u));
    if (String(u).includes('geopf')) return { ok: false };
    return { ok: true, json: async () => [{ display_name: 'Place Bellecour, 2e Arrondissement, Lyon, Métropole de Lyon, France', lat: '45.7578', lon: '4.832' }] };
  };
  try {
    assert.deepEqual(await searchPlaces('Pl'), []);
    const r = await searchPlaces('Place Bellecour');
    assert.equal(r[0].title, 'Place Bellecour, 2e Arrondissement');
    assert.equal(r[0].lat, 45.7578);
    assert.ok(calls[0].includes('index=address%2Cpoi'));
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('adresse d’un point : « Près de » si loin, mémorisée', async () => {
  let n = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    n++;
    return { ok: true, json: async () => ({ features: [{ ...addr, properties: { ...addr.properties, distance: 400 } }] }) };
  };
  try {
    const p = { lat: 48.85541, lng: 2.36111 };
    const a = await reverseAddress(p);
    assert.equal(a.title, 'Près de 12 Rue de Rivoli');
    assert.equal(a.sub, '75004 Paris');
    await reverseAddress({ lat: 48.85542, lng: 2.36112 });
    assert.equal(n, 1);
    assert.equal(await reverseAddress(null), null);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('dons : lien https seulement, sinon masqué', () => {
  assert.equal(donationUrl({ donationUrl: '' }), '');
  assert.equal(donationUrl({ donationUrl: 'http://ko-fi.com/x' }), '');
  assert.equal(donationUrl({ donationUrl: 'javascript:alert(1)' }), '');
  assert.equal(donationUrl({ donationUrl: ' https://ko-fi.com/parkavoo ' }), 'https://ko-fi.com/parkavoo');
});
