/* Logic behind the two functions in this folder, without the queue itself so it can be tested.
 * The browser signs its own push request, so the server keeps no keys and no notification text. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
const ID = /^[0-9a-f-]{36}$/;
const MAX_DELAY = 6 * 3600;
const LATE_LIMIT = 30 * 60; // An alarm this late helps nobody.

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, DELETE, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const reply = (status, body = null) => new Response(body && JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

export const cancelTopic = (id) => `cancel-${id}`;

export function validAlarm(alarm) {
  if (!alarm || !ID.test(alarm.id) || typeof alarm.endpoint !== "string" || alarm.endpoint.length > 1000) return false;
  if (typeof alarm.authorization !== "string" || alarm.authorization.length > 1000 || !/^vapid t=[\w.-]+, k=[\w-]+$/.test(alarm.authorization)) return false;
  if (!Number.isInteger(alarm.delay) || alarm.delay < 0 || alarm.delay > MAX_DELAY) return false;
  try {
    const url = new URL(alarm.endpoint);
    return url.protocol === "https:" && !url.port && !url.username && PUSH_HOSTS.test(url.hostname);
  } catch { return false; }
}

export async function handleRequest(request, send) {
  if (request.method === "OPTIONS") return reply(204);
  let body;
  try {
    const text = await request.text();
    if (text.length > 4000) return reply(413, { error: "too large" });
    body = JSON.parse(text);
  } catch { return reply(400, { error: "invalid json" }); }

  if (request.method === "POST") {
    if (!validAlarm(body)) return reply(400, { error: "invalid alarm" });
    const { id, endpoint, authorization, delay } = body;
    await send("alarms", { id, endpoint, authorization, due: Date.now() + delay * 1000 }, { delaySeconds: delay, retentionSeconds: delay + LATE_LIMIT, idempotencyKey: id });
    return reply(202, { ok: true });
  }
  if (request.method === "DELETE") {
    if (!ID.test(body?.id)) return reply(400, { error: "invalid id" });
    // A waiting message cannot be withdrawn, so a note is left that deliver() looks for.
    await send(cancelTopic(body.id), { cancelled: true }, { retentionSeconds: MAX_DELAY + LATE_LIMIT });
    return reply(202, { ok: true });
  }
  return reply(405, { error: "method not allowed" });
}

/* Throws when the push service asks for another attempt; the queue then tries again. */
export async function deliver(alarm, isCancelled, request = fetch) {
  if (Date.now() - alarm.due > LATE_LIMIT * 1000) return "late";
  if (await isCancelled(alarm.id)) return "cancelled";
  const response = await request(alarm.endpoint, {
    method: "POST", redirect: "error",
    headers: { Authorization: alarm.authorization, TTL: String(LATE_LIMIT), Urgency: "high" },
  });
  if (response.ok) return "sent";
  if (response.status === 429 || response.status >= 500) throw new Error(`Push service answered ${response.status}`);
  console.warn(`Push refused with ${response.status}`); // Expired or revoked subscription: repeating will not help.
  return "refused";
}
