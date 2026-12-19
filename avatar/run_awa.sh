#!/bin/bash
# Pipeline gratuit Awa (Colab T4) : installe SadTalker, corrige la compatibilité, génère la vidéo.
set -x
cd /content
[ -f /content/voix.wav ] || { pip -q install edge-tts; python3 - <<'PY'
import asyncio, edge_tts
T=("Bonjour, moi c'est Awa, de HSA ! En soixante secondes, je vous donne trois astuces pour écrire un bon résumé d'article. "
"Un : commencez par le problème, en une phrase. Deux : dites ce que vous avez fait et ce que vous avez trouvé, avec un chiffre clé. "
"Trois : terminez par l'impact concret de votre recherche. Simple, non ? Rejoignez HSA pour valoriser vos résultats !")
asyncio.run(edge_tts.Communicate(T,"fr-FR-VivienneMultilingualNeural",rate="+5%").save("/content/voix.mp3"))
PY
ffmpeg -v error -y -i /content/voix.mp3 -ar 16000 -ac 1 /content/voix.wav; }
[ -f /content/awa.jpg ] || wget -q -O /content/awa.jpg https://raw.githubusercontent.com/hubscientifiqueafricain-cloud/hsa-diffusion/claude/project-thread-d6xx1t/avatar/awa-face.jpg
[ -d SadTalker ] || git clone -q https://github.com/OpenTalker/SadTalker.git
cd /content/SadTalker
pip -q install face_alignment==1.4.1 imageio imageio-ffmpeg librosa resampy pydub kornia yacs joblib scikit-image av safetensors lmdb addict future yapf
python3 -c "import gfpgan" 2>/dev/null || { mkdir -p /tmp/bsr && cd /tmp/bsr && wget -q -O b.tgz https://files.pythonhosted.org/packages/source/b/basicsr/basicsr-1.4.2.tar.gz && tar xzf b.tgz && sed -i "s/exec(compile(f.read(), version_file, 'exec'))/ns = {}; exec(compile(f.read(), version_file, 'exec'), ns)/; s/return locals()\['__version__'\]/return ns['__version__']/" basicsr-1.4.2/setup.py && pip -q install --no-build-isolation ./basicsr-1.4.2 && pip -q install facexlib gfpgan; }
cd /content/SadTalker
python3 - <<'PY'
import glob, re, site, os
for sp in site.getsitepackages():
    f = os.path.join(sp, "basicsr/data/degradations.py")
    if os.path.exists(f):
        s = open(f).read().replace("torchvision.transforms.functional_tensor", "torchvision.transforms.functional"); open(f, "w").write(s); print("basicsr corrigé")
for f in glob.glob("/content/SadTalker/src/**/*.py", recursive=True):
    s = open(f).read(); o = s
    s = re.sub(r"np\.float\b", "np.float64", s)
    s = s.replace("t = np.stack([sTx, sTy], axis=0)", "t = np.array([float(np.squeeze(sTx)), float(np.squeeze(sTy))]); s = np.float64(np.squeeze(s))")
    s = s.replace("np.array([float(item) for item in np.hsplit(trans_params, 5)]).astype(np.float32)", "np.array([float(np.squeeze(item)) for item in trans_params]).astype(np.float32)")
    s = s.replace("np.VisibleDeprecationWarning", "np.exceptions.VisibleDeprecationWarning")
    s = s.replace("trans_params = np.array([w0, h0, s, t[0], t[1]])", "trans_params = np.array([w0, h0, s, float(t[0]), float(t[1])])")
    s = s.replace("librosa.filters.mel(hp.sample_rate, hp.n_fft,", "librosa.filters.mel(sr=hp.sample_rate, n_fft=hp.n_fft,")
    if s != o: open(f, "w").write(s); print("corrigé :", f)
PY
[ -f checkpoints/SadTalker_V0.0.2_512.safetensors ] || bash scripts/download_models.sh > /dev/null 2>&1
python inference.py --driven_audio /content/voix.wav --source_image /content/awa.jpg --result_dir /content/resultat --still --preprocess full --enhancer gfpgan --size 512 2>&1 | tail -30
ls -la /content/resultat/*.mp4
