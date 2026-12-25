import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

// Everyday phone situations: Android notifications, no connection, quick start/pause, small header.
const { chromium } = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || "chrome" });
const origin = "http://127.0.0.1:5173";
const errors = [];
const open = async (options = {}, script = null) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", ...options });
  if (script) await context.addInitScript(script);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin);
  return { context, page };
};

try {
  // Android throws on `new Notification()`. The session must still finish and move on.
  const android = await open({ serviceWorkers: "block" }, () => {
    window.Notification = class { constructor() { throw new TypeError("Illegal constructor. Use ServiceWorkerRegistration.showNotification() instead."); } static permission = "granted"; static requestPermission = async () => "granted"; };
  });
  await android.page.evaluate(() => { state.settings.alarmSound = ""; state.settings.ambientSound = ""; state.remainingSeconds = 1; startTimer(); lastTickAt -= 1000; runSecond(); });
  assert.deepEqual(await android.page.evaluate(() => [state.mode, state.stats.sessions, state.remainingSeconds]), ["shortBreak", 1, 300]);
  await android.context.close();

  // With the service worker the notification is really delivered, and the app opens offline.
  const phone = await open({ permissions: ["notifications"] });
  await phone.page.evaluate(() => navigator.serviceWorker.ready);
  await phone.page.waitForFunction(() => navigator.serviceWorker.controller);
  assert.equal(await phone.page.evaluate(() => showNotification("Sesi fokus selesai", "Rehat dulu")), true);
  assert.deepEqual(await phone.page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((item) => item.title)), ["Sesi fokus selesai"]);
  assert.match(await phone.page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications())[0].badge), /badge-96\.png$/);
  assert.deepEqual(await phone.page.evaluate(async () => { // Every icon the browser may pick must exist.
    const manifest = await (await fetch("manifest.webmanifest")).json();
    const paths = [...document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')].map((link) => link.getAttribute("href")).concat(manifest.icons.map((icon) => icon.src), "assets/icons/badge-96.png");
    const missing = [];
    for (const path of paths) { const image = new Image(); image.src = path; await image.decode().catch(() => missing.push(path)); }
    return missing;
  }), []);
  await phone.page.evaluate(() => addTask("Tetap ada", 1));
  await phone.context.setOffline(true);
  await phone.page.reload();
  assert.equal(await phone.page.evaluate(() => state.tasks[0].name), "Tetap ada");
  assert.equal(await phone.page.evaluate(() => getComputedStyle(document.querySelector(".controls")).display), "grid"); // Styles came along.
  await phone.context.setOffline(false);

  // Without a configured account service the app shows no sign-in at all.
  const local = await open({ serviceWorkers: "block" }, () => Object.defineProperty(window, "QUIET_POMO_FIREBASE", { get: () => null, set() {} }));
  assert.equal(await local.page.locator("#accountButton").isVisible(), false);
  await local.context.close();

  // With it, opening the panel offers both ways to sign in.
  await phone.page.locator("#accountButton").click();
  assert.deepEqual(await phone.page.locator("#accountSheet").getByRole("button", { name: /^Masuk dengan/ }).allInnerTexts().then((all) => all.map((text) => text.trim())), ["Masuk dengan Google", "Masuk dengan GitHub"]);
  await phone.page.keyboard.press("Escape");

  // Start then pause immediately used to erase the chosen background sound.
  await phone.page.evaluate(async () => { state.settings.ambientSound = AMBIENT_SOUNDS[6][0]; startTimer(); pauseTimer(); await new Promise((resolve) => setTimeout(resolve, 300)); });
  assert.equal(await phone.page.evaluate(() => state.settings.ambientSound), "assets/audio/rain.m4a");

  // The mini timer and the brand never overlap on a phone.
  await phone.page.evaluate(() => { state.settings.ambientSound = ""; startTimer(); setView("tasks"); });
  const boxes = await phone.page.evaluate(() => [".brand", ".mini-timer"].map((selector) => document.querySelector(selector).getBoundingClientRect()).map(({ left, right }) => ({ left, right })));
  assert.ok(boxes[0].right <= boxes[1].left, JSON.stringify(boxes));

  // Estimated finish: the long break replaces a short one, from the current place in the cycle.
  const minutes = await phone.page.evaluate(() => {
    pauseTimer(); state.tasks = []; addTask("Lima sesi", 5); state.cycleSessions = 0; renderFinishEstimate();
    const [hour, minute] = document.querySelector("#finishEstimate").textContent.split(/[.:]/).map(Number);
    const now = new Date();
    return ((hour * 60 + minute) - (now.getHours() * 60 + now.getMinutes()) + 1440) % 1440;
  });
  assert.ok(Math.abs(minutes - (5 * 25 + 3 * 5 + 15)) <= 1, String(minutes));
  await phone.context.close();
  assert.deepEqual(errors, []);
  console.log("Daily use passed: Android notifications, offline start, hidden sign-in without config, quick pause keeps the sound, header fits, finish estimate.");
} finally { await browser.close(); }
