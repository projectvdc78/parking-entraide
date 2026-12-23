#!/bin/sh
# Installe, une seule fois, la voix française (Kokoro) et l'oreille qui la vérifie (Whisper) dans ~/.cache/parkavoo-voix.
# Rien n'est ajouté au projet. Environ 1,5 Go.
set -e
D="${PARKAVOO_VOIX:-$HOME/.cache/parkavoo-voix}"; B=https://github.com/k2-fsa/sherpa-onnx/releases/download
mkdir -p "$D"
# la version 1.12.40 est voulue : les suivantes ne savent plus lire le français avec cette voix
[ -e "$D/py/sherpa_onnx" ] || python3 -m pip install -q --target "$D/py" sherpa-onnx==1.12.40 soundfile numpy &
[ -e "$D/kokoro-multi-lang-v1_0/model.onnx" ] || curl -sSfL --retry 3 "$B/tts-models/kokoro-multi-lang-v1_0.tar.bz2" | tar xj -C "$D" &
[ -e "$D/sherpa-onnx-whisper-small/small-encoder.int8.onnx" ] || curl -sSfL --retry 3 "$B/asr-models/sherpa-onnx-whisper-small.tar.bz2" | tar xj -C "$D" --exclude='*/small-encoder.onnx' --exclude='*/small-decoder.onnx' &
wait
ls "$D/py/sherpa_onnx" "$D/kokoro-multi-lang-v1_0/model.onnx" "$D/sherpa-onnx-whisper-small/small-encoder.int8.onnx" > /dev/null && echo "voix prête : $D"
