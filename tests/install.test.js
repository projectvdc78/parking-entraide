// Navigateurs intégrés (TikTok, Instagram…) : reconnus, pour ne pas y proposer Google ni l'installation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inAppBrowser } from '../public/js/services/install.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';

test('TikTok et Instagram sont reconnus, Safari et Chrome non', () => {
  assert.ok(inAppBrowser(`${IPHONE} Mobile/15E148 musical_ly_39.5.0 BytedanceWebview/d8a21c6`));
  assert.ok(inAppBrowser('Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36 trill_390503 BytedanceWebview/d8a21c6'));
  assert.ok(inAppBrowser(`${IPHONE} Mobile/22F76 Instagram 380.0.0.30.82`));
  assert.ok(!inAppBrowser(`${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`));
  assert.ok(!inAppBrowser('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36'));
});
