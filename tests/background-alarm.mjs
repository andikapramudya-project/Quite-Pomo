import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { pathToFileURL } from "node:url";

// The page is gone or frozen when the session ends: reload, close, late return, push and pause.
const { chromium } = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || "chrome" });
const origin = "http://127.0.0.1:5173";
const errors = [];
const calls = [];
const context = await browser.newContext({ permissions: ["notifications"], reducedMotion: "reduce" });
await context.route("https://quite-pomo.vercel.app/api/alarm", async (route) => {
  const request = route.request();
  if (request.method() !== "OPTIONS") calls.push({ method: request.method(), ...request.postDataJSON() });
  await route.fulfill({ status: 202, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: "{}" });
});
// The test browser has no push service, so only the subscription itself is replaced.
await context.addInitScript(() => {
  let current = null;
  PushManager.prototype.getSubscription = async () => current;
  PushManager.prototype.subscribe = async (options) => (current = { endpoint: "https://fcm.googleapis.com/fcm/send/test", options: { applicationServerKey: Uint8Array.from(atob(options.applicationServerKey.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)).buffer }, unsubscribe: async () => { current = null; } });
});
const open = async () => {
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin);
  await page.evaluate(() => navigator.serviceWorker.ready);
  return page;
};
const until = async (check, label) => { for (let i = 0; i < 100; i += 1) { if (await check()) return; await new Promise((r) => setTimeout(r, 50)); } assert.fail(`Timed out: ${label}`); };
const notes = (page) => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(({ title, body, silent }) => ({ title, body, silent })));
const clearNotes = (page) => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).forEach((note) => note.close()));
// Pretend the last saved second was this long ago, as after a closed or discarded page.
const age = (page, seconds) => page.evaluate((ms) => {
  const saved = JSON.parse(localStorage.getItem("quiet-pomo-sync-v1"));
  saved.doc.timer.at -= ms; saved.doc.timer.endsAt -= ms;
  localStorage.setItem("quiet-pomo-sync-v1", JSON.stringify(saved));
}, seconds * 1000);

try {
  let page = await open();
  await page.evaluate(() => { state.settings.ambientSound = ""; state.settings.notificationText = "Rehat dulu"; saveState(); });

  // Starting asks for a push at the end, signed with a key that only this browser has.
  await page.locator("#startPause").click();
  await until(() => calls.length === 1, "push request");
  const [first] = calls;
  assert.equal(first.method, "POST");
  assert.ok(first.delay >= 1498 && first.delay <= 1500, String(first.delay));
  const [, head, claims, signature, key] = first.authorization.match(/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/);
  const { aud, exp } = JSON.parse(Buffer.from(claims, "base64url"));
  assert.equal(aud, "https://fcm.googleapis.com");
  assert.ok(exp - Date.now() / 1000 < 86400);
  const publicKey = await webcrypto.subtle.importKey("raw", Buffer.from(key, "base64url"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  assert.equal(await webcrypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, Buffer.from(signature, "base64url"), Buffer.from(`${head}.${claims}`)), true);
  assert.equal(await page.evaluate(async () => (await navigator.locks.query()).held.some(({ name }) => name.startsWith("quiet-pomo-running-"))), true);

  // Reloading keeps the session running, and its push is still the right one.
  await page.reload();
  assert.equal(await page.evaluate(() => state.isRunning), true);
  await page.waitForTimeout(500);
  assert.equal(calls.length, 1);

  // Closed for ten minutes: the clock went on and the focus time counts.
  await page.goto("about:blank");
  page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(`${origin}/blank`, (route) => route.fulfill({ contentType: "text/html", body: "" }));
  await page.goto(`${origin}/blank`);
  await age(page, 600);
  await page.goto(origin);
  const after = await page.evaluate(() => ({ running: state.isRunning, left: state.remainingSeconds, focus: state.stats.focusSeconds }));
  assert.equal(after.running, true);
  assert.ok(after.left >= 880 && after.left <= 900, JSON.stringify(after));
  assert.ok(after.focus >= 600 && after.focus <= 620, JSON.stringify(after));

  // Pausing withdraws the push that is waiting.
  await until(() => calls.filter(({ method }) => method === "POST").length === 2, "new push for the new end");
  await page.locator("#startPause").click();
  await until(() => calls.at(-1).method === "DELETE" && calls.at(-1).id === calls.filter(({ method }) => method === "POST").at(-1).id, "withdrawal");

  // The push rings by itself, with the custom text, and a stale one stays silent.
  const cdp = await context.newCDPSession(page);
  let registrationId = null;
  cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => { registrationId = registrations[0]?.registrationId ?? registrationId; });
  await cdp.send("ServiceWorker.enable");
  await until(() => registrationId, "service worker registration");
  const push = () => cdp.send("ServiceWorker.deliverPushMessage", { origin, registrationId, data: "" });
  await push();
  await page.waitForTimeout(500);
  assert.deepEqual(await notes(page), []);
  await page.evaluate(() => QuietPomoAlarm.set({ endsAt: Date.now() - 1000, title: "Sesi fokus selesai", body: "Rehat dulu" }));
  await push();
  await until(async () => (await notes(page)).length === 1, "push notification");
  assert.deepEqual(await notes(page), [{ title: "Sesi fokus selesai", body: "Rehat dulu", silent: false }]);

  // Coming back after that push completes the session without ringing again.
  await clearNotes(page);
  await page.evaluate(async () => {
    window.rang = 0;
    playAlarm = () => { window.rang += 1; };
    startTimer();
    await new Promise((resolve) => setTimeout(resolve, 200));
    const left = state.remainingSeconds;
    lastTickAt = Date.now() - left * 1000 - 5000; // The page was frozen past the end.
    await QuietPomoAlarm.claim(lastTickAt + left * 1000);
    runSecond();
  });
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => [state.mode, state.stats.sessions, window.rang]), ["shortBreak", 1, 0]);
  assert.deepEqual(await notes(page), []);

  // While the page is awake it rings itself, and the push that follows only replaces it quietly.
  await page.evaluate(() => { setMode("pomodoro"); state.settings.autoStartBreaks = true; state.settings.alarmSound = ""; startTimer(); lastTickAt -= 1499000; runSecond(); });
  await until(async () => (await notes(page)).length === 1 && await page.evaluate(() => state.mode === "shortBreak" && state.isRunning), "own notification");
  assert.equal((await notes(page))[0].silent, false);
  await push();
  await until(async () => (await notes(page))[0]?.silent === true, "quiet replacement");
  assert.equal((await notes(page))[0].title, "Sesi fokus selesai");

  // The tab that runs the session closes: another open tab continues it.
  const second = await open();
  assert.equal(await second.evaluate(() => following !== null), true);
  await page.close({ runBeforeUnload: false });
  await until(() => second.evaluate(() => state.isRunning && following === null), "other tab takes over");

  // The session ended while every page was closed: it is counted once, at the moment it ended.
  await second.evaluate(() => { setMode("pomodoro"); state.settings.autoStartBreaks = false; startTimer(); });
  const sessions = await second.evaluate(() => state.stats.sessions);
  await second.route(`${origin}/blank`, (route) => route.fulfill({ contentType: "text/html", body: "" }));
  await second.goto(`${origin}/blank`);
  await age(second, 1600);
  await second.goto(origin);
  assert.deepEqual(await second.evaluate(() => [state.mode, state.isRunning, state.history.concat(state.stats).reduce((sum, item) => sum + item.sessions, 0)]), ["shortBreak", false, sessions + 1]);

  assert.deepEqual(errors, []);
  console.log("Background alarm passed: push request and signature, reload, closed page, withdrawal, push text, stale push, no double ring, tab takeover, end while closed.");
} finally { await browser.close(); }
