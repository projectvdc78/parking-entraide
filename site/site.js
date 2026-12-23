// Site de présentation : liens vers l'application (avec le code de parrainage s'il y en a un)
// étapes d'installation du téléphone du visiteur, chiffres en direct et animations.
(function () {
  // Adresse de l'application : à changer ici si elle déménage (nom de domaine…).
  var APP_URL = 'https://app.parkavoo.com/';
  // Page de dons (Ko-fi, PayPal, Tipeee…) : la même que donationUrl dans public/config.js.
  // Vide : la partie « Soutenir Parkavoo » reste cachée.
  var DONATION_URL = '';

  // Ancienne adresse ou « www » : renvoi vers parkavoo.com, en gardant la page et le code d'invitation
  if (/\.workers\.dev$|^www\./.test(location.hostname)) {
    location.replace('https://parkavoo.com' + location.pathname + location.search + location.hash);
    return;
  }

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
        likes: function (l, n) { return 'of members like Parkavoo (' + l + ' out of ' + n + ')'; },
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
        likes: function (l, n) { return 'des membres aiment Parkavoo (' + l + ' sur ' + n + ')'; },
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
  // le chiffre monte de 0 à sa vraie valeur quand on le voit
  function countUp(sel, n) {
    if (!document.documentElement.classList.contains('anim') || !(n > 0)) return;
    document.querySelectorAll(sel + ' [data-value]').forEach(function (el) {
      new IntersectionObserver(function (e, me) {
        if (!e[0].isIntersecting) return;
        me.disconnect();
        var t0 = performance.now();
        (function step(t) {
          var k = Math.min(1, Math.max(0, (t - t0) / 900));
          el.textContent = nb(Math.round(n * (1 - Math.pow(1 - k, 3))));
          if (k < 1) requestAnimationFrame(step);
        })(t0);
      }).observe(el);
    });
  }
  // Un chiffre n'apparaît sur le site que s'il est assez grand pour rassurer. Il reste toujours vrai.
  var MIN_COUNT = 100; // membres, téléphones équipés, places transmises
  var MIN_REVIEWS = 10; // note moyenne, part des « j'aime »
  // Membres fondateurs : vrai prochain numéro ; tout disparaît quand les 10 000 sont donnés
  function showFounders(s) {
    if (typeof s.founders !== 'number') return;
    var left = s.foundersMax - s.founders;
    if (left <= 0) {
      document.querySelectorAll('[data-founders]').forEach(function (el) { el.hidden = true; });
      return;
    }
    if (s.founders < MIN_COUNT) return; // la carte garde son « N° ? »
    document.querySelector('[data-founder-next]').textContent = s.founders + 1;
    var p = document.querySelector('[data-founders-left]');
    p.querySelector('b').textContent = nb(left);
    p.hidden = false;
  }
  function showStats(s) {
    showFounders(s);
    var line = [];
    var shown = 0;
    [['members', T.member, T.membersLabel], ['installs', T.installs, T.installs], ['exchanges', T.exchange, T.exchange]].forEach(function (c) {
      var n = s[c[0]];
      if (!(n >= MIN_COUNT)) return;
      shown++;
      fill('[data-stat="' + c[0] + '"]', nb(n), word(n, c[2]));
      if (c[0] !== 'installs') line.push(plural(n, c[1][0], c[1][1]));
    });
    if (s.ratings >= MIN_REVIEWS && s.rating != null) {
      shown++;
      var r = String(s.rating).replace('.', T.dec);
      fill('[data-stat="rating"]', '★ ' + r + '/5', T.avg(r, plural(s.ratings, T.rating[0], T.rating[1])));
      line.unshift('★ ' + r + '/5' + T.on + plural(s.ratings, T.rating[0], T.rating[1]));
    }
    if (s.votes >= MIN_REVIEWS) {
      shown++;
      fill('[data-stat="likes"]', Math.round((s.likes / s.votes) * 100) + (EN ? '%' : ' %'), T.likes(nb(s.likes), plural(s.votes, T.rating[0], T.rating[1])));
    }
    if (s.installs >= MIN_COUNT) fill('[data-stat-installs]', plural(s.installs, T.installs[0], T.installs[1]));
    if (s.members >= MIN_COUNT) fill('[data-stat-join]', nb(s.members));
    if (!shown) return;
    document.getElementById('chiffres').hidden = false;
    countUp('[data-stat="members"]', s.members);
    countUp('[data-stat="installs"]', s.installs);
    countUp('[data-stat="exchanges"]', s.exchanges);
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

  // Installation : seulement les étapes du téléphone du visiteur, les autres en un appui
  var ua = navigator.userAgent || '';
  var device = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/i.test(ua) ? 'android' : 'desktop';
  var box = document.querySelector('.install');
  if (box) {
    var cards = box.querySelectorAll('.install-card');
    var tabs = document.createElement('div');
    tabs.className = 'tabs';
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', EN ? 'Your device' : 'Votre appareil');
    var show = function (d) {
      cards.forEach(function (c) {
        c.classList.toggle('mine', c.getAttribute('data-device') === d);
      });
      tabs.querySelectorAll('button').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-for') === d));
      });
    };
    cards.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-for', c.getAttribute('data-device'));
      b.textContent = c.querySelector('h3').textContent;
      b.onclick = function () {
        show(c.getAttribute('data-device'));
      };
      tabs.appendChild(b);
    });
    box.parentNode.insertBefore(tabs, box);
    box.classList.add('one');
    box.parentNode.classList.add('inst');
    show(device);
  }

  // ----- Animations quand on descend (aucune si le visiteur a demandé à les réduire) -----
  var root = document.documentElement;
  if (!root.classList.contains('anim')) return;

  // blocs qui montent en douceur, une seule fois
  var seen = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        seen.unobserve(e.target);
      });
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
  );
  document.querySelectorAll('[data-reveal], .card').forEach(function (el) {
    seen.observe(el);
  });

  // les scènes animées s'arrêtent quand on ne les voit plus
  var loops = new IntersectionObserver(function (e) {
    e.forEach(function (x) { x.target.classList.toggle('off', !x.isIntersecting); });
  });
  document.querySelectorAll('.hero, .planet').forEach(function (el) { loops.observe(el); });

  // petite voiture de l'en-tête, et téléphone qui change d'écran
  var story = document.querySelector('.story');
  var steps = story.querySelectorAll('.steps li');
  var screens = story.querySelectorAll('.screens img');
  var current = 0;
  var waiting = false;
  screens.forEach(function (i) {
    i.loading = 'eager'; // le prochain écran est prêt avant qu'on y arrive
  });
  function onScroll() {
    waiting = false;
    var max = root.scrollHeight - innerHeight;
    root.style.setProperty('--p', max > 0 ? Math.min(1, Math.max(0, scrollY / max)).toFixed(4) : 0);
    var r = story.getBoundingClientRect();
    var p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
    story.style.setProperty('--sp', p.toFixed(3));
    var n = Math.min(steps.length - 1, Math.floor(p * steps.length));
    if (n === current) return;
    current = n;
    steps.forEach(function (li, k) {
      li.classList.toggle('on', k === n);
    });
    screens.forEach(function (img, k) {
      img.classList.toggle('on', k === n);
    });
  }
  function ask() {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(onScroll);
  }
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  onScroll();
})();
