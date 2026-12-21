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

  // Téléphone du visiteur : ses étapes d'installation passent en premier
  var ua = navigator.userAgent || '';
  var device = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/i.test(ua) ? 'android' : 'desktop';
  var card = document.querySelector('.install-card[data-device="' + device + '"]');
  if (card) {
    card.classList.add('mine');
    card.parentNode.insertBefore(card, card.parentNode.firstChild);
  }
})();
