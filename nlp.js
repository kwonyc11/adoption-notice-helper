// 설명문 분석: sklearn TfidfVectorizer(char_wb, 2~3, sublinear_tf) + 로지스틱 회귀를 그대로 옮긴 것
(function(){
const M=(typeof window!=="undefined"?window:globalThis).NLP;
const idx=new Map(M.vocab.map((g,i)=>[g,i]));
function grams(word){const w=Array.from(" "+word+" ");const out=[];for(let n=2;n<=3;n++){let o=0;out.push(w.slice(0,n).join(""));while(o+n<w.length){o++;out.push(w.slice(o,o+n).join(""))}if(o===0)break}return out}
function words(t){return t.toLowerCase().split(/\s+/).filter(Boolean)}
function vec(t){const c=new Map();for(const w of words(t))for(const g of grams(w)){const i=idx.get(g);if(i!==undefined)c.set(i,(c.get(i)||0)+1)}let s=0;const v=new Map();for(const[i,k]of c){const x=(1+Math.log(k))*M.idf[i];v.set(i,x);s+=x*x}s=Math.sqrt(s)||1;for(const[i,x]of v)v.set(i,x/s);return v}
function prob(v,k){const m=M.models[k];let z=m.b;for(const[i,x]of v){const w=m.w[i];if(w)z+=w*x}return 1/(1+Math.exp(-z))}
function score(t){const v=vec(t);const r={};for(const k in M.models)r[k]=prob(v,k);return r}
// 어절별로 단점 모형에 기여한 정도 (같은 정규화 값 사용)
function wordPush(t,k){const v=vec(t);const m=M.models[k];return t.split(/(\s+)/).map(seg=>{if(!seg.trim())return{seg,z:0};let z=0;const seen=new Set();for(const g of grams(seg.toLowerCase())){const i=idx.get(g);if(i===undefined||seen.has(i))continue;seen.add(i);const w=m.w[i];if(w)z+=w*(v.get(i)||0)}return{seg,z}})}
const api={score,wordPush};
if(typeof window!=="undefined")window.Nlp=api;else module.exports=api;
})();
