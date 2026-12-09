// 올린 사진의 배경을 새로 그림: Hugging Face 공개 FLUX.1 Kontext 데모를 브라우저에서 바로 부름(가입·서버 없음)
const $ = id => document.getElementById(id);
const API = "https://black-forest-labs-flux-1-kontext-dev.hf.space/gradio_api";
// 누를 때마다 다른 집 배경 하나를 골라 그림
const SCENES = [
  "a plain living room floor with a beige rug",
  "a soft cream blanket on a bed",
  "a light wooden floor next to a white wall",
  "a sofa cushion in an ordinary home",
  "a room floor with daylight from a window",
  "a kitchen floor with simple tiles",
];
const prompt = s => `Change only the background to ${s}. Remove any cage or bars. Keep the dog exactly the same, with the same pose, size and position. Keep the original framing and camera angle. It should look like an ordinary casual smartphone photo taken at home, not a staged or professional photo.`;
const toBlob = img => new Promise(res => {   // 보내기 전에 긴 변 768px로 줄임
  const k = Math.min(1, 768 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  c.toBlob(res, "image/jpeg", 0.92);
});
const generate = async img => {
  const fd = new FormData(); fd.append("files", await toBlob(img), "dog.jpg");
  const [path] = await (await fetch(API + "/upload", { method: "POST", body: fd })).json();
  const scene = SCENES[Math.floor(Math.random() * SCENES.length)];
  const { event_id } = await (await fetch(API + "/call/infer", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: [{ path, meta: { _type: "gradio.FileData" } }, prompt(scene), 0, true, 2.5, 20] }) })).json();
  const text = await (await fetch(`${API}/call/infer/${event_id}`)).text();   // 끝날 때까지 기다린 뒤 한 번에 읽음
  const m = text.match(/event: complete\ndata: (.*)/);
  if (!m) throw new Error(text.slice(-300));
  // 밝기·모델 점검을 하려고 같은 출처(blob) 주소로 바꿔 둠
  return URL.createObjectURL(await (await fetch(JSON.parse(m[1])[0].url)).blob());
};
// 원래 사진과 바꾼 사진을 같은 방식으로 점검해 비교
const BG = { cage: "철창", indoor: "실내", decorated: "실내", outdoor: "야외" };
const POSE = { lying: "누움·엎드림", sitting: "앉음·섬", standing: "앉음·섬" };
const LIT = q => q === null ? "?" : q < 35 ? "어두운 편" : q < 65 ? "보통" : "밝은 편";
const check = async img => {
  const r = await Vision.classify(img);
  return { 배경: BG[r.background.label], 자세: r.human.label === "held" ? "안김" : POSE[r.posture.label],
    사람: r.human.label === "none" ? "혼자" : "함께", 밝기: LIT(measure(img)) };
};
const loaded = img => img.complete && img.naturalWidth ? Promise.resolve() : new Promise((ok, no) => { img.onload = ok; img.onerror = no; });
$("genbtn").addEventListener("click", async () => {
  const pv = $("pv"), btn = $("genbtn");
  btn.disabled = true; $("genout").hidden = true; $("gdiff").innerHTML = "";
  $("gst").textContent = "배경을 새로 그리는 중이에요. 30초쯤 걸려요…";
  try {
    const g = $("gimg"); g.src = await generate(pv); $("gsrc").src = pv.src;
    await loaded(g);
    $("genout").hidden = false; $("gst").textContent = "바뀐 사진을 점검하는 중이에요…";
    const a = await check(pv), b = await check(g);
    $("gdiff").innerHTML = Object.keys(a).map(k => a[k] === b[k]
      ? `<li><b>${k}</b>${a[k]}, 그대로예요</li>`
      : `<li class="ok"><b>${k}</b>${a[k]} → ${b[k]}</li>`).join("");
    $("gst").textContent = "";
    btn.textContent = "다른 배경으로 다시 그리기";
  } catch (e) {
    console.error(e);
    $("gst").textContent = /event: error/.test(String(e?.message)) ? "이 인터넷에서 오늘 무료로 쓸 수 있는 양을 다 썼어요. 내일 다시 하거나 다른 인터넷(휴대폰 데이터 등)으로 해 주세요." : "지금은 배경을 바꾸지 못했어요. 잠시 뒤에 다시 해 주세요.";
  } finally { btn.disabled = false; }
});
// 새 사진을 올리면 버튼 문구를 처음으로 돌림
$("pv").addEventListener("load", () => { $("genbtn").textContent = "이 사진 배경 바꾸기"; $("genout").hidden = true; $("gdiff").innerHTML = ""; });
