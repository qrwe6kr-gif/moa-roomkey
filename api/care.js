// 톡 안심태그 어르신 화면 API
// GET  /api/care?a=home&t=care302          가구·오늘 복약·대화 기록
// POST /api/care?a=ask   { t, tag, message, image? }  AI 답변, 필요하면 복지사 알림
// POST /api/care?a=pill  { t }             약통 태그 "먹었어요" 기록
// POST /api/care?a=call  { t, tag }        복지사님 부르기
import { readBody, send, query } from "../lib/http.js";
import { getHousehold, getThread, pushThread, getPills, logPill, createAlert, addLog, askCare, label, TAGS } from "../lib/care.js";
import * as store from "../lib/store.js";

const LEVEL_KO = { normal: "일반", urgent: "긴급", emergency: "응급" };

export default async function handler(req, res) {
  const { a, t: qt } = query(req);
  const body = req.method === "POST" ? await readBody(req) : {};
  const t = body.t || qt;
  const h = await getHousehold(t);
  if (!h) return send(res, 404, { ok: false, error: "not_found" });

  if (a === "home") {
    const [thread, pills] = await Promise.all([getThread(t), getPills(t)]);
    const startOfDay = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" })); startOfDay.setHours(0, 0, 0, 0);
    const offset = Date.now() - new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" })).getTime();
    const todayPills = pills.filter((p) => p >= startOfDay.getTime() + offset).length;
    return send(res, 200, { ok: true, unit: h.unit, complex: h.complex, name: h.name, schedule: h.guide.medication?.schedule || [], todayPills, thread: thread.slice(-20) });
  }

  if (a === "pill") {
    const now = await logPill(t);
    await addLog({ token: t, who: label(h), category: "medication", text: "약통 태그: 먹었어요", escalate: false });
    return send(res, 200, { ok: true, ts: now });
  }

  if (a === "call") {
    const tag = TAGS[body.tag] ? body.tag : "fridge";
    const alert = await createAlert({ h, level: "normal", kind: "call", summary: `어르신이 복지사님을 불렀어요 (${TAGS[tag]} 태그)`, said: "" });
    return send(res, 200, { ok: true, alertId: alert.id });
  }

  if (a === "ask") {
    const tag = TAGS[body.tag] ? body.tag : "fridge";
    const message = String(body.message || "").slice(0, 500);
    const image = body.image;
    if (!message && !image) return send(res, 400, { ok: false, error: "empty" });
    if (image && (typeof image !== "string" || !image.startsWith("data:image/") || image.length > 3_000_000)) return send(res, 400, { ok: false, error: "bad_image" });
    const thread = await getThread(t);
    const history = thread.filter((m) => m.from === "me" || m.from === "ai").slice(-6)
      .map((m) => ({ role: m.from === "me" ? "user" : "assistant", content: m.from === "ai" ? [m.text, ...(m.steps || [])].join("\n") : m.text }));
    const out = await askCare({ h, tag, history, message, imageDataUrl: image });
    if (out.degraded) await store.set("aiError", { msg: out.degraded, ts: Date.now() });
    await pushThread(t, { from: "me", text: message || "(사진)", photo: !!image, tag });
    await pushThread(t, { from: "ai", text: out.answer, steps: out.steps, ask: out.ask_if_solved, level: out.level });
    await addLog({ token: t, who: label(h), category: out.category, text: message || "(사진)", escalate: out.escalate, level: out.level, summary: out.summary, grounded: out.grounded });
    let alertId = null;
    if (out.escalate) {
      const al = await createAlert({ h, level: out.level, kind: "ask", summary: out.summary || "확인 필요", said: message || "(사진 문의)" });
      alertId = al.id;
    }
    return send(res, 200, { ok: true, ...out, alertId, levelKo: LEVEL_KO[out.level] || "" });
  }

  send(res, 400, { ok: false, error: "unknown" });
}
