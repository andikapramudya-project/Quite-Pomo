import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

// Two real browsers, one account, against the Firebase emulators and the real firestore.rules.
//   npx firebase-tools emulators:exec --project demo-quiet-pomo "node tests/account-sync.mjs"
// Arguments: [playwright index.mjs] [folder that contains node_modules/firebase]
const { chromium } = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : "playwright");
const sdkFolder = process.argv[3] ? join(process.argv[3], "node_modules/firebase") : dirname(createRequire(import.meta.url).resolve("firebase/package.json"));
const origin = "http://127.0.0.1:5173";
const project = "demo-quiet-pomo";
const errors = [];
const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || "chrome" });
await mkdir("artifacts/sync", { recursive: true });

async function open(name, options = {}, before = null, host = browser) {
  const context = await host.newContext({ reducedMotion: "reduce", serviceWorkers: "block", timezoneId: "Asia/Jakarta", ...options });
  await context.route("**/firebase-config.js", (route) => route.fulfill({
    contentType: "text/javascript",
    body: `globalThis.QUIET_POMO_FIREBASE = { apiKey: "demo", authDomain: "${project}.firebaseapp.com", projectId: "${project}", appId: "demo", emulator: { auth: 9099, firestore: 8085 } };`,
  }));
  await context.route("https://www.gstatic.com/firebasejs/**", async (route) => route.fulfill({
    contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: await readFile(join(sdkFolder, new URL(route.request().url()).pathname.split("/").pop())),
  }));
  if (before) await context.addInitScript(before);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${name}: ${error.message}`));
  await page.goto(origin);
  await page.evaluate(() => { state.settings.ambientSound = ""; state.settings.alarmSound = ALARM_SOUNDS[0][0]; render(); });
  return { name, context, page };
}
// The Google/GitHub window itself belongs to those services; the emulator accepts the token it would return.
const signIn = (device, provider, identity) => device.page.evaluate(async ({ provider, identity }) => {
  QuietPomoCloud.prepare();
  const auth = await import("https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js");
  const app = await import("https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js");
  while (!app.getApps().length) await new Promise((resolve) => setTimeout(resolve, 20));
  const credential = provider === "google" ? auth.GoogleAuthProvider.credential(JSON.stringify(identity)) : auth.GithubAuthProvider.credential(JSON.stringify(identity));
  await auth.signInWithCredential(auth.getAuth(), credential);
}, { provider, identity });
const until = (device, check, argument) => device.page.waitForFunction(check, argument, { timeout: 15000 });
const synced = (device) => until(device, () => document.querySelector("#accountStatus").dataset.phase === "synced");
const read = (device, expression) => device.page.evaluate(expression);
const dika = { sub: "google-1", email: "dika@example.com", email_verified: true, name: "Dika" };

try {
  // The phone gets its own old data first, so that joining accounts has something to lose.
  const laptop = await open("laptop", { viewport: { width: 1440, height: 900 } });
  const phone = await open("phone", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36" });
  await laptop.page.evaluate(() => { addTask("Menyusun laporan", 3); addTask("Membalas email", 1); state.settings.pomodoro = 30; state.remainingSeconds = 1800; state.stats.sessions = 2; state.stats.focusSeconds = 3000; selectTheme("sage"); render(); });
  await phone.page.evaluate(() => { addTask("Belanja mingguan", 1); state.stats.sessions = 1; state.stats.focusSeconds = 1500; render(); });

  // 1. Signing in on both devices joins their data.
  await laptop.page.locator("#accountButton").click();
  await laptop.page.screenshot({ path: "artifacts/sync/laptop-masuk.png" });
  await signIn(laptop, "google", dika);
  await synced(laptop);
  await laptop.page.screenshot({ path: "artifacts/sync/laptop-akun.png" });
  await laptop.page.keyboard.press("Escape");
  await signIn(phone, "google", dika);
  await synced(phone);
  await until(laptop, () => state.tasks.length === 3);
  for (const device of [laptop, phone]) {
    assert.deepEqual((await read(device, () => state.tasks.map((task) => task.name))).sort(), ["Belanja mingguan", "Membalas email", "Menyusun laporan"]);
    assert.equal(await device.page.locator("#sessionCount").textContent(), "3");
    assert.equal(await device.page.locator("#focusMinutes").textContent(), "1j 15m");
  }
  assert.equal(await read(phone, () => state.settings.pomodoro), 30);
  assert.equal(await read(phone, () => state.settings.theme), "sage");

  // 2. Start on the laptop, watch on the phone, continue on the phone.
  await laptop.page.locator("#startPause").click();
  await until(phone, () => following?.live === true);
  assert.match(await phone.page.locator("#timerStatusText").textContent(), /Fokus berjalan di laptop Linux/);
  assert.equal(await phone.page.locator("#startPauseLabel").textContent(), "Lanjutkan di sini");
  assert.ok(Math.abs(await read(phone, () => state.remainingSeconds) - await read(laptop, () => state.remainingSeconds)) <= 2);
  await phone.page.screenshot({ path: "artifacts/sync/ponsel-berjalan-di-laptop.png" });
  await laptop.page.waitForTimeout(2200);
  await phone.page.locator("#startPause").click();
  assert.equal(await read(phone, () => state.isRunning), true);
  await until(laptop, () => !state.isRunning && following?.live === true);
  assert.match(await laptop.page.locator("#timerStatusText").textContent(), /di Android/);
  const laptopFocus = await read(laptop, () => state.stats.focusSeconds);
  await laptop.page.waitForTimeout(1500);
  assert.equal(await read(laptop, () => state.stats.focusSeconds), laptopFocus); // Only one device counts.

  // 3. Pause on the phone, resume on the laptop.
  await phone.page.locator("#startPause").click();
  await until(laptop, () => following === null && timerState() === "paused");
  assert.equal(await read(laptop, () => state.remainingSeconds), await read(phone, () => state.remainingSeconds));

  await laptop.page.evaluate(() => selectTask(state.tasks.find((task) => task.name === "Menyusun laporan")));

  // 4. Finishing a session reaches the other device: totals, task progress and the next mode.
  await laptop.page.locator("#startPause").click();
  await until(phone, () => following?.live === true);
  await laptop.page.evaluate(() => { state.remainingSeconds = 1; });
  await until(phone, () => state.mode === "shortBreak" && !following);
  await until(phone, () => document.querySelector("#sessionCount").textContent === "4");
  assert.equal(await read(phone, () => state.tasks.find((task) => task.name === "Menyusun laporan").done), 1);

  // 5. Edits made offline on both sides are kept after reconnecting.
  await phone.context.setOffline(true);
  await until(phone, () => document.querySelector("#accountStatus").dataset.phase === "offline");
  await phone.page.evaluate(() => { toggleTaskCompleted(state.tasks.find((task) => task.name === "Belanja mingguan")); addTask("Dibuat offline", 2); });
  await laptop.page.evaluate(() => { deleteTask(state.tasks.find((task) => task.name === "Membalas email").id); });
  await phone.context.setOffline(false);
  for (const device of [laptop, phone]) await until(device, () => state.tasks.length === 3 && state.tasks.some((task) => task.name === "Dibuat offline") && !state.tasks.some((task) => task.name === "Membalas email") && state.tasks.some((task) => task.name === "Belanja mingguan" && task.completed));

  // 6. A laptop that slept while the phone continued must not count the missing time.
  await laptop.page.evaluate(() => { setMode("pomodoro"); startTimer(); });
  await until(phone, () => following?.live === true);
  await laptop.context.setOffline(true);
  await phone.page.evaluate(() => { startTimer(); return QuietPomoCloud.syncNow(); });
  const beforeSleep = await read(laptop, () => { clearInterval(timerId); timerWorker?.terminate(); return state.stats.focusSeconds; });
  await laptop.context.setOffline(false);
  await laptop.page.evaluate(() => { lastTickAt -= 600000; runSecond(); });
  await until(laptop, () => !state.isRunning && following?.live === true);
  assert.ok(await read(laptop, () => state.stats.focusSeconds) - beforeSleep < 10);
  await phone.page.evaluate(() => resetTimer());

  // A phone page that was closed while the laptop took over and paused must not continue the old session.
  await until(laptop, () => !following);
  await phone.page.evaluate(() => startTimer());
  await until(laptop, () => following?.live === true);
  await phone.page.route(`${origin}/blank`, (route) => route.fulfill({ contentType: "text/html", body: "" }));
  await phone.page.goto(`${origin}/blank`);
  const phoneFocus = await phone.page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("quiet-pomo-sync-v1"));
    saved.doc.timer.at -= 600000; saved.doc.timer.endsAt -= 600000;
    localStorage.setItem("quiet-pomo-sync-v1", JSON.stringify(saved));
    return JSON.parse(localStorage.getItem("quiet-pomo-state-v1")).stats.focusSeconds;
  });
  await laptop.page.evaluate(() => { startTimer(); pauseTimer(); return QuietPomoCloud.syncNow(); });
  await phone.page.goto(origin);
  await synced(phone);
  await phone.page.waitForTimeout(1500);
  assert.equal(await read(phone, () => state.isRunning), false);
  assert.ok(await read(phone, () => state.stats.focusSeconds) - phoneFocus < 10);
  await laptop.page.evaluate(() => resetTimer());
  await until(phone, () => timerState() === "idle");

  // 7. Archiving today clears the shared count on both devices.
  await until(laptop, () => !following);
  await laptop.page.locator('.nav-item[data-nav="stats"]').click();
  await laptop.page.locator("#resetDay").click();
  await laptop.page.locator("#confirmAccept").click();
  await until(phone, () => document.querySelector("#sessionCount").textContent === "0");
  assert.equal(await laptop.page.locator("#historySessions").textContent(), "4"); // Moved to history, not lost.

  // 8. A reload keeps the account and the data; signing out keeps the data in the browser.
  await phone.page.reload();
  await synced(phone);
  assert.equal(await read(phone, () => state.tasks.length), 3);
  await phone.page.evaluate(() => QuietPomoCloud.signOut());
  await until(phone, () => document.querySelector("#accountButton").dataset.member === "false");
  assert.equal(await read(phone, () => state.tasks.length), 3);

  // 9. A different account asks before mixing data, and Cancel signs out without uploading.
  await signIn(phone, "github", { sub: "github-9", email: "orang.lain@example.com", name: "Orang lain" });
  await phone.page.locator("#confirmDialog").waitFor({ state: "visible" });
  await phone.page.locator("#confirmCancel").click();
  await until(phone, () => document.querySelector("#accountButton").dataset.member === "false");
  const admin = (path) => fetch(`http://127.0.0.1:8085/v1/projects/${project}/databases/(default)/documents/${path}`, { headers: { authorization: "Bearer owner" } }).then((response) => response.json());
  assert.equal((await admin("users")).documents.length, 1);

  // 10. The rules reject strangers and visitors who are not signed in.
  const uid = (await admin("users")).documents[0].name.split("/").pop();
  const path = `http://127.0.0.1:8085/v1/projects/${project}/databases/(default)/documents/users/${uid}`;
  assert.equal((await fetch(path)).status, 403);
  const stranger = await (await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "asing@example.com", password: "rahasia1", returnSecureToken: true }) })).json();
  assert.equal((await fetch(path, { headers: { authorization: `Bearer ${stranger.idToken}` } })).status, 403);

  // 11. Two tabs of one browser no longer overwrite each other, with or without an account.
  const first = await open("tab-1");
  const second = { name: "tab-2", page: await first.context.newPage() };
  second.page.on("pageerror", (error) => errors.push(`tab-2: ${error.message}`));
  await second.page.goto(origin);
  await first.page.evaluate(() => { addTask("Dari tab pertama", 1); startTimer(); });
  await until(second, () => state.tasks.length === 1 && following?.live === true);
  await second.page.evaluate(() => addTask("Dari tab kedua", 1));
  await until(first, () => state.tasks.length === 2 && state.isRunning);
  await first.page.waitForTimeout(1500);
  assert.equal(await read(first, () => JSON.parse(localStorage.getItem(STORAGE_KEY)).tasks.length), 2);
  await first.page.reload(); // Reloading continues the session in the same tab.
  assert.equal(await read(first, () => state.isRunning), true);
  await until(second, () => !state.isRunning && following?.live === true);

  // The sign-in window. Google's helper is replaced by a stand-in that takes longer than a click stays valid.
  const strict = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || "chrome", ignoreDefaultArgs: ["--disable-popup-blocking"] });
  try {
    for (const refused of [false, true]) {
      const desk = await open(refused ? "refused window" : "slow helper", { viewport: { width: 1280, height: 800 } }, refused ? () => { window.open = () => null; } : null, strict);
      await desk.context.route("**/emulator/auth/handler**", (route) => route.fulfill({ contentType: "text/html", body: "Masuk" }));
      await desk.context.route("https://apis.google.com/**", async (route) => {
        if (!refused) await new Promise((resolve) => setTimeout(resolve, 6000));
        await route.fulfill({ contentType: "text/javascript", body: `{
          const frame = { restyle: async () => {}, ping: async (done) => done(), register: (name, handler) => { window.answerSignIn = handler; }, send: (type, message, done) => setTimeout(() => { try { done([{ webStorageSupport: true }]); } catch {} }) };
          window.gapi = { load: (name, options) => options.callback(), iframes: { CROSS_ORIGIN_IFRAMES_FILTER: 1, Iframe: 1, getContext: () => ({ open: (options, ready) => ready(frame) }) } };
          window[new URL(document.currentScript.src).searchParams.get("onload")]();
        }` });
      });
      await desk.page.locator("#accountButton").click();
      const opened = desk.context.waitForEvent("page", { timeout: 15000 });
      opened.catch(() => {});
      await desk.page.locator('[data-sign-in="google"]').click({ timeout: 15000 });
      if (refused) {
        await desk.page.locator("#accountHeldLink").waitFor();
        await desk.page.screenshot({ path: "artifacts/sync/laptop-jendela-ditahan.png" });
        await desk.page.locator("#accountHeldLink").click();
      }
      const popup = await opened;
      await popup.waitForURL("**/emulator/auth/handler**");
      assert.equal(await popup.evaluate(() => Boolean(window.opener)), true); // The answer travels through the opener.
      await desk.page.evaluate(({ url, identity }) => window.answerSignIn({ authEvent: {
        type: "signInViaPopup", eventId: new URL(url).searchParams.get("eventId"), sessionId: "session", postBody: "", tenantId: null, error: null,
        urlResponse: `http://localhost/?providerId=google.com&id_token=${encodeURIComponent(JSON.stringify(identity))}`,
      } }), { url: popup.url(), identity: { ...dika, sub: `google-window-${refused}`, email: `window-${refused}@example.com` } });
      await synced(desk);
      assert.equal(await desk.page.locator("#accountHeld").isVisible(), false);
      assert.equal(await desk.page.locator("#accountError").isVisible(), false);
      await desk.context.close();
    }
  } finally { await strict.close(); }

  assert.deepEqual(errors, []);
  console.log("Account sync passed: join data, mirror and continue a session both ways, completion, offline edits, sleep, archive, reload, sign-out, account switch, security rules, two tabs, slow and refused sign-in windows.");
} finally { await browser.close(); }
