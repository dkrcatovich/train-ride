// The online part of the home screen: sign in, start or join a game, the waiting room, my games.
// online.js talks to Firebase; game.js plays the game once it starts.
const OnlineHome = (() => {
  const $ = (id) => document.getElementById(id);
  const NAME = 'train-ride:name', JOIN = 'train-ride:join';
  const DAY = 24 * 3600 * 1000;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cleanName = (s) => s.replace(/[<>&"]/g, '').trim().slice(0, 12);
  const remember = (key, value) => { try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch { /* private mode */ } };
  const recall = (key) => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };

  let game;                 // functions lent by game.js
  let shown = false;
  let stopMine = null;      // stops live updates of the games list
  let stopGame = null;      // stops live updates of the open lobby
  let message = '';

  // ---------- the panel on the home screen ----------
  async function show(on) {
    if (on && shown && stopMine) return;       // already up and live
    shown = on;
    $('online').hidden = !on;
    $('start').hidden = on && !Online.user;
    $('name-row').hidden = !(on && Online.user);
    if (!on) { stopMine?.(); stopMine = null; return; }
    if (!Online.user) $('online').innerHTML = '<p>Connecting…</p>';
    try { await Online.load(); draw(); } catch (e) {
      console.warn('Online:', e.code || e);
      $('online').innerHTML = '<p>Can’t reach the game server. Check your connection.</p><button class="plain" id="retry">Try again</button>';
      $('retry').onclick = () => show(true);
    }
  }

  const say = (text) => { message = text; const el = $('online-msg'); if (el) el.textContent = text; };

  function draw() {
    if (!shown) return;
    const { user } = Online;
    $('start').hidden = !user;
    $('name-row').hidden = !user;
    if (!user) {
      stopMine?.(); stopMine = null;
      $('online').innerHTML = `<p>Sign in to play with friends, each on your own device.</p>
        <button class="big primary" id="google">Continue with Google</button>
        <p>Or get a sign-in link by email:</p>
        <form class="join-row" id="email-form"><input type="email" id="email" placeholder="you@example.com" autocomplete="email" aria-label="Email"><button>Send link</button></form>
        <p class="msg" id="online-msg" role="status">${esc(message)}</p>`;
      $('google').onclick = () => Online.google().catch((e) => say(e.code === 'auth/popup-blocked'
        ? 'The sign-in window was blocked. Try the email link instead.' : 'Sign-in didn’t finish. Try again or use the email link.'));
      $('email-form').onsubmit = async (e) => {
        e.preventDefault();
        const email = $('email').value.trim();
        if (!/^\S+@\S+\.\S+$/.test(email)) { say('Type your email address first.'); return; }
        try { await Online.sendEmailLink(email); say(`Link sent to ${email}. Open it on this device.`); }
        catch { say('Couldn’t send the link. Check the address and try again.'); }
      };
      return;
    }
    if (!$('my-name').value) $('my-name').value = recall(NAME) || cleanName((user.displayName || '').split(' ')[0]);
    $('online').innerHTML = `<p class="msg" id="online-msg" role="status">${esc(message)}</p>
      <h2>Join a game</h2>
      <form class="join-row" id="join-form"><input class="code" type="text" id="code" placeholder="CODE" maxlength="6" autocomplete="off" autocapitalize="characters" aria-label="Game code"><button>Join</button></form>
      <div id="my-games"></div>
      <p class="signed"><span>Signed in as ${esc(user.email)}</span><button class="link" id="sign-out">Sign out</button></p>`;
    $('join-form').onsubmit = (e) => { e.preventDefault(); join($('code').value); };
    $('sign-out').onclick = () => { stopMine?.(); stopMine = null; Online.signOut(); };
    stopMine ||= Online.watchMine(drawGames, (e) => { console.warn('Games:', e.code || e); stopMine = null; });
  }

  function drawGames(list) {
    if (!$('my-games')) return;
    const me = Online.user.uid;
    const age = (g) => Date.now() - (g.updated?.toMillis() ?? Date.now());
    // Tidy up: a finished game disappears from the list after 3 days, and its host's device deletes it after 14.
    list.filter((g) => g.status === 'over' && g.host === me && age(g) > 14 * DAY).forEach((g) => Online.remove(g.code).catch(() => {}));
    const games = list.filter((g) => !(g.status === 'over' && age(g) > 3 * DAY));
    const yours = (g) => g.status === 'playing' && g.turnUid === me;
    games.sort((x, y) => yours(y) - yours(x));
    $('my-games').innerHTML = games.length ? `<h2>Your games</h2><div class="games">${games.map((g) => {
      const others = g.names.filter((_, i) => g.uids[i] !== me).map(esc).join(', ');
      const status = g.status === 'lobby' ? `Waiting for players. Code ${g.code}` : g.status === 'over' ? 'Finished' : yours(g) ? 'Your turn'
        : `${esc(g.names[g.uids.indexOf(g.turnUid)])}’s turn`;
      return `<div class="game-row ${yours(g) ? 'mine' : ''}"><button class="go" data-open="${g.code}"><b>${others ? `With ${others}` : 'New game'}</b>${esc(BOARDS[g.map]?.name || '')}, ${status}</button>
        ${g.host === me ? `<button class="del" data-del="${g.code}" aria-label="Delete game ${g.code}">&times;</button>` : ''}</div>`;
    }).join('')}</div>` : '';
    $('my-games').querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => enter(b.dataset.open); });
    $('my-games').querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => confirmDelete(b.dataset.del); });
  }

  // ---------- small dialogs on the full-screen cover ----------
  function cover(html) {
    const el = $('cover');
    el.style.removeProperty('--livery');
    el.innerHTML = `<div class="cover-box">${html}</div>`;
    el.hidden = false;
    return el;
  }
  const uncover = () => { $('cover').hidden = true; };

  function confirmDelete(code) {
    cover(`<h2>Delete this game?</h2><p>It will be gone for everyone playing it.</p>
      <button class="big primary" id="yes">Delete game</button><button class="plain" id="no">Keep it</button>`);
    $('no').onclick = uncover;
    $('yes').onclick = () => { uncover(); Online.remove(code).catch(() => say('Couldn’t delete it. Try again.')); };
  }

  function myName() {
    const name = cleanName($('my-name').value);
    if (!name) { say('Type your name first, so the others know who you are.'); $('my-name').focus(); return null; }
    remember(NAME, name);
    return name;
  }

  // ---------- start, join, wait ----------
  async function create({ map, length }) {
    const name = myName();
    if (!name) return;
    $('start').disabled = true;
    say('');
    try { enter(await Online.create({ map, length, name })); } catch (e) {
      console.warn('Create:', e.code || e);
      say(Online.denied(e) ? 'Your email isn’t approved to start games yet. You can still join one with a code.' : 'Couldn’t start a game. Try again.');
    } finally { $('start').disabled = false; }
  }

  async function join(text, name = myName()) {
    const code = Online.cleanCode(text);
    if (!name) return;
    if (code.length !== 6) { say('A game code is 6 letters.'); return; }
    say('');
    try { await Online.join(code, name); enter(code); } catch (e) {
      console.warn('Join:', e.code || e);
      say(e.code === 'full' ? 'That game already has 4 players.'
        : Online.denied(e) ? 'No open game has that code. It may have started already.' : 'Couldn’t join. Check your connection and try again.');
    }
  }

  function leave() { stopGame?.(); stopGame = null; uncover(); }

  // Open a game I'm in: the waiting room first, then the map once it's dealt.
  function enter(code) {
    leave();
    stopMine?.(); stopMine = null;
    let opened = false;
    const back = (why) => { leave(); game.showHome(); say(why); };
    const stop = Online.watch(code, (doc) => {
      if (stopGame !== stop && !opened) return;
      if (!doc) { back('That game was deleted.'); return; }
      if (doc.status === 'lobby') { lobby(code, doc); return; }
      try {
        if (opened) { game.onShared(doc); return; }
        opened = true;
        stopGame = null;           // from here on game.js decides when to stop
        uncover();
        game.openShared(code, doc, stop);
      } catch (e) {
        console.warn('Shared game:', e);
        stop();
        back(e.message === 'different map' ? 'That game uses a different version of the map. Everyone should reload the page to update.' : 'That game couldn’t be opened.');
      }
    }, (e) => { console.warn('Watch:', e.code || e); back('Lost contact with that game. Open it again from the list.'); });
    stopGame = stop;
  }

  function lobby(code, doc) {
    const host = doc.host === Online.user.uid;
    const n = doc.uids.length;
    const link = `${location.origin}${location.pathname}${location.search}#join=${code}`;
    cover(`<h2>${host ? 'Invite your friends' : 'You’re in'}</h2>
      ${host ? '<p>Send them the link, or have them type this code under Online.</p>' : ''}
      <p class="code-big">${code}</p>
      ${host ? `<button class="plain" id="invite">${navigator.share ? 'Send the link' : 'Copy the link'}</button>` : ''}
      <p>${esc(BOARDS[doc.map].name)} map, ${doc.length === 'quick' ? 'quick' : 'full'} game. ${n} of up to ${Online.MAX_PLAYERS} players here.</p>
      <ul class="who-list">${doc.names.map((name, i) => `<li>${esc(name)}${doc.uids[i] === Online.user.uid ? ' (you)' : ''}</li>`).join('')}</ul>
      ${host ? `<button class="big primary" id="deal" ${n < 2 ? 'disabled' : ''}>${n < 2 ? 'Waiting for someone to join' : `Start with ${n} players`}</button>`
    : `<p><b>The game begins when ${esc(doc.names[0])} starts it.</b></p>`}
      <button class="plain" id="leave">Back to home</button>`);
    $('leave').onclick = () => { leave(); game.showHome(); };
    if (!host) return;
    $('invite').onclick = async () => {
      try {
        if (navigator.share) await navigator.share({ title: 'Train Ride', text: `Join my Train Ride game. Code: ${code}`, url: link });
        else { await navigator.clipboard.writeText(link); $('invite').textContent = 'Link copied'; }
      } catch (e) { if (e.name !== 'AbortError') $('invite').textContent = 'Couldn’t copy. Use the code above.'; }
    };
    $('deal').onclick = async () => {
      $('deal').disabled = true;
      const state = game.startingState(doc);
      try { await Online.send(code, { state: JSON.stringify(state), status: 'playing', turnUid: state.players[0].uid, move: doc.move + 1 }); }
      catch (e) {
        console.warn('Start:', e.code || e);
        if ($('deal')) { $('deal').disabled = false; $('deal').textContent = 'Couldn’t start. Try again'; }
      }
    };
  }

  // ---------- arriving by link ----------
  async function followInvite() {
    const code = recall(JOIN);
    if (!code || !Online.user) return;
    remember(JOIN, '');
    const doc = await Online.fetch(code).catch(() => null);
    if (doc?.uids.includes(Online.user.uid)) { enter(code); return; }
    if (!doc) { say('No open game has that code. It may have started already.'); return; }
    cover(`<h2>Join ${esc(doc.names[0])}’s game</h2><label class="name-row">Your name<input id="join-name" type="text" maxlength="12" value="${esc(cleanName($('my-name').value))}"></label>
      <p class="msg" id="join-msg"></p><button class="big primary" id="yes">Join</button><button class="plain" id="no">Not now</button>`);
    $('no').onclick = uncover;
    $('yes').onclick = () => {
      const name = cleanName($('join-name').value);
      if (!name) { $('join-msg').textContent = 'Type your name first.'; return; }
      $('my-name').value = name;
      remember(NAME, name);
      uncover();
      join(code, name);
    };
  }

  function readInvite() {
    const code = (location.hash.match(/^#join=([A-Za-z]{6})$/) || [])[1];
    if (!code) return false;
    remember(JOIN, code.toUpperCase());              // kept in case signing in by email reloads the page
    history.replaceState(null, '', location.pathname + location.search);
    return true;
  }
  const chooseOnline = () => { document.querySelector('[name=mode][value=online]').checked = true; };

  function init(lent) {
    game = lent;
    Online.onUser((user) => {
      message = '';
      if (!user && game.playing()) game.showHome();
      draw();
      if (user) followInvite();
    });
    if (readInvite() || Online.landedFromEmail) chooseOnline();
    window.addEventListener('hashchange', () => { if (readInvite()) { game.showHome(); chooseOnline(); show(true).then(followInvite); } });
    if (Online.landedFromEmail) finishEmail();
  }

  async function finishEmail(typed) {
    try {
      if (await Online.finishEmailLink(typed) !== 'need-email') return;
      cover(`<h2>Finish signing in</h2><p>Type the email address the link was sent to.</p>
        <input type="email" id="email-again" autocomplete="email" aria-label="Email"><button class="big primary" id="yes">Sign in</button><button class="plain" id="no">Cancel</button>`);
      $('no').onclick = uncover;
      $('yes').onclick = () => { const again = $('email-again').value.trim(); uncover(); finishEmail(again); };
    } catch (e) { console.warn('Email link:', e.code || e); say('That sign-in link didn’t work. It may be old or already used. Send a new one.'); }
  }

  return { init, show, create };
})();
