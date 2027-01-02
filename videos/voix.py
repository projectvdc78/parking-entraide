"""Voix et bruitages d'une vidéo, d'après textes.json (tout est fabriqué ici, sans service extérieur).

  python3 videos/voix.py <nom,nom…> <dossier>            écrit <dossier>/<nom>.wav
  python3 videos/voix.py --ecoute <fichier.mp4> …        réécoute et compare avec le texte prévu
  python3 videos/voix.py --essai "phrase" "autre phrase" note chaque formulation (1.00 = parfaitement comprise)

  python3 videos/voix.py --essai bibi "phrase"            la même chose avec la voix d'un personnage

Dans textes.json : "dire" = [début en s, phrase, voix (facultatif : un personnage, ou 1.1 = voix plus aiguë)],
"sons" = [bruitage, instant]. À installer d'abord avec videos/installer.sh.
Voix : Kokoro 82M, voix française (licence Apache 2.0). Celles des personnages sont des mélanges faits pour Parkavoo.
"""
import difflib, json, os, re, subprocess, sys, unicodedata

ICI = os.path.dirname(os.path.abspath(__file__))
OUTILS = os.environ.get('PARKAVOO_VOIX', os.path.expanduser('~/.cache/parkavoo-voix'))
sys.path.insert(0, OUTILS + '/py')
import numpy as np
import sherpa_onnx as so
import soundfile as sf

SR = 24000
TEXTES = json.load(open(ICI + '/textes.json', encoding='utf-8'))


# ---------- bruitages ----------
def _env(d, attaque=0.004, chute=12.0):
    t = np.arange(int(d * SR)) / SR
    return t, np.minimum(1, t / attaque) * np.exp(-chute * t)


def son(nom):
    if nom == 'tic':
        t, e = _env(0.12, chute=45); return 0.16 * e * np.sin(2 * np.pi * 1250 * t)
    if nom == 'pop':
        t, e = _env(0.16, chute=32); return 0.17 * e * np.sin(2 * np.pi * (320 * t + 1500 * t * t))
    if nom == 'ding':
        t, e = _env(0.9, chute=5.5); return 0.11 * e * (np.sin(2 * np.pi * 1046.5 * t) + 0.6 * np.sin(2 * np.pi * 1568 * t))
    if nom == 'notif':
        t, e = _env(0.5, chute=9); a = 0.13 * e * np.sin(2 * np.pi * 880 * t); b = 0.13 * e * np.sin(2 * np.pi * 1318.5 * t); x = np.zeros(int(0.66 * SR)); x[: len(a)] += a; k = int(0.14 * SR); x[k:k + len(b)] += b; return x
    if nom == 'non':
        t, e = _env(0.4, chute=7); return 0.12 * e * np.sin(2 * np.pi * (330 * t - 190 * t * t))
    if nom == 'klaxon':  # deux notes tenues, un peu râpeuses
        t, e = _env(0.55, attaque=0.012, chute=0.0); e = e * np.minimum(1, (0.55 - t) / 0.05); return 0.05 * e * sum(np.sign(np.sin(2 * np.pi * f * t)) * 0.4 + np.sin(2 * np.pi * f * t) for f in (415.0, 523.0))
    if nom == 'vent':  # commence 0,2 s avant l'instant donné, comme la bande bleue
        n = int(0.45 * SR); t = np.arange(n) / n; r = np.random.default_rng(7).normal(size=n); r = np.convolve(r, np.ones(9) / 9, 'same'); return 0.16 * r * np.sin(np.pi * t) ** 2
    raise SystemExit('bruitage inconnu : ' + nom)


# ---------- voix ----------
_tts = None
NARRATEUR = 30
# Nos personnages : (place du mélange, autre voix, part de la voix française, hauteur, vitesse). Ne plus les changer : on les reconnaît à l'oreille.
PERSONNAGES = {'prune': (0, 35, 0.55, 1.0, 1.02), 'pave': (1, 36, 0.55, 0.83, 0.94), 'bibi': (2, 42, 0.7, 1.2, 1.0)}


def nos_voix(source):
    """Le fichier des voix, avec celles de nos personnages à la place de trois voix inutilisées."""
    f = OUTILS + '/voix-parkavoo.bin'; v = np.fromfile(source, dtype='float32').reshape(-1, 510 * 256); n = v.copy()
    for place, autre, part, *_ in PERSONNAGES.values():
        n[place] = part * v[NARRATEUR] + (1 - part) * v[autre]
    n.tofile(f); return f


def dire(phrase, vitesse, hauteur=1.0):
    global _tts
    if _tts is None:
        m = OUTILS + '/kokoro-multi-lang-v1_0/'
        k = so.OfflineTtsKokoroModelConfig(model=m + 'model.onnx', voices=nos_voix(m + 'voices.bin'), tokens=m + 'tokens.txt', data_dir=m + 'espeak-ng-data', lang='fr')
        _tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(kokoro=k, num_threads=2)))
    sid = NARRATEUR
    if isinstance(hauteur, str):
        sid, _, _, hauteur, vif = PERSONNAGES[hauteur]; vitesse *= vif
    p = phrase.replace('Parkavoo', 'Parkavou').replace('parking', 'parkingue').replace('« ', '').replace(' »', '').replace('…', ',')
    g = _tts.generate(p, sid=sid, speed=vitesse / hauteur)
    x = np.array(g.samples); assert g.sample_rate == SR
    if hauteur != 1.0:  # voix plus aiguë : on relit plus vite ce qui a été dit plus lentement
        x = np.interp(np.arange(0, len(x) - 1, hauteur), np.arange(len(x)), x)
    nz = np.where(np.abs(x) > 0.01)[0]
    return x[max(0, nz[0] - 480): nz[-1] + 1400]


def fabrique(nom, dossier, duree):
    v = TEXTES[nom]; mix = np.zeros(int(duree * SR)); L = v['dire']; ok = True
    for i, (t, phrase, *h) in enumerate(L):
        place = (L[i + 1][0] if i + 1 < len(L) else duree - 0.3) - t - 0.12; h = h[0] if h else 1.0; vit = 0.94
        x = dire(phrase, vit, h)
        if len(x) / SR > place:
            vit = min(1.22, vit * len(x) / SR / place * 1.03); x = dire(phrase, vit, h)
        d = len(x) / SR; bon = d <= place + 0.05; ok &= bon
        k = int(t * SR); n = min(len(x), len(mix) - k); mix[k:k + n] += x[:n]
        print(f'{nom} {i} | début {t:.2f} | dure {d:.2f} / {place:.2f} | x{vit:.2f} | {"ok" if bon else "DÉBORDE : raccourcir la phrase"} | {phrase}', flush=True)
    for s, t in v.get('sons', []):
        x = son(s); k = max(0, int((t - (0.2 if s == 'vent' else 0)) * SR)); n = min(len(x), len(mix) - k); mix[k:k + n] += x[:n]
    sf.write(f'{dossier}/{nom}.wav', mix, SR)
    return ok


# ---------- réécoute ----------
MOTS = {'1': 'un', '20': 'vingt', '2': 'deux', '3': 'trois', '5': 'cinq', '8': 'huit', '10': 'dix', '15': 'quinze', '35': 'trente cinq', '75': 'soixante quinze', '90': 'quatre vingt dix', '100': 'cent', '135': 'cent trente cinq', '750': 'sept cent cinquante', '02': 'deux'}


def norme(t):
    t = t.lower().replace('10 000', 'dix mille').replace('.com', ' point com').replace('parkavoo', 'parkavou').replace('€', ' euros ')
    t = re.sub(r'(\d+)\s*h\s*(\d+)', r'\1 heures \2', t)
    t = re.sub(r'(\d+)\s*h\b', r'\1 heures', t)
    t = re.sub(r'\d+', lambda x: ' ' + MOTS.get(x[0], x[0]) + ' ', t)
    t = ''.join(c for c in unicodedata.normalize('NFD', t) if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z]+', ' ', t.replace('œ', 'oe')).split()


def oreille():
    m = OUTILS + '/sherpa-onnx-whisper-small/small-'
    r = so.OfflineRecognizer.from_whisper(encoder=m + 'encoder.int8.onnx', decoder=m + 'decoder.int8.onnx', tokens=m + 'tokens.txt', language='fr', task='transcribe', num_threads=2)

    def comprend(x, sr, phrase):  # une seconde et demie de silence à la fin, sinon les derniers mots se perdent
        st = r.create_stream(); st.accept_waveform(sr, np.concatenate([x, np.zeros(int(1.5 * sr))]).astype('float32')); r.decode_stream(st)
        t = st.result.text.strip(); return difflib.SequenceMatcher(None, ''.join(norme(phrase)), ''.join(norme(t))).ratio(), t
    return comprend


def essai(phrases):
    comprend = oreille(); qui = phrases.pop(0) if phrases[0] in PERSONNAGES else 1.0
    for p in phrases:
        x = dire(p, 0.94, qui); s, t = comprend(x, SR, p); print(f'{s:.2f} | {len(x) / SR:.2f} s | {p} | {t}', flush=True)


def ecoute(fichiers):
    comprend = oreille()
    for f in fichiers:
        nom = re.sub(r'^\d+-|\.\w+$', '', os.path.basename(f))
        brut = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        x = np.frombuffer(brut, dtype='float32'); L = TEXTES[nom]['dire']
        for i, (t, phrase, *_) in enumerate(L):
            fin = L[i + 1][0] - 0.05 if i + 1 < len(L) else len(x) / 16000
            s, t2 = comprend(x[int(max(0, t - 0.05) * 16000): int(fin * 16000)], 16000, phrase)
            print(f'{nom} {i} | {s:.2f} {"" if s >= 0.9 else "À REVOIR "}| {phrase} | {t2}', flush=True)


if __name__ == '__main__':
    if sys.argv[1] == '--ecoute':
        ecoute(sys.argv[2:])
    elif sys.argv[1] == '--essai':
        essai(sys.argv[2:])
    else:
        noms, dossier = sys.argv[1].split(','), sys.argv[2]
        src = ''.join(open(f'{ICI}/{f}.js', encoding='utf-8').read() for f in ('scenes', 'pubs', 'lots'))
        def duree(n):
            m = re.search(r'\b' + n + r': \{ dur: ([\d.]+)', src)
            return float(m[1]) if m else 23.5 if re.search(r'\b' + n + r': question\(', src) else 22.0  # questions de code : 23,5 s (22 s avant le slogan)
        sys.exit(0 if all([fabrique(n, dossier, duree(n)) for n in noms]) else 1)
