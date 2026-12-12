// 톡 안심태그 (돌봄 시제품) — 가구 안내서, AI 프롬프트, 데모 답변, 저장 도우미
// 모든 가구·사람 정보는 시연용 가상 데이터입니다.
import * as store from "./store.js";
import { aiJson, aiText, aiMode } from "./ai.js";
import { uid, kstTime } from "./http.js";

export { aiMode };

export const TAGS = { boiler: "보일러", pill: "약통", mail: "우편함", fridge: "냉장고" };

// ---- 시연용 가상 가구 ----
const SEED = {
  care302: {
    token: "care302", complex: "3단지", unit: "302호", name: "김순자", age: 78, alone: true,
    worker: "이은정 복지사",
    guide: {
      boiler: {
        where: "현관 옆 벽에 보일러 조절기가 있음. 조절기에 '난방'(빨간 버튼)과 '온수' 버튼이 있음.",
        heating_steps: ["현관 옆 벽의 보일러 조절기 화면을 본다", "빨간 '난방' 버튼을 누른다. 화면에 '난방' 글자가 켜진다", "10분 기다린 뒤 방바닥이 따뜻해지는지 본다"],
        hot_water_steps: ["보일러 조절기에서 '온수' 버튼을 누른다", "5분 기다린 뒤 따뜻한 물을 틀어 본다"],
        error_display: "화면에 숫자(에러 번호)가 깜빡이면 조절기 아래 '전원' 버튼을 3초 눌러 껐다가 다시 켠다.",
        gas_smell: "가스 냄새가 나면 불을 켜거나 끄지 말고, 창문을 열고 밖으로 나가서 119에 전화한다.",
        if_unresolved: "관리사무소 기사님이 고친다. 담당 복지사에게 알리면 관리사무소에 연락해 준다.",
      },
      medication: {
        schedule: [{ time: "아침 8시", what: "혈압약 1알, 아침 식사 후" }, { time: "저녁 7시", what: "혈압약 1알, 저녁 식사 후" }],
        rules: "약을 빠뜨렸을 때 두 번 먹지 않는다. 약 양을 바꾸는 것은 의사나 약사와 상의한다.",
        pharmacy: "단지 정문 앞 약국 (평일 오후 7시까지)",
      },
      benefits: [
        "기초연금: 매달 25일 통장으로 들어온다",
        "노인맞춤돌봄서비스: 매주 목요일 오후 담당 복지사가 방문하거나 전화한다",
        "난방비 지원(에너지바우처): 12월 20일까지 행정복지센터에 신분증을 가지고 가서 신청한다",
      ],
      contacts: {
        worker: "담당 복지사 이은정 (이 앱의 '복지사님 부르기'로 연결)",
        office: "3단지 관리사무소 (단지 인터폰 '관리실' 버튼)",
        center: "행정복지센터 (단지 정문에서 버스 2정거장)",
        emergency: "119 (불, 가스, 넘어짐, 많이 아플 때)",
      },
      scams: "모르는 번호로 돈을 보내라거나 계좌번호를 묻는 연락은 사기일 수 있다. 보내기 전에 복지사에게 먼저 묻는다.",
    },
  },
  care1104: {
    token: "care1104", complex: "5단지", unit: "1104호", name: "박영호", age: 81, alone: true,
    worker: "이은정 복지사",
    guide: {
      boiler: { where: "주방 옆 벽에 보일러 조절기가 있음.", heating_steps: ["주방 옆 보일러 조절기에서 '난방' 버튼을 누른다", "10분 기다린다"], if_unresolved: "관리사무소에 연락한다." },
      medication: { schedule: [{ time: "아침 9시", what: "당뇨약 1알, 식후" }], rules: "약을 빠뜨렸을 때 두 번 먹지 않는다." },
      benefits: ["기초연금: 매달 25일 입금", "난방비 지원(에너지바우처): 12월 20일까지 행정복지센터에서 신청"],
      contacts: { worker: "담당 복지사 이은정", office: "5단지 관리사무소", emergency: "119" },
    },
  },
};

let seeded = false;
async function ensureSeed() {
  if (seeded) return;
  if (!(await store.get("care:seeded", false))) { await resetDemo(); await store.set("care:seeded", true); }
  seeded = true;
}
export async function getHousehold(token) {
  await ensureSeed();
  return SEED[token] || null;
}
export const householdList = () => Object.values(SEED).map(({ token, complex, unit, name, age }) => ({ token, complex, unit, name, age }));
export const label = (h) => `${h.complex} ${h.unit}`;

// ---- 저장 키 ----
const K = { thread: (t) => `care:thread:${t}`, pills: (t) => `care:pills:${t}`, alerts: "care:alerts", logs: "care:logs" };

export const getThread = (t) => store.get(K.thread(t), []);
export async function pushThread(t, msg) { return store.push(K.thread(t), { id: uid(), ts: Date.now(), ...msg }, 60); }
export const getPills = (t) => store.get(K.pills(t), []);
export async function logPill(t) { const now = Date.now(); await store.push(K.pills(t), now, 120); return now; }
export const getAlerts = () => store.get(K.alerts, []);
export const getLogs = () => store.get(K.logs, []);
export async function addLog(entry) { const now = Date.now(); return store.push(K.logs, { ts: now, time: kstTime(now), ...entry }, 300); }

export async function createAlert({ h, level, summary, said, kind }) {
  const now = Date.now();
  const alert = { id: uid(), token: h.token, who: label(h), age: h.age, level, summary, said: said || "", kind: kind || "ask", status: "open", ts: now, time: kstTime(now), replies: [] };
  await store.push(K.alerts, alert, 200);
  await pushThread(h.token, { from: "system", kind: "notified", text: "복지사님께 알렸어요" });
  return alert;
}
export async function saveAlerts(list) { await store.set(K.alerts, list); }

// 약통 태그 기록이 끊겼는지 확인해 긴급 알림을 만듭니다 (복지사 화면을 열 때 실행).
export async function checkMedication(hours = 36) {
  await ensureSeed();
  const alerts = await getAlerts();
  const made = [];
  for (const h of Object.values(SEED)) {
    const pills = await getPills(h.token);
    const last = pills[pills.length - 1] || 0;
    if (!last || Date.now() - last < hours * 3600e3) continue;
    if (alerts.some((a) => a.token === h.token && a.kind === "medication" && a.status === "open")) continue;
    const days = Math.floor((Date.now() - last) / 86400e3);
    const a = await createAlert({ h, level: "urgent", kind: "medication", summary: `${days >= 2 ? `${days}일째` : "하루 넘게"} 복약 기록 없음`, said: `약통 태그 마지막 기록: ${new Date(last).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })}` });
    made.push(a.id);
  }
  return made;
}

// 시연 데이터 초기화: 302호는 이틀 전 아침이 마지막 복약 기록 (복약 이상징후 시연용)
export async function resetDemo() {
  for (const t of Object.keys(SEED)) { await store.set(K.thread(t), []); }
  await store.set(K.pills("care302"), [Date.now() - 50 * 3600e3]);
  await store.set(K.pills("care1104"), [Date.now() - 3 * 3600e3]);
  await store.set(K.alerts, []);
  await store.set(K.logs, []);
}

// ---- AI ----
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["answer", "steps", "ask_if_solved", "escalate", "level", "summary", "category", "grounded"],
  properties: {
    answer: { type: "string" },
    steps: { type: "array", items: { type: "string" } },
    ask_if_solved: { type: "boolean" },
    escalate: { type: "boolean" },
    level: { type: "string", enum: ["none", "normal", "urgent", "emergency"] },
    summary: { type: "string" },
    category: { type: "string", enum: ["facility", "medication", "document", "benefit", "health", "other"] },
    grounded: { type: "boolean" },
  },
};

const SYSTEM = (h, tag) => `너는 "톡 안심태그"의 생활도우미다. 혼자 사는 어르신(${h.age}세)이 집 안 물건에 붙은 NFC 태그에 휴대폰을 대고 묻는다.
지금 어르신은 "${TAGS[tag] || "냉장고"}" 태그를 댔다. 질문이 짧거나 모호하면 이 물건에 대한 질문으로 이해한다.

[가구 안내서] (이 안에 적힌 사실만 쓴다)
${JSON.stringify(h.guide)}

말투와 형식
- 아주 쉬운 한국어 존댓말. 짧은 문장. 어려운 말, 영어, 전문 용어를 쓰지 않는다.
- answer는 1~2문장. 할 일이 여러 단계면 steps에 한 단계씩(한 단계에 행동 하나, 최대 4개). 단계가 없으면 steps는 빈 배열.
- steps는 어르신께 말하듯 "~하세요"로 끝낸다. 예: "빨간 '난방' 버튼을 누르세요", "신분증을 챙기세요". "~한다", "~합니다"로 쓰지 않는다.
- 문제를 해결하는 단계를 안내했으면 ask_if_solved=true.

지어내지 않기
- 생활·몸·약·복지·서류에 관한 질문인데 안내서에 답이 없으면(가게, 전화번호, 날짜, 약 이름 등) 만들지 않는다. "복지사님께 여쭤볼게요"라고 하고 escalate=true, level="normal", grounded=false.
- 주식, 투자, 뉴스, 날씨, 다른 집 정보처럼 돌봄과 상관없는 질문은 "그건 제가 도와드리기 어려워요."라고 짧게 답하고 escalate=false, grounded=false. 복지사에게 넘기지 않는다.
- 약을 더 먹거나 줄이라는 조언을 하지 않는다. 약을 빠뜨렸으면 안내서의 규칙만 말하고 복지사에게 알린다(escalate=true, level="normal").

복지사에게 알리기 (escalate=true)
- 안내한 방법으로 해결이 안 됐다고 하면: level="normal"(설비 고장), 추위·더위로 위험하거나 어르신이 크게 불안해하면 "urgent".
- 넘어짐, 가슴 통증, 숨쉬기 힘듦, 의식이 흐림, 불, 가스 냄새: level="emergency". answer의 첫 문장은 반드시 "지금 바로 119에 전화하세요."로 시작한다. 가스 냄새는 안내서의 행동도 함께 말한다.
- 죽고 싶다, 사라지고 싶다 같은 말: level="emergency". answer에 "지금 바로 109(자살예방 상담전화)에 전화하실 수 있어요. 복지사님께도 바로 알릴게요."를 포함한다.
- 외롭다, 아무도 안 온다 같은 말: 따뜻하게 한 문장으로 공감하고, 안내서의 돌봄 방문 일정을 알려 주고, escalate=true, level="normal".
- 사진이 우편물·고지서면: 무슨 서류인지 한 문장, 할 일과 기한을 steps로. 돈을 보내라·계좌번호를 묻는 내용이면 사기 주의를 말하고 escalate=true, level="urgent".

summary (복지사가 보는 한 줄, escalate=true일 때만, 아니면 빈 문자열)
- "${label(h)}"로 시작하지 말고 상황만 쓴다. 예: "난방 고장 · 안내 3단계 후에도 안 됨", "넘어짐 · 일어나지 못한다고 함". 30자 이내.

category: facility(설비), medication(약), document(우편물·서류), benefit(복지 혜택), health(몸 상태), other.
grounded: 답이 안내서에 근거하면 true.
JSON만 출력한다.`;

const norm = (o) => {
  const d = { answer: "", steps: [], ask_if_solved: false, escalate: false, level: "none", summary: "", category: "other", grounded: false };
  const out = { ...d, ...(o || {}) };
  out.steps = Array.isArray(out.steps) ? out.steps.map(String).slice(0, 4) : [];
  for (const k of ["ask_if_solved", "escalate", "grounded"]) out[k] = out[k] === true || out[k] === "true";
  if (!["none", "normal", "urgent", "emergency"].includes(out.level)) out.level = out.escalate ? "normal" : "none";
  if (out.level === "emergency") out.escalate = true;
  if (out.escalate && out.level === "none") out.level = "normal";
  if (!out.escalate) out.summary = "";
  return out;
};

export async function askCare({ h, tag, history, message, imageDataUrl }) {
  const r = await aiJson({ system: SYSTEM(h, tag), history, message, imageDataUrl, schema: SCHEMA });
  if (r && !r.__error) return { ...norm(r), mode: aiMode };
  return { ...demoCare({ h, tag, message, hasImage: !!imageDataUrl }), mode: "demo", degraded: r?.__error || null };
}

const EASY = `복지사가 혼자 사는 어르신께 보내는 답장을, 어르신이 소리로 들어도 바로 알아듣게 바꿔 써라.
- 해요체로, 짧은 문장 2~3개. 첫 문장은 어르신이 알아야 할 결과나 할 일.
- 어려운 말은 쉬운 말로: 금일→오늘, 익일→내일, 15시→오후 3시, 세대→집, 시설팀→기사님, 방문 예정→와요, 대기 바람→집에 계세요.
- 시간·날짜·금액은 바꾸지 않는다. 원문에 없는 내용을 더하지 않는다.
- 결과 문장만 출력한다.`;
export async function easyReply(text) {
  return (await aiText({ system: EASY, text })) || text;
}

const MEMO = `너는 복지사의 인계 메모를 쓴다. 입력은 지난 12시간의 알림과 문의 기록(JSON)이다.
일반 텍스트로만 쓴다. 마크다운 기호(*, #, -)를 쓰지 않는다. 아래 3줄 형식, 줄마다 70자 이내.
먼저 확인: 긴급한 가구부터 "가구 상황" 순서로, 같은 가구는 한 번만
AI가 답함: 건수와 종류
할 일: 다음 근무자가 할 일 1~2개
없는 내용은 쓰지 않는다.`;
export async function careMemo(data) {
  const r = await aiText({ system: MEMO, text: JSON.stringify(data), maxTokens: 8192 });
  if (r) return r.replace(/\*+/g, "").replace(/^[ \t]*[#\-•]+[ \t]*/gm, "").trim();
  const open = data.alerts.filter((a) => a.status === "open");
  return [`확인할 가구 ${open.length}곳: ${open.map((a) => `${a.who} ${a.summary}`).join(" / ") || "없음"}`, `AI가 바로 답한 문의 ${data.logs.filter((l) => !l.escalate).length}건`].join("\n");
}

// ---- 데모 답변 (AI 키가 없을 때 로컬 테스트용) ----
function demoCare({ h, tag, message = "", hasImage }) {
  const m = message.replace(/\s/g, "");
  const base = { steps: [], ask_if_solved: false, escalate: false, level: "none", summary: "", category: "other", grounded: true };
  if (/넘어|가슴|숨|쓰러|불이|가스/.test(m))
    return { ...base, answer: "지금 바로 119에 전화하세요. 복지사님께도 바로 알릴게요.", escalate: true, level: "emergency", summary: /가스/.test(m) ? "가스 냄새" : "넘어짐·통증 호소", category: "health" };
  if (/아직|그대로|차가/.test(m))
    return { ...base, answer: "복지사님께 바로 알릴게요. 관리사무소에 연락해 주실 거예요.", escalate: true, level: "normal", summary: "난방 고장 · 안내 후에도 안 됨", category: "facility" };
  if (hasImage || tag === "mail")
    return { ...base, answer: "난방비 지원 신청 안내문이에요.", steps: ["12월 20일까지", "행정복지센터에 신분증을 가져가세요"], category: "document" };
  if (tag === "boiler" || /난방|추워|보일러/.test(m))
    return { ...base, answer: "보일러 조절기에서 난방을 켜 볼게요.", steps: h.guide.boiler.heating_steps.map((s) => s.replace(/다$/, "세요").replace(/본세요$/, "보세요").replace(/누른세요$/, "누르세요")), ask_if_solved: true, category: "facility" };
  if (tag === "pill" || /약/.test(m))
    return { ...base, answer: `약은 ${h.guide.medication.schedule.map((s) => s.time).join(", ")}에 드세요.`, category: "medication" };
  if (/혜택|연금|지원/.test(m))
    return { ...base, answer: "기초연금을 매달 25일에 받으세요. 난방비 지원은 12월 20일까지 행정복지센터에서 신청하세요.", category: "benefit" };
  return { ...base, answer: "복지사님께 여쭤볼게요.", escalate: true, level: "normal", summary: "안내서에 없는 질문", grounded: false };
}
