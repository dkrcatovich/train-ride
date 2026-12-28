// The rules of Train Ride, with no drawing code, so they can be tested without a browser.
//
// The whole game is one plain object, `state` (think of a Python dict). Every function below
// takes it as the first argument and changes it in place. Because it's only plain data,
// saving a game is just JSON.stringify(state).
const Rules = (() => {
  const board = typeof BOARD !== 'undefined' ? BOARD : require('./map-data.js').BOARD;

  const COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'black', 'white'];
  const WILD = 'wild';                       // engines: stand in for any color
  const KINDS = [...COLORS, WILD];
  const CARDS_PER_COLOR = 12;
  const WILD_CARDS = 14;
  const MARKET = 5;                          // face-up cards
  const POINTS = [0, 1, 2, 4, 7, 11, 16];    // points for a route, by length
  const LONGEST_BONUS = 10;
  const LENGTHS = {                          // game length options
    quick: { trains: 25, maxTicket: 12, keepFirst: 1 },
    full: { trains: 40, maxTicket: 99, keepFirst: 2 },
  };

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // players: [{ name, color, ai }] where ai is null (a person), 'easy', 'medium' or 'hard'
  // map: 'usa' or 'michigan'. Call useBoard(map) first, so BOARD holds the right cities.
  function newGame(players, length = 'full', map = 'usa') {
    const L = LENGTHS[length];
    const deck = [];
    for (const c of COLORS) for (let i = 0; i < CARDS_PER_COLOR; i++) deck.push(c);
    for (let i = 0; i < WILD_CARDS; i++) deck.push(WILD);
    const state = {
      version: 1,
      map,
      rev: board.rev,                        // which edition of the map this game is played on
      length,
      players: players.map((p) => ({
        ...p,
        trains: L.trains,
        score: 0,                            // route points only, until the game ends
        hand: Object.fromEntries(KINDS.map((k) => [k, 0])),
        tickets: [],
      })),
      owner: board.routes.map(() => null),   // owner[routeId] = player number
      deck: shuffle(deck),
      discard: [],
      market: [],
      ticketDeck: shuffle(board.tickets.filter((t) => t.value <= L.maxTicket).map((t) => t.id)),
      turn: 0,
      phase: 'tickets',                      // 'tickets' (choosing), 'play', 'second' (second card), 'over'
      firstPick: true,                       // still choosing the opening tickets?
      offer: [],
      turnsLeft: null,                       // counts down once someone is nearly out of trains
      passes: 0,
    };
    for (const p of state.players) for (let i = 0; i < 4; i++) p.hand[takeFromDeck(state)]++;
    fillMarket(state);
    state.offer = state.ticketDeck.splice(-3);
    return state;
  }

  // ---------- cards ----------
  function takeFromDeck(state) {
    if (!state.deck.length) { state.deck = shuffle(state.discard); state.discard = []; }
    return state.deck.pop();
  }

  function fillMarket(state) {
    for (let tries = 0; tries < 5; tries++) {
      while (state.market.length < MARKET) {
        const card = takeFromDeck(state);
        if (!card) return;
        state.market.push(card);
      }
      // Three engines showing? Sweep all five and deal again.
      if (state.market.filter((c) => c === WILD).length < 3) return;
      state.discard.push(...state.market);
      state.market = [];
    }
  }

  const cardsLeft = (state) => state.deck.length + state.discard.length;
  const handSize = (p) => KINDS.reduce((n, k) => n + p.hand[k], 0);

  function canTake(state, slot) {            // slot: 0-4 for a face-up card, 'deck' for the pile
    if (state.phase !== 'play' && state.phase !== 'second') return false;
    if (slot === 'deck') return cardsLeft(state) > 0;
    const card = state.market[slot];
    return !!card && !(card === WILD && state.phase === 'second');
  }

  function takeCard(state, slot) {
    if (!canTake(state, slot)) throw new Error('cannot take that card');
    const player = state.players[state.turn];
    let card;
    if (slot === 'deck') card = takeFromDeck(state);
    else {
      card = state.market[slot];
      const next = takeFromDeck(state);
      if (next) state.market[slot] = next; else state.market.splice(slot, 1);
      fillMarket(state);
    }
    player.hand[card]++;
    state.passes = 0;
    // A face-up engine uses the whole turn. Otherwise you get a second card, if one is available.
    const whole = card === WILD && slot !== 'deck';
    if (state.phase === 'second' || whole) endTurn(state);
    else {
      state.phase = 'second';
      if (!anyCard(state)) endTurn(state);
    }
    return card;
  }
  const anyCard = (state) => ['deck', 0, 1, 2, 3, 4].some((s) => canTake(state, s));

  // ---------- routes ----------
  const twins = (route) => board.routes.filter((r) => r.a === route.a && r.b === route.b && r.id !== route.id);

  // Is this track open to this player (ignoring cards)?
  function isOpen(state, route, who) {
    if (state.owner[route.id] !== null) return false;
    // Double tracks: nobody may own both, and with 2 or 3 players only one of the pair is used.
    return twins(route).every((t) => state.owner[t.id] === null
      || (state.owner[t.id] !== who && state.players.length >= 4));
  }

  // Every way this player could pay: [{ color, count, wild }], cheapest in engines first.
  function payments(state, route, who) {
    const player = state.players[who];
    if (!isOpen(state, route, who) || player.trains < route.len) return [];
    const colors = route.color === 'any' ? COLORS : [route.color];
    const ways = [];
    for (const color of colors) {
      const count = Math.min(player.hand[color], route.len);
      const wild = route.len - count;
      if (count > 0 && wild <= player.hand[WILD]) ways.push({ color, count, wild });
    }
    if (player.hand[WILD] >= route.len) ways.push({ color: colors[0], count: 0, wild: route.len });
    return ways.sort((x, y) => x.wild - y.wild || player.hand[y.color] - player.hand[x.color]);
  }

  function claim(state, routeId, pay) {
    const route = board.routes[routeId];
    if (state.phase !== 'play') throw new Error('cannot build now');
    if (!payments(state, route, state.turn).some((w) => w.color === pay.color && w.wild === pay.wild)) {
      throw new Error('cannot pay for that route that way');
    }
    const player = state.players[state.turn];
    player.hand[pay.color] -= pay.count;
    player.hand[WILD] -= pay.wild;
    for (let i = 0; i < pay.count; i++) state.discard.push(pay.color);
    for (let i = 0; i < pay.wild; i++) state.discard.push(WILD);
    player.trains -= route.len;
    player.score += POINTS[route.len];
    state.owner[routeId] = state.turn;
    state.passes = 0;
    fillMarket(state);
    endTurn(state);
  }

  // ---------- tickets ----------
  const minKeep = (state) => (state.firstPick ? LENGTHS[state.length].keepFirst : 1);

  function drawTickets(state) {
    if (state.phase !== 'play' || !state.ticketDeck.length) throw new Error('cannot draw tickets now');
    state.offer = state.ticketDeck.splice(-3);
    state.phase = 'tickets';
    state.passes = 0;
  }

  function keepTickets(state, keep) {
    if (state.phase !== 'tickets') throw new Error('no tickets to keep');
    if (keep.length < minKeep(state) || !keep.every((id) => state.offer.includes(id))) throw new Error('keep more tickets');
    state.players[state.turn].tickets.push(...keep);
    state.ticketDeck.unshift(...state.offer.filter((id) => !keep.includes(id)));   // back to the bottom
    state.offer = [];
    if (state.firstPick) {
      state.turn++;
      if (state.turn < state.players.length) state.offer = state.ticketDeck.splice(-3);
      else { state.turn = 0; state.firstPick = false; state.phase = 'play'; }
      return;
    }
    endTurn(state);
  }

  // Cities `who` can reach from `start` on their own track.
  function reach(state, who, start) {
    const seen = new Set([start]);
    const todo = [start];
    while (todo.length) {
      const city = todo.pop();
      for (const r of board.routes) {
        if (state.owner[r.id] !== who || (r.a !== city && r.b !== city)) continue;
        const other = r.a === city ? r.b : r.a;
        if (!seen.has(other)) { seen.add(other); todo.push(other); }
      }
    }
    return seen;
  }
  const isDone = (state, who, ticketId) => {
    const t = board.tickets[ticketId];
    return reach(state, who, t.a).has(t.b);
  };

  // The player's own track between two cities, as a list of { route, from, to }.
  function ownPath(state, who, start, goal) {
    const came = { [start]: null };
    const todo = [start];
    while (todo.length) {
      const city = todo.shift();
      if (city === goal) break;
      for (const r of board.routes) {
        if (state.owner[r.id] !== who || (r.a !== city && r.b !== city)) continue;
        const other = r.a === city ? r.b : r.a;
        if (!(other in came)) { came[other] = { route: r, from: city, to: other }; todo.push(other); }
      }
    }
    const path = [];
    for (let c = goal; came[c]; c = came[c].from) path.unshift(came[c]);
    return path;
  }

  // ---------- end of turn, end of game ----------
  // With no cards, tickets or affordable routes left, passing is the only thing to do.
  function mustPass(state) {
    return state.phase === 'play' && !anyCard(state) && !state.ticketDeck.length
      && !board.routes.some((r) => payments(state, r, state.turn).length);
  }
  function pass(state) {
    if (!mustPass(state)) throw new Error('there is still something you can do');
    state.passes++;
    if (state.passes >= state.players.length) { finish(state); return; }
    endTurn(state);
  }

  function endTurn(state) {
    state.phase = 'play';
    if (state.turnsLeft !== null) {
      state.turnsLeft--;
      if (state.turnsLeft <= 0) { finish(state); return; }
    } else if (state.players[state.turn].trains <= 2) {
      state.turnsLeft = state.players.length;    // everyone, this player included, gets one more turn
    }
    state.turn = (state.turn + 1) % state.players.length;
  }

  // Longest unbroken line: the most cars you can pass over without using a route twice.
  function longestLine(state, who) {
    const mine = board.routes.filter((r) => state.owner[r.id] === who);
    const at = {};
    for (const r of mine) { (at[r.a] ||= []).push(r); (at[r.b] ||= []).push(r); }
    const used = new Set();
    let best = 0;
    const walk = (city, length) => {
      if (length > best) best = length;
      for (const r of at[city]) {
        if (used.has(r.id)) continue;
        used.add(r.id);
        walk(r.a === city ? r.b : r.a, length + r.len);
        used.delete(r.id);
      }
    };
    for (const city of Object.keys(at)) walk(city, 0);
    return best;
  }

  function finish(state) {
    state.phase = 'over';
    const lines = state.players.map((_, i) => longestLine(state, i));
    const longest = Math.max(...lines);
    state.results = state.players.map((p, i) => {
      const tickets = p.tickets.map((id) => ({ id, done: isDone(state, i, id), value: board.tickets[id].value }));
      const ticketPoints = tickets.reduce((n, t) => n + (t.done ? t.value : -t.value), 0);
      const bonus = longest > 0 && lines[i] === longest ? LONGEST_BONUS : 0;
      return {
        player: i, routes: p.score, tickets, ticketPoints, line: lines[i], bonus,
        done: tickets.filter((t) => t.done).length,
        total: p.score + ticketPoints + bonus,
      };
    });
    // Ties: more finished tickets, then the longer line.
    state.ranking = [...state.results]
      .sort((x, y) => y.total - x.total || y.done - x.done || y.line - x.line).map((r) => r.player);
  }

  // An online game arrives as text from someone else's device, so rebuild it from checked parts
  // rather than trusting it. Names, colors and who's who are filled in by the game screen.
  function fromText(text) {
    const raw = JSON.parse(text);
    const count = (n, max = 9999) => {
      if (!Number.isInteger(n) || n < -max || n > max) throw new Error('bad number in saved game');
      return n;
    };
    const cards = (list) => list.map((k) => { if (!KINDS.includes(k)) throw new Error('bad card'); return k; });
    const tickets = (list) => list.map((id) => { if (!board.tickets[id]) throw new Error('bad ticket'); return id; });
    if (raw.rev !== board.rev) throw new Error('different map');     // one device has an older copy of the game
    const seats = raw.players.length;
    const orNull = (n) => (n === null ? null : count(n));
    if (raw.owner.length !== board.routes.length || !LENGTHS[raw.length] || seats < 2 || seats > 4
      || !['tickets', 'play', 'second', 'over'].includes(raw.phase)) throw new Error('bad saved game');
    const state = {
      version: 1, map: raw.map, rev: raw.rev, length: raw.length, phase: raw.phase, firstPick: raw.firstPick === true,
      players: raw.players.map((p) => ({
        uid: String(p.uid), ai: null, trains: count(p.trains), score: count(p.score), tickets: tickets(p.tickets),
        hand: Object.fromEntries(KINDS.map((k) => [k, count(p.hand[k])])),
      })),
      owner: raw.owner.map((o) => { if (o !== null && !(count(o) >= 0 && o < seats)) throw new Error('bad owner'); return o; }),
      deck: cards(raw.deck), discard: cards(raw.discard), market: cards(raw.market),
      ticketDeck: tickets(raw.ticketDeck), offer: tickets(raw.offer),
      turn: count(raw.turn), turnsLeft: orNull(raw.turnsLeft), passes: count(raw.passes), last: null,
    };
    const last = raw.last;
    if (last && ['claim', 'card', 'tickets', 'keep', 'pass'].includes(last.do)) {
      state.last = { do: last.do, who: count(last.who) };
      if (last.do === 'claim' && board.routes[last.route]) state.last.route = last.route;
      if (KINDS.includes(last.card)) state.last.card = last.card;
    }
    if (state.phase === 'over') finish(state);       // work the scores out here instead of reading them
    return state;
  }

  return {
    fromText,
    COLORS, WILD, KINDS, POINTS, LENGTHS, LONGEST_BONUS,
    newGame, canTake, anyCard, takeCard, isOpen, payments, claim, minKeep, drawTickets, keepTickets,
    isDone, ownPath, mustPass, pass, longestLine, cardsLeft, handSize, twins,
  };
})();
if (typeof module !== 'undefined') module.exports = Rules;
