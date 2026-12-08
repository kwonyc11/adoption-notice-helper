// 팀이 쓴 사진 모델을 브라우저에서 돌린다.
// CLIP ViT-B-16(laion2b_s34b_b88k) + 윤서 clip_prompts v2 문장: 배경·자세·사람 판정
// YOLO11-seg: 개(COCO 16번) 영역 마스크
(function () {
  const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/";
  const CACHE = "pg-models-v1";
  let ortP = null, clipP = null, yoloP = null, textP = null;

  const loadOrt = () => ortP || (ortP = new Promise((ok, no) => {
    const s = document.createElement("script"); s.src = ORT + "ort.min.js";
    s.onload = () => { ort.env.wasm.wasmPaths = ORT; ort.env.wasm.numThreads = 1; ok(ort); };
    s.onerror = no; document.head.appendChild(s);
  }));

  // 모델 파일은 한 번 받으면 브라우저에 보관
  async function getBytes(url, onp) {
    let c = null; try { c = await caches.open(CACHE); const hit = await c.match(url); if (hit) return new Uint8Array(await hit.arrayBuffer()); } catch (e) {}
    const r = await fetch(url); if (!r.ok) throw new Error(url + " " + r.status);
    const total = +r.headers.get("content-length") || 0, rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (onp && total) onp(got / total); }
    const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
    try { if (c) await c.put(url, new Response(buf)); } catch (e) {}
    return buf;
  }
  const session = async (url, onp) => { const o = await loadOrt(); return o.InferenceSession.create(await getBytes(url, onp), { executionProviders: ["wasm"] }); };

  // ---------- CLIP ----------
  const MEAN = [0.48145466, 0.4578275, 0.40821073], STD = [0.26862954, 0.26130258, 0.27577711];
  function clipInput(img) {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = 224 / Math.min(w, h);
    const c = document.createElement("canvas"); c.width = 224; c.height = 224;
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high";
    const rw = Math.round(w * k), rh = Math.round(h * k);
    x.drawImage(img, -Math.floor((rw - 224) / 2), -Math.floor((rh - 224) / 2), rw, rh);
    const d = x.getImageData(0, 0, 224, 224).data, f = new Float32Array(3 * 224 * 224), n = 224 * 224;
    for (let i = 0; i < n; i++) for (let ch = 0; ch < 3; ch++) f[ch * n + i] = (d[i * 4 + ch] / 255 - MEAN[ch]) / STD[ch];
    return f;
  }
  async function classify(img, onp) {
    const [s, T] = await Promise.all([clipP || (clipP = session("models/clip_img.onnx", onp)), textP || (textP = fetch("models/clip_text.json").then(r => r.json()))]);
    const o = await loadOrt();
    const out = await s.run({ pixel: new o.Tensor("float32", clipInput(img), [1, 3, 224, 224]) });
    const e = out.emb.data, res = {};
    for (const [cat, vals] of Object.entries(T.emb)) {
      const ks = Object.keys(vals), lg = ks.map(k => T.temperature * vals[k].reduce((a, v, i) => a + v * e[i], 0));
      const m = Math.max(...lg), ex = lg.map(v => Math.exp(v - m)), z = ex.reduce((a, b) => a + b, 0);
      const p = Object.fromEntries(ks.map((k, i) => [k, ex[i] / z]));
      res[cat] = { label: ks[lg.indexOf(m)], p };
    }
    return res;
  }

  // ---------- YOLO11-seg ----------
  const S = 640, DOG = 16;
  async function dogMask(img, onp) {
    const s = await (yoloP || (yoloP = session("models/yolo11s-seg.onnx", onp)));
    const o = await loadOrt();
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, r = Math.min(S / w, S / h);
    const nw = Math.round(w * r), nh = Math.round(h * r), px = (S - nw) / 2, py = (S - nh) / 2;
    const c = document.createElement("canvas"); c.width = S; c.height = S;
    const x = c.getContext("2d"); x.fillStyle = "rgb(114,114,114)"; x.fillRect(0, 0, S, S); x.drawImage(img, px, py, nw, nh);
    const d = x.getImageData(0, 0, S, S).data, n = S * S, f = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) { f[i] = d[i * 4] / 255; f[n + i] = d[i * 4 + 1] / 255; f[2 * n + i] = d[i * 4 + 2] / 255; }
    const out = await s.run({ [s.inputNames[0]]: new o.Tensor("float32", f, [1, 3, S, S]) });
    const det = out[s.outputNames[0]], pro = out[s.outputNames[1]];
    const A = det.dims[2], C = det.dims[1], NM = pro.dims[1], MH = pro.dims[2], MW = pro.dims[3], D = det.data, P = pro.data;
    let best = -1, bs = 0.25;
    for (let a = 0; a < A; a++) { const sc = D[(4 + DOG) * A + a]; if (sc > bs) { bs = sc; best = a; } }
    if (best < 0) return null;
    const cx = D[best], cy = D[A + best], bw = D[2 * A + best], bh = D[3 * A + best];
    const co = []; for (let k = 0; k < NM; k++) co.push(D[(C - NM + k) * A + best]);
    // 마스크 = sigmoid(계수 · 원형), 상자 밖은 0
    const sx = MW / S, sy = MH / S, X0 = (cx - bw / 2) * sx, X1 = (cx + bw / 2) * sx, Y0 = (cy - bh / 2) * sy, Y1 = (cy + bh / 2) * sy;
    const m = document.createElement("canvas"); m.width = MW; m.height = MH;
    const mx = m.getContext("2d"), md = mx.createImageData(MW, MH);
    for (let yy = 0; yy < MH; yy++) for (let xx = 0; xx < MW; xx++) {
      const j = yy * MW + xx; let v = 0;
      if (xx + .5 >= X0 && xx + .5 <= X1 && yy + .5 >= Y0 && yy + .5 <= Y1) { let z = 0; for (let k = 0; k < NM; k++) z += co[k] * P[k * MH * MW + j]; v = 1 / (1 + Math.exp(-z)); }
      const al = Math.max(0, Math.min(1, (v - .35) / .3));
      md.data[j * 4 + 3] = Math.round(al * 255);
    }
    mx.putImageData(md, 0, 0);
    // 원래 사진 크기의 개만 남긴 그림
    const res = document.createElement("canvas"); res.width = w; res.height = h;
    const rx = res.getContext("2d"); rx.imageSmoothingQuality = "high";
    rx.drawImage(m, px * sx, py * sy, nw * sx, nh * sy, 0, 0, w, h);
    rx.globalCompositeOperation = "source-in"; rx.drawImage(img, 0, 0, w, h);
    return res;
  }

  window.Vision = { classify, dogMask };
})();
