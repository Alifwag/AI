// Dashboard status AI: pembentuk data (dipakai API) + halaman HTML mandiri (tanpa sumber eksternal, CSP ketat).
import { createRequire } from "node:module";

let VERSION = "0.0.0";
try { VERSION = createRequire(import.meta.url)("../package.json").version || VERSION; } catch {}

export function buildDashboardData({ c, mm, monitor, queue, st, inference, mem, started, external = {} }) {
  const snap = mm.snapshot(), q = queue.snapshot();
  return {
    time: Date.now(), version: VERSION, uptimeSec: Math.round((Date.now() - started) / 1000),
    whatsapp: external.whatsapp || { state: "unknown" },
    ollama: { up: snap.ollamaUp, endpoint: "127.0.0.1:11434", loaded: snap.loaded },
    active: snap.active, models: snap.models, lastUse: snap.lastUse,
    queue: { waiting: q.waiting, running: q.running, max: q.max, items: q.waitingKeys.map((w) => ({ priority: w.priority, model: w.affinity, waitedMs: w.waitedMs })) },
    inference: { state: inference.active ? "running" : "idle", model: inference.active ? inference.model : null, role: inference.active ? inference.role : null, runningMs: inference.active ? Date.now() - inference.since : 0 },
    system: monitor ? monitor.snapshot() : null,
    perf: snap.perf,
    counters: { requests: st.requests, ok: st.ok, failed: st.failed, fallthrough: st.fallthrough, busy: st.busy, deduped: st.deduped, cancelled: st.cancelled, truncated: st.truncated, switches: snap.stats.switches, switchesAvoided: queue.stats.reordered, downgrades: snap.stats.downgrades, idleUnloads: snap.stats.idleUnloads },
    byModel: st.byModel, switches: snap.switches, recent: snap.recent, memory: mem.stats(),
  };
}

export function dashboardHtml(nonce) {
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Nova AI · Dashboard</title>
<style nonce="${nonce}">
:root{--bg:#0b1220;--panel:#111a2e;--line:#1e2b47;--txt:#e6edf7;--mut:#8da0bf;--cy:#22d3ee;--bl:#3b82f6;--vi:#8b5cf6;--ok:#34d399;--warn:#fbbf24;--bad:#f87171}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(1200px 600px at 80% -10%,#142a52 0,transparent 60%),var(--bg);color:var(--txt);font:15px/1.45 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
header{display:flex;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid var(--line);position:sticky;top:0;background:#0b1220ee;backdrop-filter:blur(6px);z-index:5}
header h1{font-size:17px;margin:0;font-weight:650}header small{color:var(--mut)}.sp{flex:1}
.pill{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:99px;border:1px solid var(--line);font-size:12px;color:var(--mut);white-space:nowrap}
.dot{width:8px;height:8px;border-radius:50%;background:var(--mut)}.ok .dot{background:var(--ok)}.warn .dot{background:var(--warn)}.bad .dot{background:var(--bad)}
main{max-width:1180px;margin:0 auto;padding:14px;display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px;min-width:0}.card h2{margin:0 0 8px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);font-weight:600}
.big{font-size:24px;font-weight:650}.sub{color:var(--mut);font-size:13px}.row{display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px dashed #1b2742}.row:last-child{border:0}
.span2{grid-column:span 2}@media(max-width:620px){.span2{grid-column:auto}}
.bar{height:8px;background:#0d1730;border-radius:6px;overflow:hidden;margin:8px 0}.bar i{display:block;height:100%;background:linear-gradient(90deg,var(--cy),var(--bl))}
svg.sp{width:100%;height:42px}.tag{font-size:11px;padding:1px 7px;border-radius:6px;background:#16264a;color:var(--cy)}.tag.v{color:#c4b5fd;background:#241b48}.tag.g{color:var(--ok);background:#0f2b25}
table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:6px 4px;text-align:left;border-bottom:1px solid #1b2742;vertical-align:top}th{color:var(--mut);font-weight:500}.scroll{overflow:auto}
#gate{position:fixed;inset:0;background:#0b1220f2;display:none;align-items:center;justify-content:center;z-index:10;padding:20px}#gate form{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:20px;max-width:380px;width:100%}
input{width:100%;padding:11px;border-radius:10px;border:1px solid var(--line);background:#0d1730;color:var(--txt);margin:10px 0;font:inherit}button{padding:10px 16px;border-radius:10px;border:0;background:linear-gradient(90deg,var(--cy),var(--bl));color:#04101f;font-weight:650;font:inherit;cursor:pointer}
.note{color:var(--mut);font-size:12px;margin-top:6px}
</style></head><body>
<header><svg width="26" height="26" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient></defs><circle cx="32" cy="32" r="28" fill="none" stroke="url(#g)" stroke-width="4"/><path d="M20 44V20l24 24V20" fill="none" stroke="url(#g)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>
<div><h1>Nova AI</h1><small id="ver">dashboard</small></div><div class="sp"></div><span class="pill" id="p-wa"><i class="dot"></i><span>WhatsApp</span></span><span class="pill" id="p-ol"><i class="dot"></i><span>Ollama</span></span></header>
<main id="m"></main>
<div id="gate"><form id="f"><b>Masukkan token API</b><div class="note">Token ada di <code>data/ai-api-token</code>. Disimpan hanya di sesi browser ini.</div><input id="tk" type="password" autocomplete="off" placeholder="token" required><button>Buka dashboard</button></form></div>
<script nonce="${nonce}">
"use strict";
const $=(s)=>document.querySelector(s);let token=sessionStorage.getItem("nova_token")||"";
function el(t,c,x){const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function card(title,cls){const d=el("div","card"+(cls?" "+cls:""));d.append(el("h2",0,title));return d}
function row(k,v){const r=el("div","row");r.append(el("span","sub",k),el("span",0,v));return r}
const fmtMs=(n)=>n>=1000?(n/1000).toFixed(1)+" dtk":Math.round(n)+" ms";const ago=(t)=>{const s=Math.max(0,Math.round((Date.now()-t)/1000));return s<60?s+" dtk lalu":s<3600?Math.round(s/60)+" mnt lalu":Math.round(s/3600)+" jam lalu"};
function spark(a,max){const s=document.createElementNS("http://www.w3.org/2000/svg","svg");s.setAttribute("class","sp");s.setAttribute("viewBox","0 0 120 40");s.setAttribute("preserveAspectRatio","none");if(a.length>1){const p=document.createElementNS(s.namespaceURI,"polyline");p.setAttribute("fill","none");p.setAttribute("stroke","#22d3ee");p.setAttribute("stroke-width","2");p.setAttribute("points",a.map((v,i)=>(i*120/(a.length-1)).toFixed(1)+","+(38-Math.min(v,max)/max*36).toFixed(1)).join(" "));s.append(p)}return s}
function bar(p){const b=el("div","bar"),i=el("i");i.style.width=Math.min(100,Math.max(0,p))+"%";b.append(i);return b}
function pill(id,cls,txt){const e=$(id);e.className="pill "+cls;e.lastChild.textContent=txt}
function render(d){
  $("#ver").textContent="v"+d.version+" · aktif "+Math.round(d.uptimeSec/60)+" mnt";
  const wa=d.whatsapp.state;pill("#p-wa",wa==="open"?"ok":wa==="unknown"?"":"warn","WhatsApp: "+(wa==="open"?"terhubung":wa));
  pill("#p-ol",d.ollama.up?"ok":"bad","Ollama: "+(d.ollama.up?"aktif":"mati"));
  const m=$("#m");m.replaceChildren();
  let c=card("Model aktif");c.append(el("div","big",d.active||"— (tidak ada di RAM)"),el("div","sub",d.inference.state==="running"?"Inferensi berjalan "+fmtMs(d.inference.runningMs)+" ("+d.inference.role+")":"Tidak ada inferensi — satu model pada satu waktu"));
  c.append(row("Terakhir dipakai",d.lastUse?d.lastUse.model+" · "+ago(d.lastUse.at):"-"),row("Alasan",d.lastUse?(d.lastUse.intent||"")+": "+(d.lastUse.reason||""):"-"));m.append(c);
  c=card("Antrean AI");c.append(el("div","big",d.queue.waiting+" menunggu"),el("div","sub",(d.queue.running?"1 berjalan":"idle")+" · batas "+d.queue.max));d.queue.items.slice(0,4).forEach((i)=>c.append(row("prioritas "+i.priority,(i.model||"-")+" · "+fmtMs(i.waitedMs))));m.append(c);
  const s=d.system;c=card("RAM");if(s){c.append(el("div","big",s.ramUsedPct+"%"),el("div","sub",s.ramAvailMB+" MB tersedia dari "+s.ramTotalMB+" MB · bot "+s.rssMB+" MB"),bar(s.ramUsedPct),spark(s.series.ram,100));}else c.append(el("div","sub","monitor nonaktif"));m.append(c);
  c=card("CPU");if(s){c.append(el("div","big",s.cpuPct+"%"),el("div","sub","load "+s.load1+" · "+s.cores+" core"),bar(s.cpuPct),spark(s.series.cpu,100));}m.append(c);
  c=card("Waktu respons");c.append(el("div","big",fmtMs(d.perf.avgMs)),el("div","sub","rata-rata dari "+d.perf.n+" permintaan"),row("p95",fmtMs(d.perf.p95Ms)),row("terakhir",fmtMs(d.perf.lastMs)));m.append(c);
  const k=d.counters;c=card("Statistik permintaan");[["Total",k.requests],["Berhasil",k.ok],["Gagal",k.failed],["Dialihkan ke cadangan",k.fallthrough],["Antrean penuh",k.busy],["Duplikat dicegah",k.deduped],["Dibatalkan",k.cancelled],["Pergantian model",k.switches],["Pergantian dihemat",k.switchesAvoided]].forEach(([a,b])=>c.append(row(a,String(b))));m.append(c);
  c=card("Model","span2");d.models.forEach((x)=>{const r=el("div","row"),l=el("span");l.append(el("b",0,x.name+" "),el("span","tag"+(x.role==="coder"?" v":""),x.role));if(x.active)l.append(" ",el("span","tag g","aktif"));r.append(l,el("span","sub",(x.installed?(x.sizeMB?Math.round(x.sizeMB/1024*10)/10+" GB":"terpasang"):"belum terpasang")+(x.cooling?" · jeda":"")));c.append(r)});m.append(c);
  c=card("Riwayat perpindahan model","span2");const sc=el("div","scroll"),t=el("table");const th=el("tr");["Waktu","Dari","Ke","Alasan","Bongkar"].forEach((h)=>th.append(el("th",0,h)));t.append(th);d.switches.slice(0,8).forEach((x)=>{const tr=el("tr");[ago(x.t),x.from||"-",x.to,x.reason||"",fmtMs(x.unloadMs)].forEach((v)=>tr.append(el("td",0,v)));t.append(tr)});if(!d.switches.length){const tr=el("tr"),td=el("td",0,"belum ada pergantian");td.colSpan=5;tr.append(td);t.append(tr)}sc.append(t);c.append(sc);m.append(c);
  c=card("Permintaan terakhir","span2");const sc2=el("div","scroll"),t2=el("table"),h2=el("tr");["Waktu","Model","Jenis","Durasi","Status"].forEach((h)=>h2.append(el("th",0,h)));t2.append(h2);d.recent.slice(0,10).forEach((x)=>{const tr=el("tr");[ago(x.at),x.model,x.intent||x.role||"",x.ms!=null?fmtMs(x.ms):"-",x.ok?"ok":(x.code||"gagal")].forEach((v)=>tr.append(el("td",0,v)));t2.append(tr)});if(!d.recent.length){const tr=el("tr"),td=el("td",0,"belum ada permintaan");td.colSpan=5;tr.append(td);t2.append(tr)}sc2.append(t2);c.append(sc2);m.append(c);
}
async function tick(){
  if(!token){$("#gate").style.display="flex";return}
  try{const r=await fetch("/dashboard/data",{headers:{Authorization:"Bearer "+token},cache:"no-store"});
    if(r.status===401){sessionStorage.removeItem("nova_token");token="";$("#gate").style.display="flex";return}
    if(r.status===429){return}
    render(await r.json());$("#gate").style.display="none"}catch(e){pill("#p-ol","bad","API tidak terjangkau")}
}
$("#f").addEventListener("submit",(e)=>{e.preventDefault();token=$("#tk").value.trim();sessionStorage.setItem("nova_token",token);$("#tk").value="";tick()});
tick();setInterval(tick,3000);
</script></body></html>`;
}
