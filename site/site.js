// Site de présentation : liens vers l'application (avec le code de parrainage s'il y en a un)
// et mise en avant des étapes d'installation du téléphone du visiteur.
(function () {
  // Adresse de l'application : à changer ici si elle déménage (nom de domaine…).
  var APP_URL = 'https://parklib.netlify.app/';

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

  if (code) {
    document.getElementById('invite-code').textContent = code;
    document.getElementById('invite').hidden = false;
  }

  // Chiffres réels de l'application (membres, installations, échanges, notes, avis).
  // Un chiffre n'apparaît qu'à partir d'un minimum, pour ne pas afficher « 3 membres » au lancement.
  // Pour tout voir quand même (équipe) : ajoutez ?chiffres=tous à l'adresse du site.
  var MIN = { members: 20, installs: 10, exchanges: 10, ratings: 5, votes: 5 };
  var all = params.get('chiffres') === 'tous';
  var nb = function (n) {
    return Number(n).toLocaleString('fr-FR');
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
    var line = [];
    var shown = 0;
    if (s.rating != null && (all || s.ratings >= MIN.ratings)) {
      var r = String(s.rating).replace('.', ',');
      fill('[data-stat="rating"]', '★ ' + r + '/5', 'note moyenne des conducteurs (' + nb(s.ratings) + ' avis)');
      line.push('★ ' + r + '/5 sur ' + nb(s.ratings) + ' avis');
      shown++;
    }
    if (all || s.members >= MIN.members) {
      fill('[data-stat="members"]', nb(s.members));
      fill('[data-stat-join]', nb(s.members));
      line.push(nb(s.members) + ' membres');
      shown++;
    }
    if (all || s.exchanges >= MIN.exchanges) {
      fill('[data-stat="exchanges"]', nb(s.exchanges));
      line.push(nb(s.exchanges) + ' places transmises');
      shown++;
    }
    if (all || s.installs >= MIN.installs) {
      fill('[data-stat="installs"]', nb(s.installs));
      fill('[data-stat-installs]', nb(s.installs));
      shown++;
    }
    if (s.votes && (all || s.votes >= MIN.votes)) {
      fill('[data-stat="likes"]', Math.round((s.likes / s.votes) * 100) + ' %', "des membres aiment Parklib (" + nb(s.likes) + ' sur ' + nb(s.votes) + ' avis)');
      shown++;
    }
    if (shown) document.getElementById('chiffres').hidden = false;
    var hero = document.querySelector('[data-stats-line]');
    if (hero && line.length) {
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
