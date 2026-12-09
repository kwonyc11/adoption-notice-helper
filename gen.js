// 올린 사진의 배경을 새로 그림: Hugging Face 공개 FLUX.1 Kontext 데모를 브라우저에서 바로 부름(가입·서버 없음)
const $ = id => document.getElementById(id);
const API = "https://black-forest-labs-flux-1-kontext-dev.hf.space/gradio_api";
const PROMPT = "Replace the background with a bright cozy living room with a light wooden floor and soft window light. Remove the cage. Keep the dog exactly the same.";
// 보내기 전에 긴 변 768px로 줄임
const toBlob = img => new Promise(res => {
  const k = Math.min(1, 768 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  c.toBlob(res, "image/jpeg", 0.92);
});
const generate = async img => {
  const fd = new FormData(); fd.append("files", await toBlob(img), "dog.jpg");
  const [path] = await (await fetch(API + "/upload", { method: "POST", body: fd })).json();
  const { event_id } = await (await fetch(API + "/call/infer", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: [{ path, meta: { _type: "gradio.FileData" } }, PROMPT, 0, false, 2.5, 20] }) })).json();
  const text = await (await fetch(`${API}/call/infer/${event_id}`)).text();   // 끝날 때까지 기다린 뒤 한 번에 읽음
  const m = text.match(/event: complete\ndata: (.*)/);
  if (!m) throw new Error(text.slice(-300));
  return JSON.parse(m[1])[0].url;
};
$("genbtn").addEventListener("click", async () => {
  const pv = $("pv"), btn = $("genbtn");
  btn.disabled = true; $("genout").hidden = true;
  $("gst").textContent = "배경을 새로 그리는 중이에요. 30초쯤 걸려요…";
  try {
    $("gimg").src = await generate(pv); $("gsrc").src = pv.src;
    $("genout").hidden = false; $("gst").textContent = "";
  } catch (e) {
    console.error(e);
    $("gst").textContent = /quota|exceeded/i.test(String(e?.message ?? e)) ? "오늘 무료로 쓸 수 있는 양을 다 썼어요. 내일 다시 해 주세요." : "지금은 배경을 바꾸지 못했어요. 잠시 뒤에 다시 해 주세요.";
  } finally { btn.disabled = false; }
});
