// Online play: a shared copy of the game in Firebase, so each player can use their own device.
//
// One game is one document, trainRide/{CODE}:
//   host, uids, names   who started it and who has joined (in joining order)
//   status              'lobby' (waiting for players), 'playing' or 'over'
//   turnUid             whose move it is
//   move                goes up by 1 with every move
//   state               the whole game from rules.js, as JSON text
// After each action the player whose turn it is writes the new state. Everyone else is
// "watching" the document, so Firebase sends them the change a moment later.
//
// Who may do what is enforced by firestore.rules on Firebase's side, not here, so the public
// key below is safe to publish. The library is about 1 MB, so it only loads for online play:
// `await import(...)` is like a lazy `import` inside a Python function.
const Online = (() => {
  const CONFIG = {
    apiKey: 'AIzaSyDhPra7AiCWpW4nGARvjHNjT5EcgOFS3p4',
    authDomain: 'dk-games-a342c.firebaseapp.com',
    projectId: 'dk-games-a342c',
    storageBucket: 'dk-games-a342c.firebasestorage.app',
    messagingSenderId: '327132332597',
    appId: '1:327132332597:web:bcb145f08601fe16bfe77c',
  };
  const EMAIL_FOR_LINK = 'train-ride:email-for-link';
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';      // no I or O, which look like 1 and 0
  const MAX_PLAYERS = 4;
  // For testing on your own machine with the Firebase emulator: add ?emu to the address.
  const EMU = ['localhost', '127.0.0.1'].includes(location.hostname) && /[?&]emu\b/.test(location.search);

  let fb = null, loading = null, user = null;
  let onUser = () => {};

  function load() {
    loading ||= (async () => {
      const [appMod, authMod, dbMod] = await Promise.all([
        import('./vendor/firebase/firebase-app.js'),
        import('./vendor/firebase/firebase-auth.js'),
        import('./vendor/firebase/firebase-firestore.js'),
      ]);
      const app = appMod.initializeApp(CONFIG);
      const auth = authMod.getAuth(app), db = dbMod.getFirestore(app);
      if (EMU) {
        authMod.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
        dbMod.connectFirestoreEmulator(db, '127.0.0.1', 8080);
      }
      fb = { ...authMod, ...dbMod, auth, db };
      // Resolves once Firebase knows whether someone is already signed in.
      await new Promise((ready) => fb.onAuthStateChanged(auth, (u) => { user = u; onUser(u); ready(); }));
    })().catch((e) => { loading = null; throw e; });    // offline? let the next try start over
    return loading;
  }

  const ref = (code) => fb.doc(fb.db, 'trainRide', code);
  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => LETTERS[n % LETTERS.length]).join('');
  const cleanCode = (text) => text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
  const denied = (e) => e.code === 'permission-denied';

  return {
    load, cleanCode, MAX_PLAYERS, denied,
    get user() { return user; },
    onUser(f) { onUser = f; },

    // ---------- signing in ----------
    landedFromEmail: /[?&]mode=signIn/.test(location.search) && /oobCode=/.test(location.search),
    async google() {
      await load();
      await fb.signInWithPopup(fb.auth, new fb.GoogleAuthProvider());
    },
    async sendEmailLink(email) {
      await load();
      await fb.sendSignInLinkToEmail(fb.auth, email, { url: location.origin + location.pathname, handleCodeInApp: true });
      localStorage.setItem(EMAIL_FOR_LINK, email);
    },
    // Firebase asks for the address again if the link was opened on a different device.
    async finishEmailLink(typed) {
      await load();
      const email = typed || localStorage.getItem(EMAIL_FOR_LINK);
      if (!email) return 'need-email';
      await fb.signInWithEmailLink(fb.auth, email, location.href);
      localStorage.removeItem(EMAIL_FOR_LINK);
      history.replaceState(null, '', location.pathname);
      return 'ok';
    },
    async signOut() { await fb.signOut(fb.auth); },
    async testSignIn(id) {
      if (!EMU) return;
      await load();
      const claims = JSON.stringify({ sub: id, email: `${id}@example.com`, email_verified: true });
      await fb.signInWithCredential(fb.auth, fb.GoogleAuthProvider.credential(claims));
    },

    // ---------- games ----------
    async create({ map, length, name }) {
      for (let tries = 0; ; tries++) {
        const code = newCode();
        try {
          await fb.setDoc(ref(code), {
            host: user.uid, uids: [user.uid], names: [name], map, length,
            status: 'lobby', turnUid: '', move: 0, state: '',
            created: fb.serverTimestamp(), updated: fb.serverTimestamp(),
          });
          return code;
        } catch (e) { if (tries >= 1 || !denied(e)) throw e; }   // code already in use: try another
      }
    },

    // Adds you to the game, or does nothing if you're already in it.
    async join(code, name) {
      await fb.runTransaction(fb.db, async (tx) => {
        const snap = await tx.get(ref(code));
        if (!snap.exists()) throw Object.assign(new Error('no such game'), { code: 'permission-denied' });
        const g = snap.data();
        if (g.uids.includes(user.uid)) return;
        if (g.uids.length >= MAX_PLAYERS) throw Object.assign(new Error('full'), { code: 'full' });
        tx.update(ref(code), { uids: [...g.uids, user.uid], names: [...g.names, name], updated: fb.serverTimestamp() });
      });
    },

    // Calls back with the game now and again after every change. Returns a function that stops it.
    watch(code, onGame, onError) {
      return fb.onSnapshot(ref(code), (snap) => {
        if (snap.metadata.hasPendingWrites) return;     // our own move, not yet confirmed
        if (snap.metadata.fromCache && !snap.exists()) return;
        onGame(snap.exists() ? snap.data() : null);
      }, onError);
    },
    async fetch(code) {
      const snap = await fb.getDocFromServer(ref(code));
      return snap.exists() ? snap.data() : null;
    },

    // Write the state after an action. The rules refuse it unless it's our turn and `move` is the next number.
    async send(code, { state, status, turnUid, move }) {
      await fb.updateDoc(ref(code), { state, status, turnUid, move, updated: fb.serverTimestamp() });
    },
    async remove(code) { await fb.deleteDoc(ref(code)); },

    // Every game I'm in, kept up to date while the home screen is open.
    watchMine(onGames, onError) {
      const q = fb.query(fb.collection(fb.db, 'trainRide'), fb.where('uids', 'array-contains', user.uid), fb.limit(30));
      return fb.onSnapshot(q, (snap) => onGames(snap.docs.map((d) => ({ code: d.id, ...d.data() }))
        .sort((x, y) => (y.updated?.toMillis() ?? Date.now()) - (x.updated?.toMillis() ?? Date.now()))), onError);
    },
  };
})();
