// 톡 안심태그 복지사 화면 API. x-owner-pin 헤더 필요 (OWNER_PIN, 없으면 0000)
// GET  /api/careadmin?a=feed
// POST /api/careadmin?a=reply   { id, text }
// POST /api/careadmin?a=resolve { id }
// POST /api/careadmin?a=memo
// POST /api/careadmin?a=reset
import { readBody, send, query } from "../lib/http.js";
import { getAlerts, saveAlerts, getLogs, checkMedication, pushThread, easyReply, careMemo, resetDemo, householdList, aiMode } from "../lib/care.js";
import * as store from "../lib/store.js";

const PIN = process.env.OWNER_PIN || "0000";
const RANK = { emergency: 0, urgent: 1, normal: 2 };

export default async function handler(req, res) {
  if ((req.headers["x-owner-pin"] || "") !== PIN) return send(res, 401, { ok: false, error: "pin" });
  const { a } = query(req);
  const body = req.method === "POST" ? await readBody(req) : {};

  if (a === "feed") {
    await checkMedication();
    const [alerts, logs, aiError] = await Promise.all([getAlerts(), getLogs(), store.get("aiError", null)]);
    const since = Date.now() - 24 * 3600e3;
    const open = alerts.filter((x) => x.status === "open").sort((x, y) => (RANK[x.level] ?? 3) - (RANK[y.level] ?? 3) || y.ts - x.ts);
    const done = alerts.filter((x) => x.status !== "open").sort((x, y) => y.ts - x.ts).slice(0, 5);
    const auto = logs.filter((l) => l.ts > since && !l.escalate);
    const byCat = {};
    for (const l of auto) byCat[l.category] = (byCat[l.category] || 0) + 1;
    return send(res, 200, { ok: true, aiMode, storage: store.hasRedis ? "redis" : "memory", aiError: aiError && Date.now() - aiError.ts < 3600e3 ? aiError.msg : null, open, done, autoCount: auto.length, byCat, households: householdList() });
  }

  if (a === "reply") {
    const text = String(body.text || "").trim().slice(0, 400);
    if (!text) return send(res, 400, { ok: false, error: "empty" });
    const alerts = await getAlerts();
    const al = alerts.find((x) => x.id === body.id);
    if (!al) return send(res, 404, { ok: false });
    const easy = await easyReply(text);
    al.replies.push({ text, easy, ts: Date.now() });
    await saveAlerts(alerts);
    await pushThread(al.token, { from: "worker", text: easy, original: text });
    return send(res, 200, { ok: true, easy });
  }

  if (a === "resolve") {
    const alerts = await getAlerts();
    const al = alerts.find((x) => x.id === body.id);
    if (al) al.status = "resolved";
    await saveAlerts(alerts);
    return send(res, 200, { ok: true });
  }

  if (a === "memo") {
    const since = Date.now() - 12 * 3600e3;
    const [alerts, logs] = await Promise.all([getAlerts(), getLogs()]);
    const memo = await careMemo({ alerts: alerts.filter((x) => x.ts > since || x.status === "open").map(({ who, level, summary, status, replies }) => ({ who, level, summary, status, replied: replies.length > 0 })), logs: logs.filter((l) => l.ts > since).map(({ who, category, escalate, level }) => ({ who, category, escalate, level })) });
    return send(res, 200, { ok: true, memo });
  }

  if (a === "reset") { await resetDemo(); return send(res, 200, { ok: true }); }

  send(res, 400, { ok: false, error: "unknown" });
}
