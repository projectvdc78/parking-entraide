// Site de présentation : liens vers l'application (avec le code de parrainage s'il y en a un)
// et mise en avant des étapes d'installation du téléphone du visiteur.
(function () {
  // Adresse de l'application : à changer ici si elle déménage (nom de domaine…).
  var APP_URL = 'https://app.parklib.workers.dev/';
  // Page de dons (Ko-fi, PayPal, Tipeee…) : la même que donationUrl dans public/config.js.
  // Vide : la partie « Soutenir Parklib » reste cachée.
  var DONATION_URL = '';

  // Page anglaise (site/en/) : textes, chiffres et liens vers l'appli en anglais
  var EN = document.documentElement.lang === 'en';

  var params = new URLSearchParams(location.search);
  var code = (params.get('parrain') || params.get('ref') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z2-9]{6}$/.test(code)) code = '';

  function appLink(kind) {
    var q = [];
    if (kind === 'install') q.push('installer=1');
    if (code) q.push('parrain=' + code);
    if (EN) q.push('lang=en');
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
    return Number(n).toLocaleString(EN ? 'en-GB' : 'fr-FR');
  };
  // français : « 0 place transmise » ; anglais : « 0 spots handed over »
  var isMany = function (n) {
    return EN ? n !== 1 : n > 1;
  };
  var T = EN
    ? {
        member: ['member', 'members'],
        exchange: ['spot handed over', 'spots handed over'],
        membersLabel: ['member', 'members'],
        installs: ['phone with the app', 'phones with the app'],
        rating: ['rating', 'ratings'],
        avg: function (r, n) { return 'average driver rating (' + n + ')'; },
        on: ' from ',
        noRating: 'driver rating: no ratings yet',
        likes: function (l, n) { return 'of members like Parklib (' + l + ' out of ' + n + ')'; },
        noLikes: 'members who like Parklib: no answers yet',
        dec: '.',
      }
    : {
        member: ['membre', 'membres'],
        exchange: ['place transmise', 'places transmises'],
        membersLabel: ['membre inscrit', 'membres inscrits'],
        installs: ['téléphone équipé', 'téléphones équipés'],
        rating: ['avis', 'avis'],
        avg: function (r, n) { return 'note moyenne des conducteurs (' + n + ')'; },
        on: ' sur ',
        noRating: 'note des conducteurs : pas encore d’avis',
        likes: function (l, n) { return 'des membres aiment Parklib (' + l + ' sur ' + n + ')'; },
        noLikes: 'membres qui aiment Parklib : pas encore d’avis',
        dec: ',',
      };
  var word = function (n, pair) {
    return isMany(n) ? pair[1] : pair[0];
  };
  var plural = function (n, one, many) {
    return nb(n) + ' ' + (isMany(n) ? many : one);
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
    var line = [plural(s.members, T.member[0], T.member[1]), plural(s.exchanges, T.exchange[0], T.exchange[1])];
    fill('[data-stat="members"]', nb(s.members), word(s.members, T.membersLabel));
    fill('[data-stat="installs"]', nb(s.installs), word(s.installs, T.installs));
    fill('[data-stat="exchanges"]', nb(s.exchanges), word(s.exchanges, T.exchange));
    if (s.ratings > 0 && s.rating != null) {
      var r = String(s.rating).replace('.', T.dec);
      fill('[data-stat="rating"]', '★ ' + r + '/5', T.avg(r, plural(s.ratings, T.rating[0], T.rating[1])));
      line.unshift('★ ' + r + '/5' + T.on + plural(s.ratings, T.rating[0], T.rating[1]));
    } else fill('[data-stat="rating"]', '★ –', T.noRating);
    if (s.votes > 0) {
      fill('[data-stat="likes"]', Math.round((s.likes / s.votes) * 100) + (EN ? '%' : ' %'), T.likes(nb(s.likes), plural(s.votes, T.rating[0], T.rating[1])));
    } else fill('[data-stat="likes"]', '👍 –', T.noLikes);
    if (s.installs > 0) fill('[data-stat-installs]', plural(s.installs, T.installs[0], T.installs[1]));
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

  // Visiteur dont le navigateur est dans l'autre langue : petit bandeau pour changer de version
  // (pas de redirection automatique : chacun reste libre, et les moteurs de recherche voient les deux pages)
  var browserFr = /^fr/i.test(navigator.language || '');
  var KEY = 'parklib-site-lang-hint';
  var hinted = false;
  try {
    hinted = !!localStorage.getItem(KEY);
  } catch (e) {}
  if (!hinted && browserFr === EN) {
    var bar = document.createElement('div');
    bar.className = 'lang-banner';
    var link = document.createElement('a');
    link.href = EN ? '../' : 'en/';
    link.textContent = EN ? 'Voir cette page en français' : 'View this page in English';
    link.setAttribute('hreflang', EN ? 'fr' : 'en');
    link.setAttribute('lang', EN ? 'fr' : 'en');
    var close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', EN ? 'Close' : 'Fermer');
    close.textContent = '✕';
    close.onclick = function () {
      bar.remove();
      try {
        localStorage.setItem(KEY, '1');
      } catch (e) {}
    };
    bar.appendChild(document.createTextNode(EN ? '🇫🇷 ' : '🇬🇧 '));
    bar.appendChild(link);
    bar.appendChild(close);
    document.body.insertBefore(bar, document.body.firstChild);
  }
  document.querySelectorAll('[data-lang-switch]').forEach(function (a) {
    a.addEventListener('click', function () {
      try {
        localStorage.setItem(KEY, '1');
      } catch (e) {}
    });
  });

  // Téléphone du visiteur : ses étapes d'installation passent en premier
  var ua = navigator.userAgent || '';
  var device = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/i.test(ua) ? 'android' : 'desktop';
  var card = document.querySelector('.install-card[data-device="' + device + '"]');
  if (card) {
    card.classList.add('mine');
    card.parentNode.insertBefore(card, card.parentNode.firstChild);
  }
})();
