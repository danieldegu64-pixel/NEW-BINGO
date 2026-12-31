// የሙከራ ቢንጎ server (ያለ ገንዘብ)። አሂድ: node server.js
const http = require("http");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const KEY = process.env.HOST_KEY || crypto.randomBytes(3).toString("hex"); // የአዘጋጅ ቁልፍ

const range = (s, n) => Array.from({ length: n }, (_, i) => s + i);
const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
// ካርድ 5x5፣ በረድፍ ቅደም ተከተል፣ መሃሉ 0 (ነፃ)
const makeCard = () => {
  const cols = range(0, 5).map(c => shuffle(range(c * 15 + 1, 15)).slice(0, 5));
  return range(0, 25).map(i => (i === 12 ? 0 : cols[i % 5][(i / 5) | 0]));
};
const cards = range(0, 150).map(makeCard);
const LINES = [[0, 4, 20, 24], [0, 6, 12, 18, 24], [4, 8, 12, 16, 20]];
for (let i = 0; i < 5; i++) LINES.push(range(i * 5, 5), range(0, 5).map(r => r * 5 + i));

let players = new Map(); // ካርቴላ -> token
let called = [], bag = [], timer = null, winner = null;

function start() {
  clearInterval(timer);
  called = []; winner = null;
  bag = shuffle(range(1, 75));
  const call = () => (bag.length ? called.push(bag.pop()) : clearInterval(timer));
  call();
  timer = setInterval(call, 5000);
}

const AUDIO = require("./audio.json"); // በአማርኛ የተዘጋጁ ድምፆች

const PAGE = `<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ቢንጎ</title>
<style>body{font-family:sans-serif;text-align:center;max-width:380px;margin:auto;padding:12px}
#g{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
button,input{font-size:1.1rem;min-height:48px}.on{background:#f5a623}#w{font-size:2rem;font-weight:bold}</style>
<h3>ቢንጎ (ያለ ገንዘብ)</h3>
<p><input id="no" type="number" min="1" max="150" placeholder="ካርቴላ 1-150"> <button id="join">ግባ</button></p>
<p><button id="snd">🔊 ድምፅ አብራ</button></p>
<div id="w">–</div><p id="m"></p><div id="g"></div>
<p><button id="claim">ቢንጎ!</button></p>
<p><button id="host">ጀምር (አዘጋጅ ብቻ)</button></p>
<p><button id="stop">አቁም (አዘጋጅ ብቻ)</button></p>
<script>
const $=i=>document.getElementById(i);
let me=null,marks=new Set(),called=[],sound=false;
const player=new Audio();
function say(n){if(!sound)return;player.src="/a/"+n;player.play().catch(()=>{$("m").textContent="ድምፁን ለማብራት ቁልፉን እንደገና ይንኩ።";sound=false;$("snd").textContent="🔊 ድምፅ አብራ"})}
$("snd").onclick=()=>{sound=true;$("snd").textContent="🔊 ድምፅ በርቷል";say(called[called.length-1]||1)};
const ONE=["","አንድ","ሁለት","ሦስት","አራት","አምስት","ስድስት","ሰባት","ስምንት","ዘጠኝ"],TEN=["","አስር","ሃያ","ሠላሳ","አርባ","ሃምሳ","ስልሳ","ሰባ"];
const amh=n=>n>10&&n<20?"አስራ "+ONE[n-10]:(TEN[n/10|0]+" "+ONE[n%10]).trim();
const api=async u=>(await fetch(u,{method:"POST"})).json();
function draw(){
  $("g").innerHTML="";
  me.card.forEach(n=>{
    const b=document.createElement("button");
    b.textContent=n||"ነፃ";
    if(!n||marks.has(n))b.className="on";
    b.onclick=()=>{if(called.includes(n)){marks.add(n);b.className="on"}};
    $("g").appendChild(b);
  });
}
$("join").onclick=async()=>{
  const r=await api("/join?card="+$("no").value+"&token="+(me?me.token:""));
  if(r.error){$("m").textContent=r.error;return}
  me=r;marks=new Set();draw();$("m").textContent="ካርቴላ "+$("no").value+" የእርስዎ ነው።";
};
$("claim").onclick=async()=>{
  if(!me)return;
  const r=await api("/claim?card="+me.no+"&token="+me.token);
  $("m").textContent=r.message;
};
$("host").onclick=async()=>{
  const k=prompt("የአዘጋጅ ቁልፍ");
  if(k)$("m").textContent=(await api("/start?key="+encodeURIComponent(k))).message;
};
$("stop").onclick=async()=>{
  const k=prompt("የአዘጋጅ ቁልፍ");
  if(k)$("m").textContent=(await api("/stop?key="+encodeURIComponent(k))).message;
};
setInterval(async()=>{
  const s=await (await fetch("/state")).json();
  if(s.called.length<called.length){marks=new Set();if(me)draw()}
  const old=called.length;
  called=s.called;
  if(called.length&&called.length!==old){const x=called[called.length-1];say(x)}
  const n=called[called.length-1];
  $("w").textContent=n?"BINGO"[(n-1)/15|0]+n+" "+amh(n):"–";
  if(s.winner)$("m").textContent="🎉 ካርቴላ "+s.winner+" አሸንፏል!";
},1000);
</script>`;

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const q = url.searchParams;
  const send = o => {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(o));
  };

  if (url.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(PAGE);
  }
  if (url.pathname.startsWith("/a/")) {
    const clip = AUDIO[url.pathname.slice(3)];
    if (!clip) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": "audio/mpeg" });
    return res.end(Buffer.from(clip, "base64"));
  }
  if (url.pathname === "/state") return send({ called, winner });

  const no = Number(q.get("card"));
  const token = q.get("token");

  if (url.pathname === "/join") {
    if (!Number.isInteger(no) || no < 1 || no > 150) return send({ error: "ከ1 እስከ 150 ይምረጡ።" });
    if (players.has(no) && players.get(no) !== token) return send({ error: "ካርቴላው ተይዟል።" });
    const t = token || crypto.randomUUID();
    if (!players.has(no) && [...players.values()].includes(t)) return send({ error: "አንድ ካርቴላ ብቻ።" });
    players.set(no, t);
    return send({ no, token: t, card: cards[no - 1] });
  }
  if (url.pathname === "/claim") {
    if (!token || players.get(no) !== token) return send({ message: "መጀመሪያ ይግቡ።" });
    if (winner) return send({ message: "ጨዋታው አልቋል።" });
    const have = new Set([0, ...called]);
    if (!LINES.some(l => l.every(i => have.has(cards[no - 1][i])))) return send({ message: "ገና አልሞላም።" });
    winner = no;
    clearInterval(timer);
    return send({ message: "🎉 አሸንፈዋል!" });
  }
  if (url.pathname === "/start") {
    if (q.get("key") !== KEY) return send({ message: "ቁልፉ ትክክል አይደለም።" });
    start();
    return send({ message: "ጨዋታው ተጀምሯል።" });
  }
  if (url.pathname === "/stop") {
    if (q.get("key") !== KEY) return send({ message: "ቁልፉ ትክክል አይደለም።" });
    clearInterval(timer);
    return send({ message: "ጨዋታው ቆሟል።" });
  }
  res.writeHead(404);
  res.end();
}).listen(PORT, () => console.log("http://localhost:" + PORT + "  የአዘጋጅ ቁልፍ: " + KEY));
