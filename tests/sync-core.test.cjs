const test = require("node:test");
const assert = require("node:assert/strict");
require("../focus-data.js");
require("../sync-core.js");
const Sync = globalThis.QuietPomoSync;

const DEFAULTS = { pomodoro: 25, theme: "paper" };
const make = (id, extra = {}) => ({
  mode: "pomodoro", isRunning: false, remainingSeconds: 1500, cycleSessions: 0, settings: { ...DEFAULTS },
  stats: { id: `day-${id}`, date: "2026-12-25", sessions: 0, focusSeconds: 0 }, tasks: [], activeTaskId: null, history: [], ...extra,
});
const task = (id, extra = {}) => ({ id, name: id, estimate: 1, done: 0, completed: false, subtasks: [], ...extra });
const me = (id) => ({ by: `tab-${id}`, device: id, name: id });
const device = (id, extra) => {
  const state = make(id, extra);
  return { state, me: me(id), doc: Sync.stamp(null, state, me(id), { now: 1000, defaults: DEFAULTS }) };
};
const edit = (item, now, change, options = {}) => { change(item.state); item.doc = Sync.stamp(item.doc, item.state, item.me, { now, ...options }); };
const exchange = (...items) => {
  const merged = items.map((item) => item.doc).reduce((a, b) => Sync.merge(a, b, 5000));
  items.forEach((item) => { item.doc = merged; Sync.apply(item.state, merged); });
};

test("a new phone receives everything and its untouched defaults override nothing", () => {
  const laptop = device("laptop", { settings: { pomodoro: 40, theme: "ink" }, tasks: [task("a")], activeTaskId: "a", remainingSeconds: 700 });
  const phone = device("phone");
  exchange(laptop, phone);
  assert.equal(phone.state.settings.pomodoro, 40);
  assert.equal(phone.state.settings.theme, "ink");
  assert.deepEqual(phone.state.tasks.map((item) => item.id), ["a"]);
  assert.equal(phone.state.activeTaskId, "a");
  assert.equal(phone.doc.timer.left, 700);
});

test("merging is order independent, repeatable and leaves nothing to re-send", () => {
  const a = device("a", { tasks: [task("one"), task("two")], activeTaskId: "one" });
  const b = device("b", { tasks: [task("three")], activeTaskId: "three" });
  edit(a, 2000, (state) => { state.tasks[0].name = "satu"; state.settings.theme = "sage"; });
  edit(b, 2500, (state) => { state.settings.theme = "ink"; });
  const ab = Sync.merge(a.doc, b.doc, 5000);
  assert.ok(Sync.same(ab, Sync.merge(b.doc, a.doc, 5000)));
  assert.ok(Sync.same(ab, Sync.merge(ab, a.doc, 5000)));
  exchange(a, b);
  assert.ok(Sync.same(a.doc, Sync.stamp(a.doc, a.state, a.me, { now: 9000 })));
  assert.ok(Sync.same(b.doc, Sync.stamp(b.doc, b.state, b.me, { now: 9000 })));
  assert.equal(a.state.settings.theme, "ink");
});

test("edits to different tasks on two offline devices are both kept; deletions stay deleted", () => {
  const a = device("a", { tasks: [task("one"), task("two"), task("three")] });
  const b = device("b");
  exchange(a, b);
  edit(a, 2000, (state) => { state.tasks[0].completed = true; state.tasks = state.tasks.filter((item) => item.id !== "two"); });
  edit(b, 2100, (state) => { state.tasks[2].name = "tiga"; state.tasks.push(task("four")); });
  exchange(a, b);
  for (const { state } of [a, b]) {
    assert.deepEqual(state.tasks.map((item) => [item.id, item.name, item.completed]), [["one", "one", true], ["three", "tiga", false], ["four", "four", false]]);
  }
});

test("undoing a deletion after it was synced brings the task back everywhere", () => {
  const a = device("a", { tasks: [task("one"), task("two")] });
  const b = device("b");
  exchange(a, b);
  const removed = { ...a.state.tasks[0] };
  edit(a, 2000, (state) => { state.tasks.shift(); });
  exchange(a, b);
  assert.equal(b.state.tasks.length, 1);
  edit(a, 2000, (state) => { state.tasks.unshift(removed); });
  exchange(a, b);
  assert.deepEqual(b.state.tasks.map((item) => item.id), ["one", "two"]);
});

test("focus counted on two devices the same day adds up once, however often it syncs", () => {
  const a = device("a");
  const b = device("b");
  edit(a, 2000, (state) => { state.stats.sessions = 2; state.stats.focusSeconds = 3000; });
  edit(b, 2100, (state) => { state.stats.sessions = 1; state.stats.focusSeconds = 1500; });
  for (let round = 0; round < 3; round += 1) exchange(a, b);
  for (const { state } of [a, b]) {
    assert.equal(state.history.length, 1);
    assert.equal(state.stats.focusSeconds + state.history[0].focusSeconds, 4500);
  }
  edit(b, 2200, (state) => { state.stats.focusSeconds = 1800; });
  exchange(a, b);
  assert.equal(a.state.history[0].focusSeconds, 1800);
});

test("archiving today on one device starts a fresh counter on the other", () => {
  const a = device("a");
  const b = device("b");
  edit(b, 2000, (state) => { state.stats.sessions = 1; state.stats.focusSeconds = 1500; });
  exchange(a, b);
  edit(a, 2500, (state) => { state.history[0].reason = "reset"; });
  exchange(a, b);
  assert.equal(b.state.stats.focusSeconds, 0);
  assert.notEqual(b.state.stats.id, "day-b");
  assert.deepEqual(b.state.history.map((entry) => [entry.reason, entry.focusSeconds]), [["reset", 1500]]);
});

test("a deleted archive stays deleted, and importing it again restores it", () => {
  const entry = { id: "old", date: "2026-12-01", sessions: 1, focusSeconds: 1500, savedAt: null, reason: "day", sourceId: null };
  const a = device("a", { history: [entry] });
  const b = device("b");
  exchange(a, b);
  edit(b, 2000, (state) => { state.history = []; });
  exchange(a, b);
  assert.equal(a.state.history.length, 0);
  edit(a, 3000, (state) => { state.history.push(entry); });
  exchange(a, b);
  assert.equal(b.state.history.length, 1);
});

test("a running timer is mirrored, keeps running while its device is silent, and waits once its end passed unconfirmed", () => {
  const a = device("a");
  const b = device("b");
  edit(a, 10000, (state) => { state.isRunning = true; }, { runningSince: 10000 });
  const started = a.doc.timer;
  edit(a, 40000, (state) => { state.remainingSeconds = 1470; }, { runningSince: 40000 });
  assert.equal(a.doc.timer.u, started.u); // A heartbeat is not a new action.
  assert.equal(a.doc.timer.endsAt, 1510000);
  exchange(a, b);
  assert.deepEqual(Sync.viewTimer(b.doc.timer, 50000, "b"), { live: true, left: 1460 });
  assert.deepEqual(Sync.viewTimer(b.doc.timer, 400000, "b"), { live: true, left: 1110 }); // The phone is in a pocket.
  assert.deepEqual(Sync.viewTimer(b.doc.timer, 1510001, "b"), { live: false, left: 1470 }); // Last confirmed second.
});

test("continuing on another device wins over later heartbeats of the first one", () => {
  const a = device("a");
  const b = device("b");
  edit(a, 10000, (state) => { state.isRunning = true; }, { runningSince: 10000 });
  exchange(a, b);
  edit(b, 20000, (state) => { state.isRunning = true; state.remainingSeconds = 1490; }, { runningSince: 20000 });
  edit(a, 60000, (state) => { state.remainingSeconds = 1450; }, { runningSince: 60000 });
  assert.equal(Sync.merge(a.doc, b.doc).timer.by, "tab-b");
  assert.equal(Sync.merge(b.doc, a.doc).timer.by, "tab-b");
});

test("malformed or hostile documents are dropped instead of reaching the interface", () => {
  assert.ok(Sync.same(Sync.clean(null), Sync.empty()));
  assert.ok(Sync.same(Sync.clean({ v: 99 }), Sync.empty()));
  const doc = Sync.clean(JSON.parse('{"v":1,"tasks":{"__proto__":{"name":"x"},"ok":{"name":"y","estimate":999,"u":"z"},"bad":{"name":5}},"counters":{"c":{"date":"nope","sessions":-4,"focusSeconds":"abc","reason":"toString"}},"timer":{"mode":"party"}}'));
  assert.deepEqual(Object.keys(doc.tasks), ["ok"]);
  assert.equal(doc.tasks.ok.estimate, 20);
  assert.deepEqual(doc.counters.c, { date: null, sessions: 0, focusSeconds: 0, savedAt: null, reason: "import", u: 0 });
  assert.equal(doc.timer, null);
});
