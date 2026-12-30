// The game screen: turns, taps, pop-up panels, saving. The rules themselves live in rules.js.
(() => {
  const $ = (id) => document.getElementById(id);
  const SAVE = 'train-ride:game', STATS = 'train-ride:stats', SETUP = 'train-ride:setup';
  const LIVERIES = [['Pink', '#d3246f'], ['Teal', '#0b8c8a'], ['Brown', '#7c4a24'], ['Lime', '#8db600']];
  const BOTS = ['Casey', 'Rosie', 'Walt'];
  const cityName = (code) => BOARD.cities[code].name;
  const routeName = (r) => `${cityName(r.a)} to ${cityName(r.b)}`;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

  let state = null;
  let viewer = 0;          // whose cards are on screen
  let busy = false;        // true while something is animating or a computer is playing
  let gameNo = 0;          // goes up with each new game, so leftovers of an old one stop
  let focus = null;        // ticket the player tapped, shown on the map
  let picked = new Set();  // tickets ticked in the choosing panel
  let finaleShown = false;
  let online = null;       // for an online game: { code, me, move, waiting, slow, stop }
  let views = [];          // pass and play: where each player left the map
  let panelRoute = null;   // route whose panel is open

  const load = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const store = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } };
  // Is player i someone using this device? (Online, that's only me.)
  const human = (i) => (online ? i === online.me : !state.players[i].ai);
  const isMe = (i) => state.players[i].name === 'You';
  const myTurn = () => !busy && state.phase !== 'over' && state.turn === viewer && human(state.turn);

  // ---------- home ----------
  function showHome() {
    gameNo++;
    online?.stop();
    online = null;
    document.title = 'Train Ride';
    $('game').hidden = true; $('cover').hidden = true; $('home').hidden = false;
    const saved = load(SAVE);
    $('continue').hidden = !(saved && saved.version === 1 && saved.phase !== 'over' && sameMap(saved));
    showRecord();
  }
  // If a map has been redrawn since a game was saved, its routes no longer line up, so it can't be resumed.
  // (The first saves had no `rev`; those on the USA map are still fine.)
  const sameMap = (saved) => (saved.rev ? saved.rev === BOARDS[saved.map].rev : (saved.map || 'usa') === 'usa');
  const setup = () => Object.fromEntries(new FormData($('setup')));
  const statsKey = (map, level, count, length) => `${map && map !== 'usa' ? `${map}-` : ''}${level}-${count}-${length}`;
  function showRecord() {
    const s = setup();
    document.querySelector('[data-name=level]').hidden = s.mode !== 'ai';
    document.querySelector('[data-name=count]').hidden = s.mode === 'online';
    $('start').textContent = s.mode === 'online' ? 'Start an online game' : 'New game';
    OnlineHome.show(s.mode === 'online');
    const r = (load(STATS) || {})[statsKey(s.map, s.level, s.count, s.length)];
    $('record').textContent = s.mode === 'ai' && r ? `Won ${r.wins} of ${r.games}. Best score ${r.best}.` : '';
  }

  function newGame() {
    const s = setup();
    store(SETUP, s);
    if (s.mode === 'online') { OnlineHome.create(s); return; }
    const count = +s.count;
    const players = Array.from({ length: count }, (_, i) => {
      const [name, color] = LIVERIES[i];
      if (s.mode === 'pass') return { name, color, ai: null };
      return i ? { name: BOTS[i - 1], color, ai: s.level } : { name: 'You', color, ai: null };
    });
    if (s.mode === 'ai') players.unshift(...players.splice(Math.floor(Math.random() * count)));   // random seat order
    useBoard(s.map);
    open(Rules.newGame(players, s.length, s.map));
  }

  function open(newState) {
    gameNo++;
    state = newState;
    useBoard(state.map || 'usa');            // games saved before Michigan existed have no map
    busy = false; focus = null; finaleShown = false;
    picked = new Set();
    views = [];
    hurry = null; skipped = false;
    state.log ||= [];                        // saved before moves were written down
    viewer = online ? online.me : Math.max(0, state.players.findIndex((p) => !p.ai));
    $('home').hidden = true; $('game').hidden = false;
    MapView.init($('map'), tapRoute);
    closeSheet();
    MapView.sync(state, false);
    if (state.firstPick) MapView.whole();
    else MapView.comfortable(myCities());
    if (online && !state.firstPick && news().length && state.phase !== 'over') { recap(news()).then(() => { if (state === newState) next(); }); return; }
    next();
  }
  // ---------- online games ----------
  // Turn the shared document into a game this screen can show.
  function readShared(doc) {
    useBoard(doc.map);
    const s = Rules.fromText(doc.state);
    s.players.forEach((p, i) => {
      const seat = doc.uids.indexOf(p.uid);
      p.name = p.uid === Online.user.uid ? 'You' : String(doc.names[seat]).replace(/[<>&"]/g, '').slice(0, 12);
      p.color = LIVERIES[i][1];
    });
    return s;
  }

  // The host deals: random seat order, then the usual new game.
  function startingState(doc) {
    useBoard(doc.map);
    const seats = [...doc.uids].sort(() => Math.random() - 0.5);
    return Rules.newGame(seats.map((uid) => ({ uid, ai: null })), doc.length, doc.map);
  }

  // First look at an online game. `stop` ends the live updates; OnlineHome owns those.
  function openShared(code, doc, stop) {
    const s = readShared(doc);
    online = { code, move: doc.move, me: s.players.findIndex((p) => p.uid === Online.user.uid), waiting: null, slow: false, stop };
    open(s);
  }

  // Someone moved on another device.
  function onShared(doc) {
    if (doc.move <= online.move) return;
    const update = { move: doc.move, state: readShared(doc) };
    if (busy) online.waiting = update;         // finish the current animation first
    else takeRemote(update);
  }

  async function takeRemote(update) {
    const game = gameNo;
    online.waiting = null;
    busy = true;
    const seen = state.log.at(-1)?.n || 0;
    state = update.state;
    online.move = update.move;
    const fresh = state.log.filter((e) => e.n > seen && e.who !== online.me);
    const open = panelRoute;
    const built = new Set(fresh.filter((e) => e.do === 'claim').map((e) => e.route));
    MapView.sync({ ...state, owner: state.owner.map((o, id) => (built.has(id) ? null : o)) }, false);
    renderPlayers();
    for (const e of fresh) {
      await playback(e);
      if (game !== gameNo) return;
    }
    render(true);
    if (fresh.length) announceEnd(fresh.at(-1).who);
    busy = false;
    await next();
    if (open && panelRoute === open && game === gameNo) routePanel(open);    // it may be buildable now
  }

  // Send what I just did to the other devices.
  function share() {
    if (!online) return;
    const mine = online;
    const over = state.phase === 'over';
    const move = ++mine.move;
    const text = JSON.stringify(state);
    mine.latest = text;
    const slow = setTimeout(() => { mine.slow = true; if (online === mine) $('status').innerHTML = statusText(); }, 4000);
    Online.send(mine.code, { state: text, status: over ? 'over' : 'playing', turnUid: over ? '' : state.players[state.turn].uid, move })
      .catch(async (e) => {
        console.warn('Online move:', e.code || e);
        if (online !== mine) return;
        // Two ways to get here. The move arrived but the connection dropped before we heard back, so
        // the repeat was refused: nothing to fix. Or the shared copy has moved on without us, for
        // example in another tab: go back to what's there.
        const doc = await Online.fetch(mine.code).catch(() => null);
        if (online !== mine) return;
        if (!doc) { showHome(); return; }
        if (doc.move === mine.move && doc.state === mine.latest) return;
        openShared(mine.code, doc, mine.stop);
        if (doc.move <= move) toast('That move didn\u2019t go through, so the game was reloaded.', '#f0b43c', 5000);
      })
      .finally(() => {
        clearTimeout(slow);
        if (mine.slow) { mine.slow = false; if (online === mine) $('status').innerHTML = statusText(); }
      });
  }

  const myCities = () => state.players[viewer].tickets.flatMap((id) => [BOARD.tickets[id].a, BOARD.tickets[id].b]);

  // ---------- the turn loop ----------
  async function next() {
    const game = gameNo;
    if (online?.waiting) { takeRemote(online.waiting); return; }     // a move came in during an animation
    if (state.phase === 'over') { finale(); return; }
    if (online) {
      document.title = state.turn === online.me ? 'Your turn! Train Ride' : 'Train Ride';
      if (state.turn !== online.me) { busy = false; render(); return; }   // someone else plays now, on their device
    } else store(SAVE, state);
    if (human(state.turn)) {
      busy = false;
      const changed = viewer !== state.turn;
      if (changed) {                           // the next player gets the map the way they left it
        views[viewer] = MapView.getView();
        viewer = state.turn;
        focus = null;
      }
      const people = state.players.filter((_, i) => human(i)).length;
      if (people > 1 && state.phase !== 'second') {
        await handoff();
        if (game !== gameNo) return;
        if (changed && views[viewer]) MapView.setView(views[viewer]);
        else if (changed && !state.firstPick) MapView.comfortable(myCities());
        if (!state.firstPick && state.phase === 'play' && news().length) await recap(news());
      }
      if (game !== gameNo) return;
      render();
      if (state.phase === 'tickets') chooseTickets();
      return;
    }
    busy = true;
    render();
    const bot = state.players[state.turn];
    if (!state.firstPick) await sleep(300);
    if (game !== gameNo) return;
    const who = state.turn;
    const move = AI.decide(state);
    const last = state.log.at(-1)?.n || 0;
    AI.act(state, move);
    const entry = state.log.at(-1);
    renderPlayers();
    if (entry && entry.n > last) await playback(entry, 0.6);
    if (game !== gameNo) return;
    render(true);
    announceEnd(who);
    next();
  }

  // ---------- showing what other players did ----------
  let hurry = null;         // while something is being shown: call this to skip the rest
  let skipped = false;
  const pause = (ms) => (skipped ? Promise.resolve() : new Promise((done) => {
    const timer = setTimeout(done, ms);
    hurry = () => { skipped = true; clearTimeout(timer); done(); };
  }));

  // Act out one entry of state.log. `pace` stretches or shortens the pauses.
  async function playback(entry, pace = 1) {
    const p = state.players[entry.who];
    const box = document.querySelector(`[data-player="${entry.who}"]`);
    if (entry.do === 'claim') {
      const route = BOARD.routes[entry.route];
      MapView.reveal(entry.route);
      toast(`${p.name} built ${routeName(route)}.`, p.color, 2600);
      MapView.build(entry.route, p.color, !skipped);
      MapView.mark('news', new Set([entry.route]));
      await pause((route.len * 110 + 1100) * pace);
      MapView.mark('news', new Set());
    } else if (entry.do === 'card') {
      renderMarket(entry.market);
      const from = document.querySelector(`[data-slot="${entry.slot}"]`);
      const { card } = entry;                    // unknown if it came from the pile
      toast(card ? `${p.name} took ${card === 'wild' ? 'an engine' : `${card === 'orange' ? 'an' : 'a'} ${Art.COLORS[card].name.toLowerCase()} car`}.` : `${p.name} drew from the pile.`, p.color, 2600);
      from.classList.add('picked');
      await pause(480 * pace);
      if (!skipped) fly(card ? cardFace(card) : '<span class="card back"></span>', from.getBoundingClientRect(), box.getBoundingClientRect(), 620 * pace);
      from.classList.remove('picked');
      await pause(620 * pace);
      box.classList.add('got');
      await pause(260 * pace);
      box.classList.remove('got');
    } else if (entry.do === 'tickets') {
      toast(`${p.name} drew tickets and kept ${entry.kept}.`, p.color, 2600);
      if (!skipped) fly('<span class="card back tix"><b>Tickets</b></span>', $('more-tickets').getBoundingClientRect(), box.getBoundingClientRect(), 700 * pace);
      await pause(1300 * pace);
    } else {
      toast(`${p.name} passed.`, p.color);
      await pause(900 * pace);
    }
  }

  // Replay several actions, starting from how the map looked before them.
  async function recap(entries, resume = MapView.getView()) {
    const game = gameNo;
    const built = new Set(entries.filter((e) => e.do === 'claim').map((e) => e.route));
    busy = true;
    skipped = false;
    closeSheet();
    render();
    MapView.sync({ ...state, owner: state.owner.map((o, id) => (built.has(id) ? null : o)) }, false);
    $('status').innerHTML = 'Since your last turn <button data-status="skip">Skip</button>';
    await pause(350);
    for (const e of entries) {
      if (game !== gameNo) return;
      if (!skipped) await playback(e);
    }
    if (game !== gameNo) return;
    if (skipped) $('toast').classList.remove('show');
    hurry = null; skipped = false; busy = false;
    MapView.setView(resume);
    render();
  }
  const news = () => Rules.newsFor(state, viewer);
  async function replay() {
    if (!myTurn() || state.phase !== 'play' || !news().length) return;
    await recap(news());
  }

  function announceEnd(who) {
    if (state.turnsLeft === state.players.length) {
      const p = state.players[who];
      toast(`${isMe(who) ? 'You are' : `${p.name} is`} almost out of trains. Everyone gets one last turn.`, p.color, 5000);
    }
  }

  // After something the player did: draw it, celebrate finished tickets, carry on.
  async function afterMove(before) {
    const game = gameNo;
    const who = viewer;
    busy = true;
    closeSheet();
    render(true);
    const done = state.players[who].tickets.filter((id) => !before.has(id) && Rules.isDone(state, who, id));
    const resume = MapView.getView();
    if (done.length) await sleep(600);
    for (const id of done) {
      if (game !== gameNo) return;
      const t = BOARD.tickets[id];
      toast(`${cityName(t.a)} to ${cityName(t.b)} is finished! +${t.value}`, '#f0b43c', 4000);
      MapView.frame([t.a, t.b, ...Rules.ownPath(state, who, t.a, t.b).map((s) => s.to)]);
      await MapView.ride(Rules.ownPath(state, who, t.a, t.b), state.players[who].color);
    }
    if (game !== gameNo) return;
    if (done.length) MapView.setView(resume);
    if (state.turn !== who) announceEnd(who);
    // Let the player see the card they drew before the screen is handed over.
    if (state.turn !== who && human(state.turn) && state.phase !== 'over') await sleep(900);
    if (game !== gameNo) return;
    next();
  }
  const doneTickets = () => new Set(state.players[viewer].tickets.filter((id) => Rules.isDone(state, viewer, id)));

  // ---------- what the player can do ----------
  function takeCard(slot) {
    if (!myTurn() || !Rules.canTake(state, slot)) return;
    const from = document.querySelector(`[data-slot="${slot}"]`).getBoundingClientRect();
    const card = Rules.takeCard(state, slot);
    share();
    flyCard(card, from);
    if (slot === 'deck') toast(card === 'wild' ? 'You drew an engine!' : `You drew a ${Art.COLORS[card].name.toLowerCase()} car.`, Art.COLORS[card].fill);
    afterMove(doneTickets());
  }

  function tapRoute(id) {
    if (state.phase === 'tickets' && state.turn === viewer && human(viewer)) return;   // panel is in use
    if (id === null) { closeSheet(); return; }
    routePanel(BOARD.routes[id]);
  }

  function build(route, pay) {
    if (!myTurn() || state.phase !== 'play') return;
    const before = doneTickets();
    Rules.claim(state, route.id, pay);
    share();
    afterMove(before);
  }

  function drawTickets() {
    if (!myTurn() || state.phase !== 'play' || !state.ticketDeck.length) return;
    openSheet(`<h2>Draw new tickets?</h2>
      <p>You'll see ${Math.min(3, state.ticketDeck.length)} tickets and must keep at least one. Unfinished tickets cost you points at the end.</p>
      <div class="row"><button class="primary" data-do="yes">Draw tickets</button><button data-do="no">Not now</button></div>`,
    { yes: () => { Rules.drawTickets(state); picked = new Set(); if (online) share(); else store(SAVE, state); render(); chooseTickets(); }, no: closeSheet });
  }

  // ---------- panels ----------
  function openSheet(html, actions = {}) {
    const el = $('sheet');
    el.innerHTML = html;
    el.hidden = false;
    el.onclick = (e) => {
      const b = e.target.closest('[data-do]');
      if (b && actions[b.dataset.do]) actions[b.dataset.do](b);
    };
  }
  function closeSheet() {
    panelRoute = null;
    $('sheet').hidden = true;
    MapView.cover(0);
    if ($('map').childNodes.length) MapView.mark('chosen', new Set());
  }

  const miniCards = (kind, n) => (n ? `<span class="mini">${cardFace(kind)}<b>${n}</b></span>` : '');

  function routePanel(route) {
    const owner = state.owner[route.id];
    const points = plural(Rules.POINTS[route.len], 'point');
    const color = route.color === 'any' ? `${plural(route.len, 'car')} of any one color` : `${route.len} ${Art.COLORS[route.color].name.toLowerCase()} ${route.len === 1 ? 'car' : 'cars'}`;
    const me = state.players[viewer];
    let note = '', options = '';
    const ways = Rules.payments(state, route, viewer);
    if (owner !== null) {
      const p = state.players[owner];
      note = isMe(owner) ? 'This is your track.' : `This track belongs to ${p.name}.`;
    } else if (!Rules.isOpen(state, route, viewer)) {
      note = state.players.length < 4 ? 'The track beside it is taken. With 2 or 3 players, only one of the pair is used.' : 'You already own the track beside it.';
    } else if (me.trains < route.len) note = `You only have ${plural(me.trains, 'train car')} left to place.`;
    else if (!ways.length) {
      const best = route.color === 'any' ? Rules.COLORS.reduce((x, y) => (me.hand[y] > me.hand[x] ? y : x)) : route.color;
      const have = Math.min(route.len, me.hand[best] + me.hand.wild);
      note = `You have ${have} of the ${route.len} cards you need${route.color === 'any' && me.hand[best] ? ` (best color: ${Art.COLORS[best].name.toLowerCase()})` : ''}.`;
    } else if (state.turn !== viewer || busy) note = 'You can build this on your turn.';
    else if (state.phase === 'second') note = 'Take your second card first. You can build next turn.';
    else {
      options = ways.map((w, i) => {
        const label = [w.count && `${w.count} ${Art.COLORS[w.color].name.toLowerCase()}`, w.wild && plural(w.wild, 'engine')].filter(Boolean).join(' and ');
        return `<button class="pay" data-do="pay" data-way="${i}" aria-label="Build with ${label}">${miniCards(w.color, w.count)}${miniCards('wild', w.wild)}<span>Build</span></button>`;
      }).join('');
    }
    openSheet(`<button class="close" data-do="close" aria-label="Close">&times;</button>
      <h2>${routeName(route)}</h2><p>${color} for ${points}.</p>
      ${note ? `<p class="note">${note}</p>` : `<div class="pays">${options}</div>`}`,
    { close: closeSheet, pay: (b) => build(route, ways[+b.dataset.way]) });
    panelRoute = route;
    MapView.mark('chosen', new Set([route.id]));
  }

  function chooseTickets() {
    const need = Rules.minKeep(state);
    const resume = MapView.getView();
    let looking = state.offer[0];              // the ticket whose routes are shaded on the map
    const draw = () => {
      const list = state.offer.map((id) => {
        const t = BOARD.tickets[id];
        return `<button class="ticket-pick ${picked.has(id) ? 'on' : ''} ${id === looking ? 'looking' : ''}" data-do="tick" data-id="${id}" aria-pressed="${picked.has(id)}">
          <i class="tick"></i><span>${cityName(t.a)}<br>${cityName(t.b)}</span><b>${t.value}</b></button>`;
      }).join('');
      openSheet(`<h2>Choose your tickets</h2>
        <p>Connect both cities to earn the points. Miss it and you lose them. Keep at least ${need}.</p>
        ${planNote(looking)}
        <div class="ticket-picks">${list}</div>
        <button class="primary wide" data-do="keep" ${picked.size < need ? 'disabled' : ''}>${picked.size ? `Keep ${plural(picked.size, 'ticket')}` : 'Tap a ticket to keep it'}</button>`,
      {
        tick: (b) => { const id = +b.dataset.id; looking = id; if (picked.has(id)) picked.delete(id); else picked.add(id); draw(); },
        keep: () => {
          const before = doneTickets();
          const first = state.firstPick;
          Rules.keepTickets(state, [...picked]);
          share();
          picked = new Set();
          MapView.showPlan(null);
          MapView.markGoals([]);
          if (first) { closeSheet(); render(); MapView.comfortable(myCities()); next(); } else { closeSheet(); MapView.setView(resume); afterMove(before); }
        },
      });
      shade(looking);
      const cities = {};
      state.offer.forEach((id) => { cities[BOARD.tickets[id].a] = 'open'; cities[BOARD.tickets[id].b] = 'open'; });
      MapView.markCities(cities);
    };
    draw();
    // On a phone the panel covers the bottom of the map, so fit the map into what's left.
    const panel = $('sheet').getBoundingClientRect(), map = $('map').getBoundingClientRect();
    MapView.cover(panel.left <= map.left ? Math.max(0, map.bottom - panel.top) : 0);
    MapView.whole();
  }

  // Shade the ways to finish a ticket.
  const waysFor = (id) => Rules.waysToFinish(state, viewer, BOARD.tickets[id].a, BOARD.tickets[id].b);
  function shade(id) {
    MapView.showPlan(id === null ? null : waysFor(id));
    MapView.markGoals(id === null ? [] : [BOARD.tickets[id].a, BOARD.tickets[id].b]);
  }
  function planNote(id) {
    const { a, b } = BOARD.tickets[id], plan = waysFor(id);
    const text = !plan ? 'can’t be connected any more.' : plan.cars ? `needs at least ${plural(plan.cars, 'car')}. The darkest shading is the most direct way.` : 'is already connected.';
    return `<p class="plan-note"><b>${cityName(a)} to ${cityName(b)}</b> ${text}</p>`;
  }

  function handoff() {
    return new Promise((done) => {
      const p = state.players[state.turn];
      const el = $('cover');
      closeSheet();
      el.style.setProperty('--livery', p.color);
      el.innerHTML = `<div class="cover-box"><div class="cover-car"></div><h2>${p.name}'s turn</h2><p>Pass the device to ${p.name}.</p><button class="big primary">I'm ${p.name}</button></div>`;
      el.hidden = false;
      el.querySelector('button').onclick = () => { el.hidden = true; done(); };
    });
  }

  function finale() {
    busy = false;
    if (online) document.title = 'Train Ride';
    else store(SAVE, null);
    if (!finaleShown) recordResult();
    finaleShown = true;
    render();
    const win = state.players[state.ranking[0]];
    const rows = state.ranking.map((i) => {
      const r = state.results[i], p = state.players[i];
      const signed = (n) => (n > 0 ? `+${n}` : n);
      return `<tr><th><i class="chip" style="background:${p.color}"></i>${p.name}</th><td>${r.routes}</td><td>${signed(r.ticketPoints)}</td><td>${signed(r.bonus)}</td><td><b>${r.total}</b></td></tr>`;
    }).join('');
    const details = state.ranking.map((i) => {
      const r = state.results[i];
      return `<h3><i class="chip" style="background:${state.players[i].color}"></i>${state.players[i].name}</h3><ul>${r.tickets.map((t) => {
        const c = BOARD.tickets[t.id];
        return `<li class="${t.done ? 'done' : 'missed'}"><span>${cityName(c.a)} to ${cityName(c.b)}</span><b>${t.done ? '+' : '−'}${t.value}</b></li>`;
      }).join('')}</ul>`;
    }).join('');
    openSheet(`<h2>${isMe(state.ranking[0]) ? 'You win!' : `${win.name} wins!`}</h2>
      <table class="scores"><thead><tr><th></th><td>Routes</td><td>Tickets</td><td>Longest</td><td>Total</td></tr></thead><tbody>${rows}</tbody></table>
      <div class="row"><button class="primary" data-do="again">${online ? 'New game' : 'Play again'}</button><button data-do="map">View map</button><button data-do="home">Home</button></div>
      <details><summary>Everyone's tickets</summary>${details}</details>`,
    { again: () => (online ? showHome() : newGame()), map: () => { closeSheet(); MapView.whole(); }, home: showHome });
  }

  function recordResult() {
    const people = state.players.filter((p) => !p.ai);
    const bot = state.players.find((p) => p.ai);
    if (people.length !== 1 || !bot) return;
    const me = state.players.findIndex((p) => !p.ai);
    const stats = load(STATS) || {};
    const r = (stats[statsKey(state.map, bot.ai, state.players.length, state.length)] ||= { games: 0, wins: 0, best: 0 });
    r.games++;
    if (state.ranking[0] === me) r.wins++;
    r.best = Math.max(r.best, state.results[me].total);
    store(STATS, stats);
  }

  function showHelp() {
    const el = $('cover');
    el.style.removeProperty('--livery');
    const pts = Rules.POINTS.slice(1).map((p, i) => `<tr><td>${plural(i + 1, 'car')}</td><td>${plural(p, 'point')}</td></tr>`).join('');
    el.innerHTML = `<div class="cover-box help"><h2>How to play</h2>
      <p>Each ticket names two cities. Join them with your own track to earn its points. Any path counts.</p>
      <h3>On your turn, do one thing</h3>
      <ul>
        <li><b>Take 2 cards.</b> Pick from the five face-up cards or draw from the pile. A face-up engine counts as both cards.</li>
        <li><b>Build a route.</b> Tap it on the map and pay with cards of its color. Gray routes take any one color. Engines stand in for any color.</li>
        <li><b>Draw tickets.</b> Look at 3 and keep at least 1.</li>
      </ul>
      <h3>Points</h3>
      <table class="points">${pts}</table>
      <p>Tickets add their value if finished and subtract it if not. The longest unbroken line earns ${Rules.LONGEST_BONUS}.</p>
      <p>Tap one of your tickets to shade the ways to finish it. The darkest is the most direct, and lighter ones take more cars.</p>
      <h3>The end</h3>
      <p>When someone has 2 or fewer train cars left to place, everyone gets one last turn.</p>
      <p>Double tracks: with 2 or 3 players, only one of the pair can be used.</p>
      <button class="big primary">Got it</button></div>`;
    el.hidden = false;
    el.querySelector('button').onclick = () => { el.hidden = true; };
  }

  // ---------- drawing ----------
  const cardFace = (kind) => `<span class="card" style="--fill:${Art.COLORS[kind].fill}">${Art.car(kind)}</span>`;

  function render(drop = false) {
    MapView.sync(state, drop);
    renderPlayers();
    renderMarket();
    renderHand();
    renderTickets();
    $('status').innerHTML = statusText();
    const canBuild = myTurn() && state.phase === 'play';
    MapView.mark('ready', new Set(canBuild ? BOARD.routes.filter((r) => Rules.payments(state, r, viewer).length).map((r) => r.id) : []));
  }

  function statusText() {
    if (state.phase === 'over') return 'Game over. <button data-status="scores">See scores</button>';
    const p = state.players[state.turn];
    if (online?.slow) return 'Waiting for a connection to send your move…';
    if (state.turn !== viewer || p.ai) return `${p.name} is ${state.phase === 'tickets' ? 'choosing tickets' : 'playing'}…`;
    if (busy) return '';
    const last = state.turnsLeft !== null ? 'Last turn! ' : '';
    if (Rules.mustPass(state)) return `${last}Nothing left to do. <button data-status="pass">Pass</button>`;
    if (state.phase === 'second') return `${last}Take one more card.`;
    if (state.phase === 'tickets') return 'Choose your tickets.';
    const again = !state.players.some((p) => p.ai) && news().length ? ' <button data-status="replay" class="quiet">Replay</button>' : '';
    return `${last}Your turn: take 2 cards or build a route.${again}`;
  }

  function renderPlayers() {
    $('players').innerHTML = state.players.map((p, i) => `
      <div data-player="${i}" class="player ${i === state.turn && state.phase !== 'over' ? 'now' : ''}" style="--livery:${p.color}">
        <b class="who">${p.name}</b><b class="score" title="Route points">${state.phase === 'over' ? state.results[i].total : p.score}</b>
        <span class="facts"><span title="Train cars left to place">${plural(p.trains, 'car')}</span><span>${plural(Rules.handSize(p), 'card')}</span><span class="tk">${plural(p.tickets.length, 'ticket')}</span></span>
      </div>`).join('');
  }

  function renderMarket(shown = state.market) {
    const mine = myTurn();
    const cards = [0, 1, 2, 3, 4].map((s) => {
      const kind = shown[s];
      if (!kind) return '<span class="gap"></span>';
      const c = Art.COLORS[kind];
      return `<button class="take" data-slot="${s}" ${mine && Rules.canTake(state, s) ? '' : 'disabled'} aria-label="Take ${c.name}">${cardFace(kind)}</button>`;
    }).join('');
    const left = Rules.cardsLeft(state);
    $('market').innerHTML = `${cards}
      <button class="take pile" data-slot="deck" ${mine && Rules.canTake(state, 'deck') ? '' : 'disabled'} aria-label="Draw from the pile, ${left} left"><span class="card back"><b>Pile</b><small>${left}</small></span></button>
      <button class="take pile" id="more-tickets" ${mine && state.phase === 'play' && state.ticketDeck.length ? '' : 'disabled'} aria-label="Draw tickets"><span class="card back tix"><b>Tickets</b><small>${state.ticketDeck.length}</small></span></button>`;
  }

  function renderHand() {
    const { hand } = state.players[viewer];
    $('hand').innerHTML = Rules.KINDS.map((k) => `<div class="stack ${hand[k] ? '' : 'none'}" data-kind="${k}" title="${Art.COLORS[k].name}">${cardFace(k)}<b class="n">${hand[k]}</b></div>`).join('');
  }

  function renderTickets() {
    const p = state.players[viewer];
    const cities = {};
    const list = p.tickets.map((id) => ({ ...BOARD.tickets[id], done: Rules.isDone(state, viewer, id) }))
      .sort((x, y) => x.done - y.done || y.value - x.value);
    for (const t of list) for (const c of [t.a, t.b]) if (!t.done || !cities[c]) cities[c] = t.done ? 'done' : 'open';
    $('tickets').innerHTML = list.map((t) => `<button class="ticket ${t.done ? 'done' : ''} ${focus === t.id ? 'on' : ''}" data-ticket="${t.id}">
      <span>${cityName(t.a)} <i>to</i> ${cityName(t.b)}</span><b>${t.done ? '✓ ' : ''}${t.value}</b></button>`).join('');
    if (state.phase !== 'tickets' || !human(state.turn)) {
      MapView.markCities(cities);
      shade(focus);
    }
  }

  let toastTimer;
  function toast(text, color, ms = 2400) {
    const el = $('toast');
    el.textContent = text;
    el.style.setProperty('--livery', color);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  // Slide a picture of a card from one box on the screen to another.
  function fly(html, from, to, ms) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = document.createElement('div');
    el.className = 'flying';
    el.innerHTML = html;
    Object.assign(el.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    document.body.appendChild(el);
    const size = Math.min(to.width / from.width, to.height / from.height);
    const dx = to.left + (to.width - from.width * size) / 2 - from.left, dy = to.top + (to.height - from.height * size) / 2 - from.top;
    el.animate([{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px) scale(${size})` }],
      { duration: ms, easing: 'cubic-bezier(.3,.7,.3,1)' }).finished.finally(() => el.remove());
  }
  const flyCard = (kind, from) => fly(cardFace(kind), from, document.querySelector(`.stack[data-kind="${kind}"]`).getBoundingClientRect(), 420);

  // ---------- wiring ----------
  $('setup').addEventListener('submit', (e) => { e.preventDefault(); newGame(); });
  $('setup').addEventListener('change', showRecord);
  $('continue').addEventListener('click', () => open(load(SAVE)));
  $('help-home').addEventListener('click', showHelp);
  $('help').addEventListener('click', showHelp);
  $('menu').addEventListener('click', showHome);
  $('zoom-in').addEventListener('click', () => MapView.zoom(1.4));
  $('zoom-out').addEventListener('click', () => MapView.zoom(1 / 1.4));
  $('zoom-all').addEventListener('click', () => MapView.whole());
  $('market').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.id === 'more-tickets') drawTickets();
    else takeCard(b.dataset.slot === 'deck' ? 'deck' : +b.dataset.slot);
  });
  $('tickets').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ticket]');
    if (!b) return;
    const id = +b.dataset.ticket;
    focus = focus === id ? null : id;
    renderTickets();
    if (focus !== null) {
      const plan = waysFor(id);
      if (!plan) toast('Those cities can’t be connected any more.', '#b3432b', 3500);
      MapView.frame([BOARD.tickets[id].a, BOARD.tickets[id].b, ...(plan ? plan.main.flatMap((r) => [BOARD.routes[r].a, BOARD.routes[r].b]) : [])]);
    }
  });
  $('status').addEventListener('click', (e) => {
    if (e.target.dataset.status === 'scores') finale();
    if (e.target.dataset.status === 'skip') hurry?.();
    if (e.target.dataset.status === 'replay') replay();
    if (e.target.dataset.status === 'pass' && myTurn()) { Rules.pass(state); share(); next(); }
  });

  const last = load(SETUP);
  if (last) for (const [k, v] of Object.entries(last)) { const el = document.querySelector(`[name=${k}][value="${v}"]`); if (el) el.checked = true; }
  $('home-train').innerHTML = ['green', 'red', 'blue', 'yellow', 'wild'].map((k) => Art.car(k)).join('');
  OnlineHome.init({ openShared, onShared, showHome, playing: () => !!online, startingState });
  showHome();
  window.TrainRide = { get state() { return state; } };   // handy in the browser console
})();
