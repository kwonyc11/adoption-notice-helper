// 사진 다듬기: 배경을 지우고(브라우저 안에서) 깔끔한 실내 배경 위에 밝게 다시 놓는다. 개의 모습은 바꾸지 않는다.
const LIB = "https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm";
const $ = id => document.getElementById(id);
const BGS = [
  { k: "cream", n: "크림 벽", wall: ["#fbf6f0", "#efe5da"], floor: ["#e6d6c5", "#d2bca6"] },
  { k: "wood", n: "나무 바닥", wall: ["#f7f1ea", "#ece1d4"], floor: ["#c99d74", "#a87b55"] },
  { k: "taupe", n: "연한 갈색", wall: ["#e9ded5", "#d9c9bc"], floor: ["#cbb6a6", "#b49d8b"] },
];
let bg = BGS[0], lib = null, cut = null, busy = false;
const st = t => { $("mkst").textContent = t; };

$("bgpick").insertAdjacentHTML("beforeend", BGS.map((b, i) => `<button type="button" class="chip${i ? "" : " on"}" data-b="${i}">${b.n}</button>`).join(""));
$("bgpick").addEventListener("click", e => {
  const b = e.target.closest("[data-b]"); if (!b) return;
  bg = BGS[+b.dataset.b];
  $("bgpick").querySelectorAll(".chip").forEach(c => c.classList.toggle("on", c === b));
  if (cut) compose();
});

// 위 사진 칸이 바뀌면 원래 사진도 같이 바꾸고 결과는 비운다
const pv = $("pv");
const syncOrig = () => { $("orig").src = pv.src; cut = null; $("afters").hidden = true; $("ph").hidden = false; $("out").getContext("2d").clearRect(0, 0, 900, 900); };
pv.addEventListener("load", () => { if ($("orig").src !== pv.src) syncOrig(); });

$("mk").addEventListener("click", async () => {
  if (busy) return; busy = true; $("mk").disabled = true;
  try {
    if (!lib) { st("준비하는 중이에요…"); lib = await import(LIB); }
    st("배경을 지우는 중이에요…");
    const blob = await lib.removeBackground(pv.src, {
      progress: (key, cur, total) => { if (total) st(`처음 한 번 준비하는 중 ${Math.round(cur / total * 100)}%`); },
    });
    cut = await createImageBitmap(blob);
    compose();
    st("다 됐어요. 배경을 바꿔 보거나 저장해 주세요.");
  } catch (e) {
    console.error(e);
    st("다듬기에 실패했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.");
  } finally { busy = false; $("mk").disabled = false; }
});

function compose() {
  const W = 900, H = 900, c = $("out"), x = c.getContext("2d");
  // 개가 있는 영역과 밝기
  const t = document.createElement("canvas"); t.width = cut.width; t.height = cut.height;
  const tx = t.getContext("2d"); tx.drawImage(cut, 0, 0);
  const d = tx.getImageData(0, 0, t.width, t.height).data;
  let x0 = t.width, y0 = t.height, x1 = 0, y1 = 0, L = 0, n = 0;
  for (let y = 0; y < t.height; y++) for (let i = 0; i < t.width; i++) {
    const p = (y * t.width + i) * 4; if (d[p + 3] < 40) continue;
    if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y;
    L += .299 * d[p] + .587 * d[p + 1] + .114 * d[p + 2]; n++;
  }
  if (!n) { st("아이를 찾지 못했어요. 아이가 크게 나온 사진으로 다시 해 주세요."); return; }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const gain = Math.min(1.45, Math.max(1, 150 / (L / n)));
  // 배경: 벽과 바닥
  const fy = H * .64;
  let g = x.createLinearGradient(0, 0, 0, fy); g.addColorStop(0, bg.wall[0]); g.addColorStop(1, bg.wall[1]);
  x.fillStyle = g; x.fillRect(0, 0, W, fy);
  g = x.createLinearGradient(0, fy, 0, H); g.addColorStop(0, bg.floor[0]); g.addColorStop(1, bg.floor[1]);
  x.fillStyle = g; x.fillRect(0, fy, W, H - fy);
  x.fillStyle = "rgba(255,255,255,.35)"; x.fillRect(0, fy - 3, W, 3);
  // 크기와 위치
  const k = Math.min(H * .74 / bh, W * .84 / bw);
  const dw = bw * k, dh = bh * k, dx = (W - dw) / 2, dy = H * .92 - dh;
  // 바닥 그림자
  x.save(); x.filter = "blur(14px)"; x.fillStyle = "rgba(60,40,28,.28)";
  x.beginPath(); x.ellipse(W / 2, dy + dh - 4, dw * .42, 18, 0, 0, Math.PI * 2); x.fill(); x.restore();
  // 개 (밝기만 올림)
  x.save(); x.filter = `brightness(${gain.toFixed(2)}) saturate(1.05)`;
  x.imageSmoothingQuality = "high";
  x.drawImage(t, x0, y0, bw, bh, dx, dy, dw, dh); x.restore();
  $("ph").hidden = true; $("afters").hidden = false;
  $("dl").href = c.toDataURL("image/png");
}

$("recheck").addEventListener("click", () => {
  const url = $("out").toDataURL("image/png");
  pv.src = url; $("orig").src = url; $("pvnote").textContent = "다듬은 사진이에요.";
  $("bg2").checked = true; $("bg2").dispatchEvent(new Event("change", { bubbles: true }));
  cut = null; $("afters").hidden = true; $("ph").hidden = false;
  document.getElementById("photo").scrollIntoView({ behavior: "smooth" });
});
