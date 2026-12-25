/* Quiet Pomo — account sign-in and cloud copy (Firebase Authentication + Cloud Firestore).
 * The app stays local-first: localStorage remains the working copy, and this file only
 * exchanges the replica document from sync-core.js. The SDK is downloaded when someone signs in. */
(() => {
  const Sync = globalThis.QuietPomoSync;
  const SDK = "https://www.gstatic.com/firebasejs/13.5.1";
  const config = globalThis.QUIET_POMO_FIREBASE;
  const available = Boolean(config?.apiKey && config?.projectId && /^(https?:)$/.test(location.protocol));
  const PUSH_DELAY = 1200;
  const RETRY_DELAY = 30000;
  const MAX_SIZE = 900000;
  const PROVIDER_NAMES = { google: "Google", github: "GitHub" };

  let handlers = null;
  let sdkPromise = null;
  let popupReady = null;
  let heldWindow = null;
  let user = null;
  let unsubscribe = null;
  let pushTimer = null;
  let retryTimer = null;
  let pushing = null;
  let pushAgain = false;
  let lastPushAt = 0;
  // phase: out · loading · syncing · synced · offline · error
  const status = { phase: "out", message: "", syncedAt: null, user: null };

  function report(phase, message = "") {
    status.phase = phase;
    status.message = message;
    status.user = user && {
      name: user.displayName || user.email || "Akun saya", email: user.email || "",
      providers: user.providerData.map((item) => item.providerId.replace(".com", "")),
    };
    handlers?.onStatus({ ...status });
  }

  /* Browsers only allow a new window within a few seconds of the click. If the window is refused
   * anyway (slow connection, blocker extension), its address is offered as an ordinary link. The
   * stand-in keeps Firebase waiting for the answer that the linked tab sends back. */
  function makeResolver(auth, keep) {
    return class extends auth.browserPopupRedirectResolver {
      constructor() { super(); keep(this); }
      async _openPopup(...details) {
        const open = window.open;
        window.open = (url, ...rest) => {
          const opened = open.call(window, url, ...rest);
          if (opened) return opened;
          heldWindow = { closed: false, focus() {}, close() { this.closed = true; handlers.onPopupHeld(""); } };
          handlers.onPopupHeld(String(url));
          return heldWindow;
        };
        try { return await super._openPopup(...details); }
        finally { window.open = open; }
      }
    };
  }

  function loadSdk() {
    sdkPromise ||= (async () => {
      const [app, auth, store] = await Promise.all(["app", "auth", "firestore"].map((name) => import(`${SDK}/firebase-${name}.js`)));
      const { emulator, ...options } = config;
      const instance = app.initializeApp(options);
      let resolver = null;
      const authInstance = auth.initializeAuth(instance, {
        persistence: [auth.indexedDBLocalPersistence, auth.browserLocalPersistence, auth.browserSessionPersistence],
        popupRedirectResolver: makeResolver(auth, (created) => { resolver = created; }),
      });
      authInstance.languageCode = "id";
      const db = store.getFirestore(instance);
      if (emulator) { // Automated tests only.
        auth.connectAuthEmulator(authInstance, `http://127.0.0.1:${emulator.auth}`, { disableWarnings: true });
        store.connectFirestoreEmulator(db, "127.0.0.1", emulator.firestore);
      }
      auth.onAuthStateChanged(authInstance, (next) => { handleUser(next).catch(() => fail(new Error("sign-in"))); });
      return { auth, authInstance, store, db, resolver };
    })().catch((error) => { sdkPromise = null; throw error; });
    return sdkPromise;
  }

  function stopListening() {
    unsubscribe?.();
    unsubscribe = null;
    clearTimeout(pushTimer);
    clearTimeout(retryTimer);
    pushTimer = retryTimer = null;
  }

  async function handleUser(next) {
    if (user && next && user.uid === next.uid) { user = next; report(status.phase, status.message); return; }
    stopListening();
    user = null;
    if (!next) { handlers.onSignedOut(); report("out"); return; }
    if (!(await handlers.acceptAccount(next.uid))) {
      const { auth, authInstance } = await loadSdk();
      await auth.signOut(authInstance);
      return;
    }
    user = next;
    report("syncing");
    await push();
    listen();
  }

  function readRemote(snapshot) {
    if (!snapshot.exists()) return Sync.empty();
    const { v, data } = snapshot.data();
    if (v > Sync.VERSION) throw Object.assign(new Error("newer"), { code: "app/newer-version" });
    return Sync.clean(JSON.parse(data)); // Unreadable data throws and is never overwritten.
  }

  async function listen() {
    if (!user || unsubscribe) return;
    const { store, db } = await loadSdk();
    if (!user || unsubscribe) return;
    unsubscribe = store.onSnapshot(store.doc(db, "users", user.uid), (snapshot) => {
      if (snapshot.metadata.fromCache) return;
      try {
        const remote = readRemote(snapshot);
        handlers.ingest(remote);
        if (Sync.urgent(remote, Sync.merge(remote, handlers.getDoc()))) schedule(PUSH_DELAY);
        else if (status.phase === "offline") { status.syncedAt = Date.now(); report("synced"); }
      } catch (error) { fail(error); }
    }, (error) => { unsubscribe = null; fail(error); });
  }

  function schedule(delay) {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { pushTimer = null; push(); }, delay);
  }

  /* Read, merge and write in one transaction, so two devices saving together lose nothing. */
  function push() {
    if (!user) return Promise.resolve(false);
    if (pushing) { pushAgain = true; return pushing; }
    clearTimeout(pushTimer);
    clearTimeout(retryTimer);
    pushTimer = null;
    if (navigator.onLine === false) { fail({ code: "unavailable" }); return Promise.resolve(false); }
    const uid = user.uid;
    pushing = (async () => {
      const { store, db } = await loadSdk();
      report("syncing");
      const reference = store.doc(db, "users", uid);
      const merged = await store.runTransaction(db, async (transaction) => {
        const remote = readRemote(await transaction.get(reference));
        const next = Sync.merge(remote, handlers.getDoc());
        if (!Sync.same(remote, next)) {
          const data = JSON.stringify(next);
          if (new Blob([data]).size > MAX_SIZE) throw Object.assign(new Error("size"), { code: "app/too-large" });
          transaction.set(reference, { v: Sync.VERSION, data, updatedAt: store.serverTimestamp() });
        }
        return next;
      });
      if (user?.uid !== uid) return false;
      lastPushAt = Date.now();
      handlers.ingest(merged);
      status.syncedAt = Date.now();
      report("synced");
      return true;
    })().catch((error) => { if (user?.uid === uid) fail(error); return false; }).finally(() => {
      pushing = null;
      if (pushAgain && user) { pushAgain = false; schedule(PUSH_DELAY); }
      pushAgain = false;
    });
    return pushing;
  }

  function fail(error) {
    const code = String(error?.code || "").replace(/^(auth|firestore)\//, "");
    const permanent = {
      "permission-denied": "Akses ke data akun ditolak. Coba keluar lalu masuk lagi.",
      "resource-exhausted": "Kuota harian sinkronisasi habis. Data tetap aman di perangkat ini.",
      "app/newer-version": "Akunmu memakai versi Quiet Pomo yang lebih baru. Muat ulang halaman ini.",
      "app/too-large": "Data terlalu besar untuk disinkronkan. Hapus sebagian arsip lama.",
    }[code];
    report(permanent ? "error" : "offline", permanent || "");
    clearTimeout(retryTimer);
    if (user && code !== "app/newer-version") retryTimer = setTimeout(() => { push().then((done) => done && listen()); }, permanent ? RETRY_DELAY * 10 : RETRY_DELAY);
  }

  function signInError(error, provider) {
    const name = PROVIDER_NAMES[provider];
    const other = PROVIDER_NAMES[provider === "google" ? "github" : "google"];
    return {
      "auth/popup-closed-by-user": "",
      "auth/cancelled-popup-request": "",
      "auth/popup-blocked": "Jendela masuk diblokir browser. Izinkan pop-up untuk situs ini, lalu coba lagi.",
      "auth/unauthorized-domain": "Alamat situs ini belum diizinkan di Firebase (Authentication → Settings → Authorized domains).",
      "auth/operation-not-allowed": `Masuk dengan ${name} belum diaktifkan di Firebase.`,
      "auth/account-exists-with-different-credential": `Email ini sudah terdaftar lewat ${other}. Masuk dengan ${other}, lalu hubungkan ${name} dari menu Akun.`,
      "auth/credential-already-in-use": `Akun ${name} itu sudah dipakai untuk data Quiet Pomo yang lain.`,
      "auth/provider-already-linked": `${name} sudah terhubung.`,
    }[error?.code] ?? "Belum bisa terhubung. Periksa koneksi internet, lalu coba lagi.";
  }

  /* On computers Firebase loads Google's helper only after the click, which can use up the time the
   * browser allows for opening a window. Load it while the panel opens instead. */
  function preparePopup() {
    popupReady ||= loadSdk().then(({ resolver, authInstance }) => resolver._initialize(authInstance)).catch(() => { popupReady = null; });
    return popupReady;
  }

  function dropHeldWindow() {
    heldWindow?.close();
    heldWindow = null;
  }

  // Resolves to "" when it worked or was cancelled, otherwise to a message for the user.
  async function withProvider(provider, linking) {
    dropHeldWindow();
    try {
      const { auth, authInstance } = await loadSdk();
      const instance = provider === "google" ? new auth.GoogleAuthProvider() : new auth.GithubAuthProvider();
      if (provider === "google") instance.setCustomParameters({ prompt: "select_account" });
      if (linking) {
        await auth.linkWithPopup(authInstance.currentUser, instance);
        user = authInstance.currentUser;
        report(status.phase, status.message);
      } else await auth.signInWithPopup(authInstance, instance);
      return "";
    } catch (error) { return signInError(error, provider); }
  }

  globalThis.QuietPomoCloud = {
    available,
    start(options, resume) {
      handlers = options;
      if (!available) return;
      if (resume) { report("loading"); loadSdk().catch(() => fail({ code: "unavailable" })); }
      window.addEventListener("online", () => { (sdkPromise ? push() : resume ? loadSdk() : Promise.resolve()).then(listen).catch(() => {}); });
      window.addEventListener("offline", () => { if (user) fail({ code: "unavailable" }); });
      document.addEventListener("visibilitychange", () => { if (user && (document.hidden ? pushTimer : true)) push(); });
    },
    prepare: () => { dropHeldWindow(); return available ? preparePopup() : Promise.resolve(); },
    localChange(urgent) {
      if (!user) return;
      if (urgent) schedule(PUSH_DELAY);
      else if (!pushTimer && !pushing && Date.now() - lastPushAt > Sync.HEARTBEAT) push();
    },
    flush: () => { if (user) push(); },
    syncNow: () => push(),
    signedIn: () => Boolean(user),
    signIn: (provider) => withProvider(provider, false),
    link: (provider) => withProvider(provider, true),
    async signOut() {
      await push();
      const { auth, authInstance } = await loadSdk();
      await auth.signOut(authInstance);
    },
  };
})();
