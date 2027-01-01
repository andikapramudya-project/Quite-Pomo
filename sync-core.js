/* Quiet Pomo — replica document used to combine data from several devices or tabs.
 * Pure functions only: no DOM, storage or network. See docs/SINKRONISASI.md for the model.
 *
 *   stamp(doc, state)  records what changed locally since the last call
 *   merge(a, b)        combines two replicas; order does not matter and repeating it is harmless
 *   apply(state, doc)  writes the combined result back into the app state
 *
 * Tasks and settings: the newest edit wins, per task and per setting. Focus counters: every
 * device owns its own counter, so totals are never added twice. Timer: the newest action wins. */
(() => {
  const VERSION = 1;
  const DAY = 86400000;
  const TOMBSTONE_LIFE = 180 * DAY;
  const HEARTBEAT = 30000;
  const LIVE_WINDOW = 90000; // How long a finished timer waits for its owner to report the end.
  const LIVE_WINDOW_SAME_DEVICE = 10000; // Tabs share storage, where the heartbeat is written every second.
  const MODES = ["pomodoro", "shortBreak", "longBreak"];
  const REASON_RANK = { active: 0, day: 1, sync: 1, import: 1, legacy: 1, reset: 2 };

  const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  const isId = (value) => typeof value === "string" && value.length > 0 && value.length <= 200 && !["__proto__", "constructor", "prototype"].includes(value);
  const number = (value, min = 0, max = Number.MAX_SAFE_INTEGER) => Math.min(max, Math.max(min, Number.isFinite(Number(value)) ? Number(value) : min));
  const clone = (value) => JSON.parse(JSON.stringify(value));
  // Key order must not make two equal values look different.
  const canonical = (value) => JSON.stringify(value, (key, item) => isObject(item)
    ? Object.fromEntries(Object.keys(item).sort().map((name) => [name, item[name]])) : item);
  const same = (a, b) => canonical(a) === canonical(b);

  const empty = () => ({ v: VERSION, tasks: {}, goneTasks: {}, activeTask: { v: null, u: 0 }, settings: {}, counters: {}, goneCounters: {}, timer: null });

  const packTask = (task) => ({
    name: task.name, estimate: task.estimate, done: task.done, completed: task.completed, order: task.order,
    subtasks: task.subtasks.map(({ id, name, completed }) => ({ id, name, completed })),
  });
  const counterKey = (entry) => entry.sourceId || entry.id;

  /* Data from another device is treated like an imported file: anything malformed is dropped. */
  function clean(raw) {
    const doc = empty();
    if (!isObject(raw) || raw.v !== VERSION) return doc;
    const each = (source, use) => { if (isObject(source)) Object.entries(source).forEach(([key, value]) => { if (isId(key)) use(key, value); }); };
    each(raw.tasks, (id, task) => {
      if (!isObject(task) || typeof task.name !== "string") return;
      doc.tasks[id] = {
        name: task.name.slice(0, 200), estimate: Math.round(number(task.estimate, 1, 20)), done: Math.round(number(task.done, 0, 20)),
        completed: task.completed === true, order: number(task.order), u: number(task.u),
        subtasks: (Array.isArray(task.subtasks) ? task.subtasks : [])
          .filter((item) => isObject(item) && isId(item.id) && typeof item.name === "string")
          .map((item) => ({ id: item.id, name: item.name.slice(0, 200), completed: item.completed === true })),
      };
    });
    each(raw.goneTasks, (id, at) => { doc.goneTasks[id] = number(at); });
    each(raw.goneCounters, (id, at) => { doc.goneCounters[id] = number(at); });
    if (isObject(raw.activeTask)) doc.activeTask = { v: isId(raw.activeTask.v) ? raw.activeTask.v : null, u: number(raw.activeTask.u) };
    each(raw.settings, (key, item) => { if (isObject(item) && item.v !== undefined) doc.settings[key] = { v: item.v, u: number(item.u) }; });
    each(raw.counters, (id, item) => {
      if (!isObject(item)) return;
      const validDate = globalThis.QuietPomoData?.validDate || ((value) => /^\d{4}-\d{2}-\d{2}$/.test(value));
      doc.counters[id] = {
        date: validDate(item.date) ? item.date : null, sessions: Math.floor(number(item.sessions)), focusSeconds: number(item.focusSeconds),
        savedAt: typeof item.savedAt === "string" ? item.savedAt : null, reason: Object.hasOwn(REASON_RANK, item.reason) ? item.reason : "import", u: number(item.u),
      };
    });
    const timer = raw.timer;
    if (isObject(timer) && MODES.includes(timer.mode)) {
      doc.timer = {
        mode: timer.mode, left: timer.left === null ? null : number(timer.left, 0, 86400), endsAt: timer.endsAt === null ? null : number(timer.endsAt),
        cycle: Math.floor(number(timer.cycle)), by: String(timer.by || "").slice(0, 80), device: String(timer.device || "").slice(0, 80),
        name: String(timer.name || "").slice(0, 40), at: number(timer.at), u: number(timer.u),
      };
    }
    return doc;
  }

  /* The single tie-breaker: newest wins, and equal timestamps resolve the same way on every device. */
  function newest(a, b) {
    if (!a || !b) return a || b || null;
    if (a.u !== b.u) return a.u > b.u ? a : b;
    if ((a.at || 0) !== (b.at || 0)) return (a.at || 0) > (b.at || 0) ? a : b;
    return canonical(a) >= canonical(b) ? a : b;
  }

  function mergeCounter(a, b) {
    if (!a || !b) return a || b;
    const recent = newest(a, b);
    const strong = REASON_RANK[a.reason] === REASON_RANK[b.reason] ? recent : REASON_RANK[a.reason] > REASON_RANK[b.reason] ? a : b;
    return {
      date: recent.date, sessions: Math.max(a.sessions, b.sessions), focusSeconds: Math.max(a.focusSeconds, b.focusSeconds),
      savedAt: strong.savedAt || recent.savedAt, reason: strong.reason, u: Math.max(a.u, b.u),
    };
  }

  function merge(a, b, now = Date.now()) {
    const doc = empty();
    const keys = (name) => new Set([...Object.keys(a[name]), ...Object.keys(b[name])]);
    const union = (items, gone, combine) => {
      keys(gone).forEach((id) => {
        const at = Math.max(a[gone][id] || 0, b[gone][id] || 0);
        if (now - at < TOMBSTONE_LIFE) doc[gone][id] = at;
      });
      keys(items).forEach((id) => {
        const item = combine(a[items][id], b[items][id]);
        if ((doc[gone][id] ?? -1) >= item.u) return;
        doc[items][id] = clone(item);
        delete doc[gone][id];
      });
    };
    union("tasks", "goneTasks", newest);
    union("counters", "goneCounters", mergeCounter);
    keys("settings").forEach((key) => { doc.settings[key] = clone(newest(a.settings[key], b.settings[key])); });
    doc.activeTask = clone(newest(a.activeTask, b.activeTask));
    doc.timer = clone(newest(a.timer, b.timer));
    return doc;
  }

  const isRunning = (timer) => Boolean(timer && timer.endsAt !== null);
  function isLive(timer, now, device) {
    if (!isRunning(timer)) return false;
    if (timer.device === device) return now - timer.at < LIVE_WINDOW_SAME_DEVICE;
    // A phone goes silent when another app opens, but its session keeps running until the end time.
    return now < timer.endsAt || now - timer.at < LIVE_WINDOW;
  }

  /* `me` = { by, device, name }: this tab, this browser, and its readable name.
   * options.following: the visible timer belongs to someone else, so it is not a local change.
   * options.runningSince: accounting timestamp of the local running timer.
   * options.defaults: settings that were never touched must not override real choices elsewhere. */
  function stamp(previous, state, me, { now = Date.now(), following = false, runningSince = now, defaults = null, timerAt = null } = {}) {
    const first = !previous;
    const old = previous || empty();
    const doc = clone(old);
    const time = (item) => first ? 1 : Math.max(now, (item?.u || 0) + 1);
    const different = (next, before) => !before || !same(next, Object.fromEntries(Object.entries(before).filter(([key]) => key !== "u")));

    let order = Math.max(0, ...state.tasks.map((task) => Number(task.order) || 0));
    const taskIds = new Set();
    state.tasks.forEach((task, index) => {
      if (!Number.isFinite(task.order)) task.order = first ? index + 1 : (order = Math.max(order + 1, now));
      taskIds.add(task.id);
      const packed = packTask(task);
      if (!different(packed, old.tasks[task.id])) return;
      doc.tasks[task.id] = { ...packed, u: Math.max(time(old.tasks[task.id]), (old.goneTasks[task.id] || 0) + 1) };
      delete doc.goneTasks[task.id];
    });
    Object.keys(old.tasks).forEach((id) => {
      if (taskIds.has(id)) return;
      delete doc.tasks[id];
      doc.goneTasks[id] = time(old.tasks[id]);
    });
    if ((state.activeTaskId || null) !== old.activeTask.v) doc.activeTask = { v: state.activeTaskId || null, u: time(old.activeTask) };

    Object.entries(state.settings).forEach(([key, value]) => {
      if (value === undefined || same(value, old.settings[key]?.v)) return;
      const untouched = first && defaults && same(value, defaults[key]);
      doc.settings[key] = { v: clone(value), u: untouched ? 0 : time(old.settings[key]) };
    });

    const counters = new Map();
    state.history.forEach((entry) => counters.set(counterKey(entry), {
      date: entry.date, sessions: entry.sessions, focusSeconds: entry.focusSeconds, savedAt: entry.savedAt || null, reason: Object.hasOwn(REASON_RANK, entry.reason) ? entry.reason : "import",
    }));
    if (state.stats.sessions > 0 || state.stats.focusSeconds > 0) {
      counters.set(state.stats.id, { date: state.stats.date, sessions: state.stats.sessions, focusSeconds: state.stats.focusSeconds, savedAt: null, reason: "active" });
    }
    counters.forEach((counter, key) => {
      if (!different(counter, old.counters[key])) return;
      doc.counters[key] = { ...counter, u: Math.max(time(old.counters[key]), (old.goneCounters[key] || 0) + 1) };
      delete doc.goneCounters[key];
    });
    Object.keys(old.counters).forEach((key) => {
      if (counters.has(key) || key === state.stats.id) return;
      delete doc.counters[key];
      doc.goneCounters[key] = time(old.counters[key]);
    });

    if (!following) {
      const full = Math.max(1, Number(state.settings[state.mode]) || 1) * 60;
      const idle = !state.isRunning && state.remainingSeconds >= full;
      const next = {
        mode: state.mode, left: state.isRunning || idle ? null : state.remainingSeconds,
        endsAt: state.isRunning ? runningSince + state.remainingSeconds * 1000 : null, cycle: state.cycleSessions,
      };
      const before = old.timer;
      const continued = before && isRunning(before) && state.isRunning && before.by === me.by && before.mode === next.mode &&
        before.cycle === next.cycle && Math.abs(before.endsAt - next.endsAt) < 2000;
      const unchanged = before && !state.isRunning && !isRunning(before) && before.mode === next.mode && before.left === next.left && before.cycle === next.cycle;
      if (continued) doc.timer.at = Math.max(before.at, runningSince);
      else if (!unchanged) {
        const pristine = first && idle && state.mode === "pomodoro" && !state.cycleSessions;
        doc.timer = { ...next, ...me, at: runningSince, u: pristine ? 0 : timerAt !== null && before ? Math.max(before.u + 1, timerAt) : time(before) };
      }
    }
    return doc;
  }

  // Counts a device's open counter as pending until something worth sending right away happens.
  function urgent(before, after) {
    const strip = (doc) => ({
      ...doc, timer: doc.timer && { ...doc.timer, at: 0 },
      counters: Object.fromEntries(Object.entries(doc.counters).map(([key, item]) => [key, { ...item, focusSeconds: item.reason === "active" ? 0 : item.focusSeconds, u: 0 }])),
    });
    return !before || !same(strip(before), strip(after));
  }

  /* What another device's timer looks like right now. If its end time passed without word from the
   * owner, it is shown as paused at the last second that owner confirmed, and nothing is counted. */
  function viewTimer(timer, now, device) {
    if (!isRunning(timer)) return { live: false, left: timer.left };
    if (isLive(timer, now, device)) return { live: true, left: Math.max(0, Math.ceil((timer.endsAt - now) / 1000)) };
    return { live: false, left: Math.max(1, Math.round((timer.endsAt - timer.at) / 1000)) };
  }

  /* Writes tasks, settings and counters into the state. The timer is applied by the caller. */
  function apply(state, doc, acceptSetting = () => true) {
    const known = new Map(state.tasks.map((task) => [task.id, task]));
    const tasks = Object.entries(doc.tasks)
      .sort(([idA, a], [idB, b]) => a.order - b.order || (idA < idB ? -1 : 1))
      .map(([id, item]) => {
        const { u, ...fields } = clone(item);
        const current = known.get(id);
        // Keep the same object while nothing changed: rendered rows hold a reference to it.
        return current && same(packTask(current), fields) ? current : { id, ...fields };
      });
    state.tasks = tasks;
    const active = tasks.find((task) => task.id === doc.activeTask.v && !task.completed);
    state.activeTaskId = active?.id || tasks.find((task) => !task.completed)?.id || null;

    Object.entries(doc.settings).forEach(([key, item]) => {
      if (key in state.settings && acceptSetting(key, item.v) && !same(state.settings[key], item.v)) state.settings[key] = clone(item.v);
    });

    const byKey = new Map(state.history.map((entry) => [counterKey(entry), entry]));
    const mine = doc.counters[state.stats.id];
    if (mine && REASON_RANK[mine.reason] > 0 || doc.goneCounters[state.stats.id]) {
      // Another device archived or removed today's counter: continue with a fresh one.
      state.stats = { id: globalThis.QuietPomoData.makeId(), date: state.stats.date, sessions: 0, focusSeconds: 0 };
    } else if (mine) {
      state.stats.sessions = Math.max(state.stats.sessions, mine.sessions);
      state.stats.focusSeconds = Math.max(state.stats.focusSeconds, mine.focusSeconds);
    }
    state.history = Object.entries(doc.counters).filter(([key]) => key !== state.stats.id).map(([key, item]) => {
      const current = byKey.get(key);
      const { u, ...fields } = item;
      return { ...(current || { id: key, sourceId: key }), ...fields };
    });
    return state;
  }

  globalThis.QuietPomoSync = { VERSION, HEARTBEAT, LIVE_WINDOW, empty, clean, merge, stamp, urgent, apply, viewTimer, isRunning, isLive, same };
})();
