// Site de présentation : liens vers l'application (avec le code de parrainage s'il y en a un)
// et mise en avant des étapes d'installation du téléphone du visiteur.
(function () {
  // Adresse de l'application : à changer ici si elle déménage (nom de domaine…).
  var APP_URL = 'https://app.parklib.workers.dev/';
  // Page de dons (Ko-fi, PayPal, Tipeee…) : la même que donationUrl dans public/config.js.
  // Vide : la partie « Soutenir Parklib » reste cachée.
  var DONATION_URL = '';

  var params = new URLSearchParams(location.search);
  var code = (params.get('parrain') || params.get('ref') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z2-9]{6}$/.test(code)) code = '';

  function appLink(kind) {
    var q = [];
    if (kind === 'install') q.push('installer=1');
    if (code) q.push('parrain=' + code);
    return APP_URL + (q.length ? '?' + q.join('&') : '');
  }

  document.querySelectorAll('a[data-app]').forEach(function (a) {
    a.href = appLink(a.getAttribute('data-app'));
  });
  document.querySelectorAll('a[data-app-page]').forEach(function (a) {
    a.href = APP_URL + a.getAttribute('data-app-page');
  });

  if (/^https:\/\/\S+$/.test(DONATION_URL)) {
    document.querySelectorAll('a[data-donate]').forEach(function (a) {
      a.href = DONATION_URL;
    });
    document.querySelectorAll('[data-donate-box]').forEach(function (el) {
      el.hidden = false;
    });
  }

  if (code) {
    document.getElementById('invite-code').textContent = code;
    document.getElementById('invite').hidden = false;
  }

  // Chiffres réels de l'application (membres, téléphones équipés, échanges, notes, avis),
  // lus en direct : rien n'est écrit en dur dans la page.
  var nb = function (n) {
    return Number(n).toLocaleString('fr-FR');
  };
  var plural = function (n, one, many) {
    return nb(n) + ' ' + (n > 1 ? many : one);
  };
  function fill(sel, value, label) {
    document.querySelectorAll(sel).forEach(function (el) {
      el.querySelector('[data-value]').textContent = value;
      var l = el.querySelector('[data-label]');
      if (l && label) l.textContent = label;
      el.hidden = false;
    });
  }
  function showStats(s) {
    var line = [plural(s.members, 'membre', 'membres'), plural(s.exchanges, 'place transmise', 'places transmises')];
    fill('[data-stat="members"]', nb(s.members), s.members > 1 ? 'membres inscrits' : 'membre inscrit');
    fill('[data-stat="installs"]', nb(s.installs), s.installs > 1 ? 'téléphones équipés' : 'téléphone équipé');
    fill('[data-stat="exchanges"]', nb(s.exchanges), s.exchanges > 1 ? 'places transmises' : 'place transmise');
    if (s.ratings > 0 && s.rating != null) {
      var r = String(s.rating).replace('.', ',');
      fill('[data-stat="rating"]', '★ ' + r + '/5', 'note moyenne des conducteurs (' + plural(s.ratings, 'avis', 'avis') + ')');
      line.unshift('★ ' + r + '/5 sur ' + plural(s.ratings, 'avis', 'avis'));
    } else fill('[data-stat="rating"]', '★ –', 'note des conducteurs : pas encore d’avis');
    if (s.votes > 0) {
      fill('[data-stat="likes"]', Math.round((s.likes / s.votes) * 100) + ' %', 'des membres aiment Parklib (' + nb(s.likes) + ' sur ' + plural(s.votes, 'avis', 'avis') + ')');
    } else fill('[data-stat="likes"]', '👍 –', 'membres qui aiment Parklib : pas encore d’avis');
    if (s.installs > 0) fill('[data-stat-installs]', plural(s.installs, 'téléphone équipé', 'téléphones équipés'));
    if (s.members > 1) fill('[data-stat-join]', nb(s.members));
    document.getElementById('chiffres').hidden = false;
    var hero = document.querySelector('[data-stats-line]');
    if (hero) {
      hero.textContent = line.join(' · ');
      hero.hidden = false;
    }
  }
  if (window.fetch) {
    fetch(APP_URL + 'api/stats', { headers: { Accept: 'application/json' } })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (s) {
        if (s && typeof s.members === 'number') showStats(s);
      })
      .catch(function () {});
  }

  // Téléphone du visiteur : ses étapes d'installation passent en premier
  var ua = navigator.userAgent || '';
  var device = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/i.test(ua) ? 'android' : 'desktop';
  var card = document.querySelector('.install-card[data-device="' + device + '"]');
  if (card) {
    card.classList.add('mine');
    card.parentNode.insertBefore(card, card.parentNode.firstChild);
  }
})();
