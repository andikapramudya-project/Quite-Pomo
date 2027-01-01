/* Quiet Pomo — what the current alarm says and whether it was already announced.
 * Shared by the page and the service worker, which may both notice the end of a session:
 * the first to claim it rings, so nobody hears the same alarm twice. */
(() => {
  const CACHE = "quiet-pomo-alarm";
  const KEY = "alarm-record";
  const locked = (work) => navigator.locks ? navigator.locks.request("quiet-pomo-alarm-record", work) : work();
  const read = async () => (await (await caches.open(CACHE)).match(KEY))?.json() ?? null;
  const write = async (record) => (await caches.open(CACHE)).put(KEY, new Response(JSON.stringify(record)));

  globalThis.QuietPomoAlarm = {
    CACHE,
    read,
    // { endsAt, title, body } while a session runs, null once it is paused or stopped.
    set: (alarm) => locked(async () => {
      const old = await read();
      await write({ ...alarm, endsAt: alarm?.endsAt ?? null, announced: old?.announced ?? null, last: old?.last ?? null });
    }),
    claim: (endsAt, text) => locked(async () => {
      const record = await read();
      if (record?.announced && Math.abs(record.announced - endsAt) < 2000) return false;
      await write({ ...record, announced: endsAt, last: text || { title: record?.title, body: record?.body } });
      return true;
    }),
  };
})();
