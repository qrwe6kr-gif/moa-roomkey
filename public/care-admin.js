// 톡 안심태그 — 복지사 화면 (피그마 W1)
const $app = document.getElementById("app");
let PIN = sessionStorage.getItem("moa:pin") || "";
let feed = null, openReply = null, memo = "", busy = false;
const CAT = { facility: "설비", medication: "복약", document: "안내문 읽기", benefit: "복지 혜택", health: "몸 상태", other: "기타" };
const LV = { emergency: "응급", urgent: "긴급", normal: "일반" };
const QUICK = ["관리사무소에 연락했어요. 30분 안에 기사님이 가요.", "지금 전화드릴게요. 받아 주세요.", "내일 오전에 찾아뵐게요."];
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function api(a, body) {
  const r = await fetch(`/api/careadmin?a=${a}`, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", "x-owner-pin": PIN }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { PIN = ""; sessionStorage.removeItem("moa:pin"); pinScreen("PIN이 맞지 않아요."); throw new Error("pin"); }
  if (!r.ok) throw new Error(d.error || r.status);
  return d;
}

function pinScreen(msg = "") {
  $app.innerHTML = `<section class="scr w"><form class="pin" id="pf"><h1>복지사 화면</h1><p class="sub" style="font-size:18px">PIN을 입력하세요</p>
    <input id="pin" type="password" inputmode="numeric" autocomplete="current-password" autofocus>${msg ? `<div class="warn">${msg}</div>` : ""}
    <button class="btn primary" style="min-height:56px;font-size:18px">들어가기</button></form></section>`;
  $app.querySelector("#pf").onsubmit = (e) => { e.preventDefault(); PIN = $app.querySelector("#pin").value.trim(); sessionStorage.setItem("moa:pin", PIN); load(); };
}

function alertHtml(a) {
  const last = a.replies?.[a.replies.length - 1];
  const call = a.kind === "medication" || a.kind === "call";
  return `<div class="al ${a.level}">
    <div class="top"><span class="lv ${a.level}">${LV[a.level] || "일반"}</span>${esc(a.who)} · ${a.age}세<span class="tm">${esc(a.time)}</span></div>
    <div class="what">${esc(a.summary)}</div>
    ${a.said ? `<div class="said">${a.kind === "medication" ? esc(a.said) : `어르신 말씀: "${esc(a.said)}"`}</div>` : ""}
    ${last ? `<div class="sent">보낸 답장: ${esc(last.text)}<b>→ 어르신께: ${esc(last.easy)}</b></div>` : ""}
    <div class="acts"><button class="p" data-reply="${a.id}">${call ? "답장·전화 안내" : "답장 쓰기"}</button><button data-resolve="${a.id}">${a.kind === "medication" ? "안부 확인 완료" : "해결됨"}</button></div>
    ${openReply === a.id ? `<form data-form="${a.id}"><input placeholder="답장을 쓰세요" autocomplete="off"><button>보내기</button></form>
      <div class="quick">${QUICK.map((q) => `<button type="button" data-quick="${a.id}">${q}</button>`).join("")}</div>
      <div class="said" style="font-size:13px">쓴 답장은 어르신이 알아듣기 쉬운 말로 바꿔 소리로 전해져요</div>` : ""}
  </div>`;
}

function render() {
  const f = feed;
  const cats = Object.entries(f.byCat).map(([k, v]) => `${CAT[k] || k} ${v}`).join(" · ");
  $app.innerHTML = `<section class="scr w">
    <h1>확인할 가구 ${new Set(f.open.map((a) => a.token)).size}곳</h1>
    ${f.aiError ? `<div class="warn">AI 연결 오류: ${esc(f.aiError)}</div>` : ""}
    ${f.open.map(alertHtml).join("") || `<div class="box"><b>지금 확인할 가구가 없어요</b>새 알림이 오면 여기에 떠요.</div>`}
    <div class="box"><b>AI가 바로 답한 문의 ${f.autoCount}건</b>${esc(cats || "아직 없음")}</div>
    ${memo ? `<div class="box memo"><b>아침 인계 메모</b>${esc(memo)}</div>` : ""}
    ${f.done.length ? `<div class="box"><b>처리한 알림</b>${f.done.map((a) => `${esc(a.who)} ${esc(a.summary)}`).join("<br>")}</div>` : ""}
    <div class="grow"></div>
    <button class="outline" data-memo>${busy ? "만드는 중…" : "아침 인계 메모 만들기"}</button>
    <div class="foot"><span>AI ${esc(f.aiMode)} · 저장 ${esc(f.storage)} · 담당 ${f.households.map((h) => esc(h.complex + " " + h.unit)).join(", ")}</span><button data-reset>시연 데이터 초기화</button></div>
  </section>`;
}

$app.addEventListener("click", async (e) => {
  const t = e.target;
  if (t.dataset.reply) { openReply = openReply === t.dataset.reply ? null : t.dataset.reply; render(); $app.querySelector(`form[data-form] input`)?.focus(); return; }
  if (t.dataset.quick) { const f = $app.querySelector(`form[data-form="${t.dataset.quick}"] input`); if (f) f.value = t.textContent; return; }
  if (t.dataset.resolve) { await api("resolve", { id: t.dataset.resolve }); return load(); }
  if (t.hasAttribute("data-memo")) { busy = true; render(); try { memo = (await api("memo", {})).memo; } finally { busy = false; } return render(); }
  if (t.hasAttribute("data-reset")) { await api("reset", {}); memo = ""; return load(); }
});
$app.addEventListener("submit", async (e) => {
  const f = e.target.closest("form[data-form]"); if (!f) return;
  e.preventDefault();
  const input = f.querySelector("input"); const text = input.value.trim(); if (!text) return;
  f.querySelector("button").textContent = "보내는 중…";
  await api("reply", { id: f.dataset.form, text });
  openReply = null; load();
});

async function load() {
  if (!PIN) return pinScreen();
  try { feed = await api("feed"); render(); } catch {}
}
load();
setInterval(() => { if (!openReply && !busy && PIN) load(); }, 8000);
