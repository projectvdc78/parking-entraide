// Guidage jusqu'à la place : lecture de l'itinéraire, consignes, progression, écart au trajet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOsrm, stepText, spokenDistance, stepIcon, routeProgress, isOffRoute, remainingLine, snapToRoute } from '../public/js/core/route.js';
import { bearingDeg, destinationPoint, distanceM } from '../public/js/core/geo.js';
import { fakeOsrm, parseOsrmUrl } from './route-fake.js';

const A = { lat: 48.8566, lng: 2.3522 };
const corner = destinationPoint(A, 300, 0); // 300 m au nord
const B = destinationPoint(corner, 200, 90); // puis 200 m à l'est
const route = parseOsrm(fakeOsrm(A, B));

test("l'itinéraire est lu : tracé, longueur, étapes", () => {
  assert.ok(route);
  assert.ok(Math.abs(route.distanceM - 500) < 5, String(route.distanceM));
  assert.equal(route.line[0][0], A.lat);
  assert.deepEqual(route.steps.map((s) => s.type), ['depart', 'turn', 'arrive']);
  assert.ok(Math.abs(route.steps[1].along - 300) < 5, String(route.steps[1].along));
  assert.ok(Math.abs(route.cum.at(-1) - 500) < 5);
});

test('une réponse sans itinéraire donne null', () => {
  assert.equal(parseOsrm({ code: 'NoRoute', routes: [] }), null);
  assert.equal(parseOsrm(null), null);
  assert.equal(parseOsrm({ code: 'Ok', routes: [{ geometry: { coordinates: [[2, 48]] } }] }), null);
});

test('consignes en français', () => {
  assert.equal(stepText({ type: 'turn', modifier: 'right', name: 'Rue de Rivoli' }), 'Tournez à droite, Rue de Rivoli');
  assert.equal(stepText({ type: 'turn', modifier: 'slight left', name: '' }), 'Serrez à gauche');
  assert.equal(stepText({ type: 'roundabout', exit: 2, name: 'Avenue Foch' }), 'Au rond-point, prenez la 2e sortie, Avenue Foch');
  assert.equal(stepText({ type: 'roundabout', exit: 1, name: '' }), 'Au rond-point, prenez la 1re sortie');
  assert.equal(stepText({ type: 'new name', modifier: 'straight', name: 'Boulevard Voltaire' }), 'Continuez sur Boulevard Voltaire');
  assert.equal(stepText({ type: 'arrive', modifier: 'left' }), 'Arrivée à la place, sur votre gauche');
  assert.equal(stepText({ type: 'depart', name: 'Rue X' }), 'Partez sur Rue X');
  assert.equal(stepText({ type: 'turn', modifier: 'uturn', ref: 'D 7' }), 'Faites demi-tour, D 7');
  assert.equal(stepText({ type: 'fork', modifier: 'slight right', name: '' }), 'À la fourche, restez à droite');
});

test('distances annoncées comme un GPS', () => {
  assert.equal(spokenDistance(37), '40 mètres');
  assert.equal(spokenDistance(4), '10 mètres');
  assert.equal(spokenDistance(276), '300 mètres');
  assert.equal(spokenDistance(1240), '1,2 kilomètre');
  assert.equal(spokenDistance(2500), '2,5 kilomètres');
});

test('flèches', () => {
  assert.equal(stepIcon({ type: 'turn', modifier: 'sharp left' }), 'left');
  assert.equal(stepIcon({ type: 'turn', modifier: 'right' }), 'right');
  assert.equal(stepIcon({ type: 'rotary', exit: 3 }), 'roundabout');
  assert.equal(stepIcon({ type: 'arrive' }), 'arrive');
  assert.equal(stepIcon({ type: 'continue', modifier: 'uturn' }), 'uturn');
  assert.equal(stepIcon(null), 'straight');
});

test('progression : prochaine manœuvre, distance et durée restantes', () => {
  const start = routeProgress(route, A);
  assert.equal(start.next.type, 'turn');
  assert.ok(Math.abs(start.toNextM - 300) < 5);
  assert.ok(Math.abs(start.remainingM - 500) < 5);
  assert.ok(start.offRouteM < 1);

  const mid = routeProgress(route, destinationPoint(A, 200, 0));
  assert.ok(Math.abs(mid.toNextM - 100) < 5, String(mid.toNextM));
  assert.ok(Math.abs(mid.remainingS - (300 / 500) * route.durationS) < 3);

  const after = routeProgress(route, destinationPoint(corner, 50, 90));
  assert.equal(after.next.type, 'arrive');
  assert.ok(Math.abs(after.toNextM - 150) < 5);
  assert.ok(Math.abs(after.remainingM - 150) < 5);
});

test('écart au trajet : recalcul nécessaire au-delà de ~45 m (plus la précision GPS)', () => {
  const near = routeProgress(route, destinationPoint(destinationPoint(A, 150, 0), 20, 90));
  assert.ok(Math.abs(near.offRouteM - 20) < 2);
  assert.equal(isOffRoute(near, 10), false);
  const far = routeProgress(route, destinationPoint(destinationPoint(A, 150, 0), 120, 270));
  assert.equal(isOffRoute(far, 10), true);
  // GPS imprécis : on tolère un peu plus avant de recalculer
  const mid = routeProgress(route, destinationPoint(destinationPoint(A, 150, 0), 60, 270));
  assert.equal(isOffRoute(mid, 5), true);
  assert.equal(isOffRoute(mid, 30), false);
});

test('le tracé restant raccourcit et commence à la position du conducteur', () => {
  const p = routeProgress(route, destinationPoint(A, 100, 0));
  const rest = remainingLine(route, p);
  assert.ok(distanceM({ lat: rest[0][0], lng: rest[0][1] }, destinationPoint(A, 100, 0)) < 2);
  assert.deepEqual(rest.at(-1), route.line.at(-1));
  assert.ok(rest.length < route.line.length);
  assert.equal(remainingLine(route, null), route.line);
});

test('faux service : coordonnées relues dans la requête', () => {
  const q = parseOsrmUrl('https://x/route/v1/driving/2.352200,48.856600;2.355000,48.859000?overview=full');
  assert.deepEqual(q, { from: { lng: 2.3522, lat: 48.8566 }, to: { lng: 2.355, lat: 48.859 } });
});

test('cap : direction entre deux points, et sens de la route là où se trouve le conducteur', () => {
  for (const [deg, name] of [[0, 'nord'], [90, 'est'], [180, 'sud'], [270, 'ouest']]) {
    assert.ok(Math.abs(bearingDeg(A, destinationPoint(A, 200, deg)) - deg) < 0.5, name);
  }
  // GPS à 10 m à côté de la route : posé dessus, tourné dans le sens de la marche
  const at = (p) => snapToRoute(route, routeProgress(route, p));
  const a = at(destinationPoint(destinationPoint(A, 150, 0), 10, 90));
  assert.ok(distanceM(a, destinationPoint(A, 150, 0)) < 2, JSON.stringify(a));
  assert.ok(a.heading < 1 || a.heading > 359, `vers le nord : ${a.heading}`);
  assert.ok(Math.abs(at(destinationPoint(destinationPoint(corner, 100, 90), 8, 0)).heading - 90) < 1, "vers l'est après le virage");
});
