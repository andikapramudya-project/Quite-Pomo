// Desktop stage: folding task panel, full screen, and the timer/task bugs fixed with them.
// Usage: node tests/desktop-focus.mjs <path to playwright index.mjs>, with the app served on 127.0.0.1:5173.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const { chromium } = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : "playwright");
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
const errors = [];

async function open(width, height, options = {}) {
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block", reducedMotion: "reduce", ...options });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5173");
  await page.evaluate(() => { addTask("Menyusun laporan", 2); addTask("Membalas email", 1); });
  return page;
}
const offCentre = (page) => page.evaluate(() => {
  const box = document.querySelector("#timerDisplay").getBoundingClientRect();
  return Math.abs(box.left + box.width / 2 - document.documentElement.clientWidth / 2);
});
const activeId = (page) => page.evaluate(() => document.activeElement.id);
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector("#stage").getBoundingClientRect().bottom <= innerHeight);

try {
  // Folding: exact centre, no scrolling at common laptop sizes, no overflow.
  for (const [width, height] of [[1024, 768], [1366, 650], [1440, 900], [1920, 1080]]) {
    const page = await open(width, height);
    assert.ok(await fits(page), `open ${width}x${height}`);
    await page.locator("#tasksToggle").click();
    assert.ok(await offCentre(page) <= 1, `centre ${width}`);
    assert.ok(await fits(page), `folded ${width}x${height}`);
    assert.equal(await page.locator("#view-tasks").isVisible(), false);
    await page.keyboard.press("f");
    assert.ok(await offCentre(page) <= 1, `full centre ${width}`);
    assert.ok(await fits(page), `full ${width}x${height}`);
    await page.context().close();
  }

  const page = await open(1366, 768);
  const toggle = page.locator("#tasksToggle");
  // Focus moves out of a panel that folds away; the choice survives a reload and stays out of synced settings.
  await page.locator(".task-check").first().focus();
  await page.keyboard.press("t");
  assert.equal(await activeId(page), "tasksToggle");
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  assert.match(await toggle.getAttribute("aria-label"), /2 tugas aktif/);
  await page.reload();
  assert.equal(await page.locator("#view-tasks").isVisible(), false);
  assert.equal(await page.evaluate(() => JSON.stringify(state).includes("panel")), false);

  // "Kelola tugas" brings the panel back with the cursor in the new task field.
  await page.locator("#changeTask").click();
  await page.locator("#taskSheetManage").click();
  await page.waitForFunction(() => document.activeElement.id === "taskInput");
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  await page.keyboard.type("tf"); // Shortcuts stay off while writing.
  assert.equal(await page.locator("#taskInput").inputValue(), "tf");
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");

  // Full screen: only the timer; controls step back while it runs and return with the pointer.
  await page.locator("#taskInput").fill("");
  await page.locator("#enterFull").click();
  await page.waitForFunction(() => document.fullscreenElement === document.documentElement);
  assert.equal(await activeId(page), "exitFull");
  for (const hidden of [".topbar", "#view-tasks", "#tasksToggle"]) assert.equal(await page.locator(hidden).isVisible(), false, hidden);
  await page.locator("#startPause").click();
  await page.waitForFunction(() => document.body.dataset.quiet === "true", null, { timeout: 8000 });
  await page.mouse.move(300, 300);
  assert.equal(await page.evaluate(() => document.body.dataset.quiet), "false");
  await page.locator("#startPause").click();
  await page.evaluate(() => document.exitFullscreen()); // What the browser does for Esc.
  await page.waitForFunction(() => document.body.dataset.full === "false");
  assert.ok(await page.locator(".topbar").isVisible());

  // Without permission for real full screen, the clean view and Esc still work.
  await page.evaluate(() => { document.documentElement.requestFullscreen = () => Promise.reject(new Error("denied")); });
  await page.keyboard.press("f");
  assert.equal(await page.evaluate(() => document.body.dataset.full), "true");
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => document.body.dataset.full), "false");

  // Half-written subtasks survive other changes, and the caret stays put.
  await page.evaluate(() => { expandedTasks.add(state.tasks[0].id); renderTasks(); });
  const draft = page.locator('[data-role="subtask-input"]').first();
  await draft.fill("draf");
  await page.locator('[data-role="plus"]').first().click();
  assert.equal(await draft.inputValue(), "draf");
  await draft.evaluate((input) => { input.focus(); input.setSelectionRange(1, 1); state.tasks[1].name = "Baru"; render(); });
  assert.equal(await page.evaluate(() => document.activeElement.selectionStart), 1);
  await draft.press("Enter");
  assert.equal(await draft.inputValue(), "");
  assert.equal(await page.evaluate(() => state.tasks[0].subtasks.length), 1);

  // A new length keeps the time already spent, running or paused.
  const change = (minutes, left, running) => page.evaluate(([value, seconds, run]) => {
    state.settings.pomodoro = 25; state.remainingSeconds = seconds;
    if (run) startTimer();
    applyDurationChange("pomodoro", value);
    if (run) pauseTimer();
    const result = [state.remainingSeconds, timerState()];
    resetTimer();
    return result;
  }, [minutes, left, running]);
  assert.deepEqual(await change(10, 1200, true), [300, "paused"]);
  assert.deepEqual(await change(30, 600, false), [900, "paused"]);
  assert.deepEqual(await change(5, 600, true), [60, "paused"]);
  assert.deepEqual(await change(40, 1500, false), [2400, "idle"]);

  // The estimated finish counts the current session from where it is.
  const minutesAhead = await page.evaluate(() => {
    state.settings.pomodoro = 25; state.tasks = []; addTask("Satu", 1); state.remainingSeconds = 60; renderFinishEstimate();
    const [hour, minute] = elements.finishEstimate.textContent.split(/[.:]/).map(Number);
    const now = new Date();
    return (hour * 60 + minute - now.getHours() * 60 - now.getMinutes() + 1440) % 1440;
  });
  assert.ok(minutesAhead <= 2, String(minutesAhead));
  await page.context().close();

  // A message shown while the previous one fades out stays visible.
  const moving = await open(1366, 768, { reducedMotion: "no-preference" });
  await moving.evaluate(() => new Promise((resolve) => { showStatus("satu"); hideStatus(); setTimeout(() => { showStatus("dua"); setTimeout(resolve, 400); }, 60); }));
  assert.equal(await moving.locator("#statusMessage").isVisible(), true);
  await moving.context().close();

  // Phones keep the bottom navigation, even with the panel folded on that browser.
  const phone = await open(390, 844);
  await phone.evaluate(() => localStorage.setItem("quiet-pomo-panel", "closed"));
  await phone.reload();
  for (const hidden of ["#tasksToggle", "#enterFull", "#exitFull"]) assert.equal(await phone.locator(hidden).isVisible(), false, hidden);
  await phone.locator('[data-nav="tasks"].nav-item').click();
  assert.equal(await phone.locator("#view-tasks").isVisible(), true);
  await phone.context().close();

  assert.deepEqual(errors, []);
  console.log("Desktop focus passed: folding panel, exact centre, full screen, drafts, durations, estimate, messages.");
} finally { await browser.close(); }
