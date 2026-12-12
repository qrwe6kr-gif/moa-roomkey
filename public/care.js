// 톡 안심태그 — 어르신 화면. 주소: /c/<가구 토큰>?tag=boiler|pill|mail|fridge
const $app = document.getElementById("app");
const $photo = document.getElementById("photo");
const token = (location.pathname.match(/^\/c\/([^/]+)/) || [])[1] || new URLSearchParams(location.search).get("t") || "care302";
const TAG = ["boiler", "pill", "mail", "fridge"].includes(new URLSearchParams(location.search).get("tag")) ? new URLSearchParams(location.search).get("tag") : "fridge";

const I = {
  mic: `<svg viewBox="0 0 24 24" fill="none"><rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" stroke-width="2"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  speaker: `<svg viewBox="0 0 24 24" fill="none"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  camera: `<svg viewBox="0 0 24 24" fill="none"><path d="M4 8h3l2-3h6l2 3h3v11H4z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.5" stroke="currentColor" stroke-width="2"/></svg>`,
  phone: `<svg viewBox="0 0 24 24" fill="none"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
};
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let home = null, mode = "";
let step = { list: [], i: 0, ask: false, answer: "" };
let waitFrom = 0, pollT = null;

// ---- 소리로 읽어 주기 ----
function speak(text) {
  try {
    if (!("speechSynthesis" in window) || !text) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ko-KR"; u.rate = 0.9;
    const v = speechSynthesis.getVoices().find((x) => x.lang?.startsWith("ko"));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch {}
}

// ---- API ----
async function api(a, body) {
  const r = await fetch(`/api/care?a=${a}&t=${encodeURIComponent(token)}`, {
    method: body ? "POST" : "GET", headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify({ t: token, ...body }) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || r.status);
  return d;
}

const view = (html) => { $app.innerHTML = `<section class="scr">${html}</section>`; };
const micBar = () => `<button class="btn dark" data-act="mic">${I.mic}말로 물어보기</button>`;

// ---- 태그별 첫 화면 ----
function first() {
  clearInterval(pollT);
  if (TAG === "boiler") {
    view(`<h1>보일러가\n안 되세요?</h1>
      <button class="btn sec choice" data-ask="방이 추워요. 난방이 안 돼요">방이 추워요</button>
      <button class="btn sec choice" data-ask="따뜻한 물이 안 나와요">따뜻한 물이\n안 나와요</button>
      <div class="grow"></div>${micBar()}`);
  } else if (TAG === "pill") {
    const sched = home?.schedule || [];
    const hour = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul", hour: "numeric", hour12: false }));
    const which = hour < 15 ? (sched[0]?.time || "아침").split(" ")[0] : (sched[1]?.time || "저녁").split(" ")[0];
    const done = home?.todayPills || 0;
    view(`<h1>${esc(which)} 약\n드셨어요?</h1>
      <button class="btn primary huge" data-act="pill">${I.check}네, 먹었어요</button>
      ${sched.length ? `<div class="card"><div class="meta" style="font-weight:700">오늘 드실 약</div>
        ${sched.map((s, i) => `<div class="pill-row"><i class="dot ${i < done ? "done" : ""}">${i < done ? `<span style="color:#fff">${I.check}</span>` : ""}</i>${esc(s.time)} <span>${esc(s.what.split(",")[0])}</span></div>`).join("")}</div>` : ""}
      <div class="grow"></div>${micBar()}`);
  } else if (TAG === "mail") {
    view(`<h1>우편물을\n찍어 주세요</h1>
      <p class="sub">무슨 내용인지, 무엇을 해야 하는지 알려 드려요.</p>
      <button class="btn primary huge" data-act="photo">${I.camera}사진 찍기</button>
      <div class="grow"></div>${micBar()}`);
  } else {
    voice();
  }
}

function voice(last) {
  view(`<h1>궁금한 것을\n말씀하세요</h1>
    ${last ? `<div class="card soft"><div class="said">"${esc(last.q)}"</div></div><div class="card"><div class="big">${esc(last.a)}</div></div>
      <button class="btn sec" data-act="again">${I.speaker}다시 듣기</button>` : ""}
    <div class="grow"></div>
    ${last ? micBar() : `<div class="mic-wrap"><button class="mic" data-act="mic" aria-label="말하기" style="color:#fff">${I.mic}</button>누르고 말씀하세요</div>
    <button class="btn sec" data-act="type" style="min-height:60px;font-size:20px">글자로 쓰기</button>`}`);
}

function thinking(msg = "생각하고 있어요…") { view(`<div class="think">${msg}<small>조금만 기다려 주세요</small></div>`); }

// ---- 묻기 ----
let lastQ = "";
async function ask(message, image) {
  lastQ = message;
  thinking(image ? "사진을 읽고 있어요…" : undefined);
  let d;
  try { d = await api("ask", { tag: TAG, message, image }); }
  catch { view(`<h1 class="md">인터넷 연결을\n확인해 주세요</h1><div class="grow"></div><button class="btn dark" data-act="home">처음으로</button>`); return; }
  showAnswer(d);
}

function showAnswer(d) {
  if (d.level === "emergency") return emergency(d);
  if (d.escalate) return notified(d);
  if (d.steps?.length) { step = { list: d.steps, i: 0, ask: d.ask_if_solved, answer: d.answer }; return stepView(); }
  if (TAG === "fridge" || mode === "voice") { voice({ q: lastQ, a: d.answer }); speak(d.answer); return; }
  view(`<h1 class="md">${esc(d.answer)}</h1>
    <button class="btn sec" data-act="again">${I.speaker}다시 듣기</button>
    <div class="grow"></div>${TAG === "mail" ? `<button class="btn dark" data-act="photo">${I.camera}다른 우편물 찍기</button>` : micBar()}`);
  step.answer = d.answer; speak(d.answer);
}

function stepView() {
  const s = step.list[step.i];
  const isBoilerHeat = TAG === "boiler" && /난방/.test(s);
  const isBoilerHot = TAG === "boiler" && /온수/.test(s);
  const last = step.i === step.list.length - 1;
  view(`<div class="count">${step.i + 1} / ${step.list.length}</div>
    ${isBoilerHeat || isBoilerHot ? `<div class="panel"><div class="k ${isBoilerHeat ? "on" : ""}"><i></i>난방</div><div class="k ${isBoilerHot ? "on" : ""}"><i></i>온수</div></div>` : ""}
    ${step.i === 0 && step.answer && TAG === "mail" ? `<h1 class="md">${esc(step.answer)}</h1>` : ""}
    <div class="card"><div class="big" style="font-size:30px;font-weight:900">${esc(s)}</div></div>
    <button class="btn sec" data-act="again">${I.speaker}다시 듣기</button>
    <div class="grow"></div>
    ${TAG === "mail" ? `<div class="row">${step.i > 0 ? `<button class="btn sec" data-act="prev">이전</button>` : ""}<button class="btn primary" data-act="${last ? "home" : "next"}">${last ? "알겠어요" : "다음"}</button></div>`
      : `<div class="row"><button class="btn sec" data-act="notyet">안 돼요</button><button class="btn primary" data-act="${last ? "solvedQ" : "next"}">했어요</button></div>`}`);
  speak((step.i === 0 && TAG === "mail" ? step.answer + " " : "") + s);
}

function solvedQ() {
  view(`<h1>해결됐나요?</h1><div class="grow"></div>
    <button class="btn primary huge" data-act="solved">${I.check}네, 됐어요</button>
    <button class="btn sec huge" data-act="notyet">아직 안 돼요</button>`);
  speak("해결됐나요?");
}

function notified(d) {
  waitFrom = Date.now() - 2000;
  view(`<div class="chip">복지사님께 알렸어요</div>
    <h1>복지사님께\n알렸어요</h1>
    ${d.answer ? `<p class="sub">${esc(d.answer)}</p>` : ""}
    <p class="sub">답이 오면 소리로 알려 드려요.</p>
    <div class="grow"></div>
    <a class="btn crim" href="tel:119">${I.phone}넘어지거나 아프면 119</a>`);
  speak((d.answer ? d.answer + " " : "") + "답이 오면 소리로 알려 드려요.");
  startPoll();
}

function emergency(d) {
  const suicide = /109/.test(d.answer || "");
  view(`<h1 style="color:var(--crim)">지금 바로\n${suicide ? "전화하세요" : "119에 전화하세요"}</h1>
    <p class="sub" style="color:var(--ink);font-weight:700">${esc(d.answer)}</p>
    <a class="btn crim huge" href="tel:119">${I.phone}119 전화하기</a>
    ${suicide ? `<a class="btn sec huge" href="tel:109">${I.phone}109 상담 전화</a>` : ""}
    <div class="chip">복지사님께도 알렸어요</div>
    <div class="grow"></div>`);
  speak(d.answer);
  startPoll();
}

function startPoll() {
  clearInterval(pollT);
  pollT = setInterval(async () => {
    try {
      const h = await api("home");
      const rep = (h.thread || []).filter((m) => m.from === "worker" && m.ts > waitFrom).pop();
      if (rep) { clearInterval(pollT); replyView(rep); }
    } catch {}
  }, 4000);
}

function replyView(m) {
  const t = new Date(m.ts).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false });
  step.answer = m.text;
  view(`<div class="chip">복지사님께 알렸어요</div>
    <h1>복지사님 답장이\n왔어요</h1>
    <div class="card reply"><div class="big" style="font-size:28px">${esc(m.text)}</div><div class="meta">담당 복지사 · ${t}</div></div>
    <button class="btn sec" data-act="again">${I.speaker}다시 듣기</button>
    <div class="grow"></div>
    <a class="btn crim" href="tel:119">${I.phone}넘어지거나 아프면 119</a>`);
  speak("복지사님 답장이 왔어요. " + m.text);
}

// ---- 음성 입력 ----
function listen() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  mode = TAG === "fridge" ? "voice" : mode;
  if (!SR) return typeBox();
  const rec = new SR();
  rec.lang = "ko-KR"; rec.interimResults = false; rec.maxAlternatives = 1;
  view(`<h1>듣고 있어요…</h1><p class="sub">천천히 말씀하세요.</p><div class="grow"></div>
    <div class="mic-wrap"><div class="mic listening" style="color:#fff">${I.mic}</div>말씀이 끝나면 기다려 주세요</div>
    <button class="btn sec" data-act="home">그만하기</button>`);
  let got = false;
  rec.onresult = (e) => { got = true; const text = e.results[0][0].transcript; ask(text); };
  rec.onerror = () => { if (!got) typeBox("잘 못 들었어요. 글자로 써 주시겠어요?"); };
  rec.onend = () => { if (!got) setTimeout(() => { if (!got && $app.querySelector(".listening")) typeBox("잘 못 들었어요. 글자로 써 주시겠어요?"); }, 300); };
  try { rec.start(); } catch { typeBox(); }
}

function typeBox(msg) {
  view(`<h1 class="md">${esc(msg || "궁금한 것을\n써 주세요")}</h1>
    <form id="tf" style="display:flex;flex-direction:column;gap:16px"><textarea id="tx" placeholder="예: 보일러가 안 켜져요"></textarea>
    <button class="btn primary">물어보기</button></form>
    <div class="grow"></div><button class="btn sec" data-act="home">처음으로</button>`);
  const f = $app.querySelector("#tf");
  f.onsubmit = (e) => { e.preventDefault(); const v = $app.querySelector("#tx").value.trim(); if (v) ask(v); };
}

// ---- 사진 ----
function resizeImage(file) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => { const max = 1280; const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = img.width * s; c.height = img.height * s; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.85)); };
    img.onerror = rej; img.src = url;
  });
}
$photo.onchange = async () => {
  const f = $photo.files?.[0]; $photo.value = "";
  if (!f) return;
  try { const data = await resizeImage(f); ask("이 우편물이 무슨 내용인지, 제가 무엇을 해야 하는지 알려 주세요", data); } catch { first(); }
};

// ---- 버튼 ----
$app.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act],[data-ask]");
  if (!b) return;
  if (b.dataset.ask) return ask(b.dataset.ask);
  const act = b.dataset.act;
  if (act === "mic") return listen();
  if (act === "type") return typeBox();
  if (act === "again") return speak(step.list.length && $app.querySelector(".count") ? step.list[step.i] : step.answer || $app.querySelector(".big")?.textContent || "");
  if (act === "next") { step.i++; return stepView(); }
  if (act === "prev") { step.i--; return stepView(); }
  if (act === "solvedQ") return solvedQ();
  if (act === "solved") { view(`<h1>다행이에요!</h1><p class="sub">또 궁금한 게 있으면 태그에 폰을 대세요.</p><div class="grow"></div><button class="btn dark" data-act="home">처음으로</button>`); speak("다행이에요."); return; }
  if (act === "notyet") return ask("안내대로 했는데 아직 안 돼요");
  if (act === "photo") return $photo.click();
  if (act === "home") { step = { list: [], i: 0, ask: false, answer: "" }; await load(); return; }
  if (act === "pill") {
    b.disabled = true;
    try { await api("pill", {}); } catch {}
    home.todayPills = (home.todayPills || 0) + 1;
    view(`<h1>잘하셨어요!</h1><p class="sub">약 드신 것을 기록했어요.</p><div class="grow"></div><button class="btn dark" data-act="home">처음으로</button>`);
    speak("잘하셨어요. 약 드신 것을 기록했어요.");
  }
});

async function load() {
  try { home = await api("home"); } catch (err) {
    view(`<h1 class="md">${String(err.message) === "not_found" ? "등록되지 않은\n태그예요" : "인터넷 연결을\n확인해 주세요"}</h1>`); return;
  }
  first();
}
if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = () => {};
load();
