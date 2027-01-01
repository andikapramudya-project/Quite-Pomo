/* Quiet Pomo — alarms that arrive while the page is frozen or closed.
 * Phones stop a page soon after another app opens, so nothing inside it can ring on time. When a
 * session starts, this file asks api/alarm to send a Web Push at the end; pausing withdraws it.
 * The push carries no text: the service worker reads that from alarm-record.js. */
(() => {
  const Alarm = globalThis.QuietPomoAlarm;
  const SITE = "https://quite-pomo.vercel.app";
  // Copies of the site without functions (GitHub Pages, Netlify) use the one on Vercel.
  const API = `${location.hostname.endsWith(".vercel.app") ? "" : SITE}/api/alarm`;
  const KEYS = "quiet-pomo-push-keys";
  const PENDING = "quiet-pomo-push-pending"; // { id, endsAt } of the push that is waiting on the server.
  const RETRY = 30000;

  const supported = window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "caches" in window;
  let onStatus = () => {};
  let status = supported ? "unknown" : "unsupported"; // unknown · ready · failed · unsupported
  let generation = 0;
  let chain = Promise.resolve();
  let retryTimer = null;

  const report = (next) => { if (status !== next) { status = next; onStatus(); } };
  const load = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const store = (key, value) => { try { value ? localStorage.setItem(key, JSON.stringify(value)) : localStorage.removeItem(key); } catch { /* Only costs a repeated request. */ } };
  const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const encode = (value) => base64url(new TextEncoder().encode(JSON.stringify(value)));
  const allowed = () => supported && Notification.permission === "granted";

  // Every browser has its own key pair, so the server needs no secret and cannot push by itself.
  async function keys() {
    const curve = { name: "ECDSA", namedCurve: "P-256" };
    let saved = load(KEYS);
    if (!saved?.jwk || !saved.publicKey) {
      const pair = await crypto.subtle.generateKey(curve, true, ["sign", "verify"]);
      saved = { jwk: await crypto.subtle.exportKey("jwk", pair.privateKey), publicKey: base64url(await crypto.subtle.exportKey("raw", pair.publicKey)) };
      store(KEYS, saved);
    }
    return { publicKey: saved.publicKey, privateKey: await crypto.subtle.importKey("jwk", saved.jwk, curve, false, ["sign"]) };
  }

  async function subscribe(publicKey) {
    const { pushManager } = await navigator.serviceWorker.ready;
    const current = await pushManager.getSubscription();
    if (current) {
      const key = current.options?.applicationServerKey;
      if (key && base64url(key) === publicKey) return current;
      await current.unsubscribe(); // Made with a key this browser no longer has.
    }
    return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
  }

  async function authorization(endpoint, { publicKey, privateKey }, lifetime) {
    const claims = { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + lifetime, sub: SITE };
    const unsigned = `${encode({ typ: "JWT", alg: "ES256" })}.${encode(claims)}`;
    const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, new TextEncoder().encode(unsigned));
    return `vapid t=${unsigned}.${base64url(signature)}, k=${publicKey}`;
  }

  async function call(method, body) {
    const response = await fetch(API, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw Object.assign(new Error(`alarm ${response.status}`), { permanent: response.status < 500 && response.status !== 429 });
  }

  async function withdraw() {
    const pending = load(PENDING);
    store(PENDING, null);
    if (pending && pending.endsAt > Date.now()) await call("DELETE", { id: pending.id }).catch(() => {});
  }

  async function arm(alarm) {
    await Alarm.set(alarm);
    const pending = load(PENDING);
    if (pending && Math.abs(pending.endsAt - alarm.endsAt) < 2000) return; // Already waiting, e.g. after a reload.
    await withdraw();
    const pair = await keys();
    const { endpoint } = await subscribe(pair.publicKey);
    const delay = Math.max(0, Math.ceil((alarm.endsAt - Date.now()) / 1000));
    const id = crypto.randomUUID();
    const request = { id, endpoint, authorization: await authorization(endpoint, pair, delay + 3600), delay };
    store(PENDING, { id, endsAt: alarm.endsAt });
    try { await call("POST", request); } catch (error) { store(PENDING, null); throw error; }
  }

  function enqueue(work) {
    clearTimeout(retryTimer);
    const mine = ++generation;
    chain = chain.then(() => mine === generation ? work(mine) : undefined).catch(() => {});
    return chain;
  }

  function schedule(alarm) {
    if (!allowed()) return chain;
    return enqueue(async (mine) => {
      try {
        await arm(alarm);
        report("ready");
      } catch (error) {
        report("failed");
        if (!error?.permanent && mine === generation && alarm.endsAt - Date.now() > RETRY) retryTimer = setTimeout(() => schedule(alarm), RETRY);
      }
    });
  }

  globalThis.QuietPomoPush = {
    schedule,
    cancel: () => supported ? enqueue(async () => { await Alarm.set(null); await withdraw(); }) : chain,
    status: () => status,
    watch(listener) { onStatus = listener; },
  };
})();
