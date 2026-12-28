// Computer players. They only look at what a person in that seat could see:
// their own cards and tickets, the face-up cards, and the map.
//
// Each turn: work out the cheapest set of routes that would finish every ticket, build one of
// them if the cards are there, and otherwise pick up cards in the colors still needed.
const AI = (() => {
  const board = typeof BOARD !== 'undefined' ? BOARD : require('./map-data.js').BOARD;
  const R = typeof Rules !== 'undefined' ? Rules : require('./rules.js');

  const LEVELS = {
    // wander: chance of ignoring the plan this turn
    // moreTickets: trains needed before drawing extra tickets
    // smartPick: weigh up which tickets to keep, instead of taking the smallest
    // points: how strongly route points sway which way to go
    // grab: build an unplanned route of at least this length when the cards happen to be there
    // watch: hurry to build where rivals are close by
    easy: { wander: 0.5, moreTickets: Infinity, smartPick: false, points: 0, grab: Infinity, watch: false },
    medium: { wander: 0.18, moreTickets: Infinity, smartPick: true, points: 0.1, grab: Infinity, watch: false },
    hard: { wander: 0, moreTickets: 20, smartPick: true, points: 0.7, grab: 6, watch: true },
  };

  // Cheapest path between two cities. Track you own is free; other players' track is closed.
  function cheapest(state, who, start, goal, free, level) {
    const best = { [start]: 0 };
    const came = {};
    const todo = new Set([start]);
    while (todo.size) {
      let city = null;
      for (const c of todo) if (city === null || best[c] < best[city]) city = c;
      todo.delete(city);
      if (city === goal) break;
      for (const r of board.routes) {
        if (r.a !== city && r.b !== city) continue;
        const mine = state.owner[r.id] === who || free.has(r.id);
        if (!mine && !R.isOpen(state, r, who)) continue;
        // Every route also costs a turn to build, and long ones score better per car.
        const cost = best[city] + (mine ? 0 : Math.max(0.3, r.len + 1 - level.points * R.POINTS[r.len]));
        const other = r.a === city ? r.b : r.a;
        if (best[other] === undefined || cost < best[other]) {
          best[other] = cost; came[other] = r; todo.add(other);
        }
      }
    }
    if (best[goal] === undefined) return null;
    const path = [];
    for (let c = goal; c !== start;) { const r = came[c]; path.push(r); c = r.a === c ? r.b : r.a; }
    return path.filter((r) => state.owner[r.id] !== who && !free.has(r.id));
  }

  // Routes to build for these tickets, dropping any that can't be finished with the trains left.
  function plan(state, who, ticketIds) {
    let trains = state.players[who].trains;
    const chosen = new Map();
    const finishable = [];
    const byValue = ticketIds.map((id) => board.tickets[id]).sort((x, y) => y.value - x.value);
    for (const t of byValue) {
      const path = cheapest(state, who, t.a, t.b, chosen, LEVELS[state.players[who].ai]);
      const cost = path ? path.reduce((n, r) => n + r.len, 0) : Infinity;
      if (cost > trains) continue;
      trains -= cost;
      path.forEach((r) => chosen.set(r.id, r));
      finishable.push(t.id);
    }
    return { routes: [...chosen.values()], finishable, trainsAfter: trains };
  }

  function chooseTickets(state, who, level) {
    const need = R.minKeep(state);
    const offer = [...state.offer];
    if (!LEVELS[level].smartPick) return offer.sort((x, y) => board.tickets[x].value - board.tickets[y].value).slice(0, need);
    const held = state.players[who].tickets;
    // Try every combination and keep the one worth the most for the trains it uses.
    let best = null;
    for (let mask = 1; mask < 1 << offer.length; mask++) {
      const keep = offer.filter((_, i) => mask & (1 << i));
      if (keep.length < need) continue;
      const p = plan(state, who, [...held, ...keep]);
      const spare = p.trainsAfter;
      let worth = 0;
      for (const id of keep) worth += p.finishable.includes(id) ? board.tickets[id].value : -board.tickets[id].value * 1.3;
      const comfortable = state.players[who].trains * 0.3;
      worth += spare * 0.55 - Math.max(0, comfortable - spare) * 2;
      if (!best || worth > best.worth) best = { keep, worth };
    }
    return best.keep;
  }

  const missing = (player, route, color) => Math.max(0, route.len - player.hand[color]);

  // Which color should pay for an "any color" route? The one with most cards not needed elsewhere.
  function colorFor(player, route, reserved) {
    if (route.color !== 'any') return route.color;
    return [...R.COLORS].sort((x, y) => (player.hand[y] - (reserved[y] || 0)) - (player.hand[x] - (reserved[x] || 0)))[0];
  }

  // Decide one action. Returns { do: 'claim' | 'card' | 'tickets' | 'keep' | 'pass', ... }
  function decide(state) {
    const who = state.turn;
    const me = state.players[who];
    const level = LEVELS[me.ai];
    if (state.phase === 'tickets') return { do: 'keep', keep: chooseTickets(state, who, me.ai) };
    if (R.mustPass(state)) return { do: 'pass' };

    const open = me.tickets.filter((id) => !R.isDone(state, who, id));
    const { routes: wanted } = plan(state, who, open);
    const trainsNeeded = wanted.reduce((n, r) => n + r.len, 0);   // trains to hold back for the plan
    const lowest = Math.min(...state.players.filter((_, i) => i !== who).map((p) => p.trains));
    const ending = state.turnsLeft !== null || lowest <= 5;

    let goals = wanted;
    if (goals.length && Math.random() < level.wander) {
      // A distraction: any old route will do.
      goals = board.routes.filter((r) => R.isOpen(state, r, who) && r.len <= Math.min(3, me.trains));
      goals = [goals[Math.floor(Math.random() * goals.length)]].filter(Boolean);
    }
    if (!goals.length) {
      // Nothing left to connect: go for whatever scores best with the cards in hand.
      goals = board.routes.filter((r) => R.isOpen(state, r, who) && r.len <= me.trains)
        .map((r) => {
          const colors = r.color === 'any' ? R.COLORS : [r.color];
          const short = Math.max(0, Math.min(...colors.map((c) => missing(me, r, c))) - me.hand.wild);
          return { r, worth: R.POINTS[r.len] - short * 1.7 };
        })
        .sort((x, y) => y.worth - x.worth).slice(0, 4).map((x) => x.r);
    }

    if (state.phase === 'play') {
      if (!wanted.length && !ending && state.ticketDeck.length && me.trains >= level.moreTickets && lowest > 8) {
        return { do: 'tickets' };
      }
      const claims = affordable(state, who, goals, wanted, level);
      if (claims.length) return { do: 'claim', ...claims[0] };
      const lucky = affordable(state, who, board.routes, wanted, level).find(({ route }) => {
        const { len } = board.routes[route];
        return len >= level.grab && me.trains - len >= trainsNeeded;
      });
      if (lucky) return { do: 'claim', ...lucky };
      if (ending) {
        const any = affordable(state, who, board.routes, wanted, level);
        if (any.length && (state.turnsLeft !== null || !wanted.length)) return { do: 'claim', ...any[0] };
      }
    }
    return pickCard(state, who, goals, level);
  }

  function affordable(state, who, routes, wanted, level) {
    const me = state.players[who];
    const found = [];
    for (const r of routes) {
      const ways = R.payments(state, r, who);
      if (!ways.length) continue;
      // Avoid spending a color that another planned route needs.
      const needed = (color) => wanted.filter((w) => w.id !== r.id && w.color === color).reduce((n, w) => n + w.len, 0);
      const cost = (w) => w.wild * 3 + Math.max(0, needed(w.color) - (me.hand[w.color] - w.count));
      ways.sort((x, y) => cost(x) - cost(y));
      let worth = R.POINTS[r.len] - ways[0].wild * 0.8;
      if (level.watch) worth += pressure(state, who, r) * 3;
      found.push({ route: r.id, pay: ways[0], worth });
    }
    return found.sort((x, y) => y.worth - x.worth);
  }

  // How likely is someone else to want this route? Look for rivals whose track already touches it.
  function pressure(state, who, route) {
    let n = 0;
    for (const r of board.routes) {
      const o = state.owner[r.id];
      if (o === null || o === who) continue;
      if ([r.a, r.b].some((c) => c === route.a || c === route.b)) n++;
    }
    return Math.min(n, 3) + (route.lanes === 1 && route.len <= 2 ? 1 : 0);
  }

  function pickCard(state, who, goals, level) {
    const me = state.players[who];
    const slots = [0, 1, 2, 3, 4].filter((s) => R.canTake(state, s));
    const deck = R.canTake(state, 'deck');
    if (!slots.length && !deck) return fallback(state, who);
    if (Math.random() < level.wander && deck) return { do: 'card', slot: 'deck' };

    // How much would one more card of each color help?
    const reserved = {};
    for (const r of goals) if (r.color !== 'any') reserved[r.color] = (reserved[r.color] || 0) + r.len;
    const help = {};
    for (const r of goals) {
      const color = colorFor(me, r, reserved);
      const short = missing(me, r, color);
      if (short) help[color] = Math.max(help[color] || 0, 10 - short + r.len * 0.5);
    }
    const choices = slots.map((s) => {
      const card = state.market[s];
      // A face-up engine costs the whole turn, so take it only when it finishes something.
      if (card === R.WILD) {
        const finishes = goals.some((r) => missing(me, r, colorFor(me, r, reserved)) - me.hand.wild === 1);
        return { s, worth: finishes ? 9.5 : 0 };
      }
      return { s, worth: help[card] || 0 };
    }).sort((x, y) => y.worth - x.worth);
    if (choices.length && (choices[0].worth > 4 || !deck)) return { do: 'card', slot: choices[0].s };
    return { do: 'card', slot: 'deck' };
  }

  // No cards anywhere: build something, or look at more tickets.
  function fallback(state, who) {
    const any = affordable(state, who, board.routes, [], LEVELS.easy);
    if (any.length) return { do: 'claim', ...any[0] };
    return state.ticketDeck.length ? { do: 'tickets' } : { do: 'pass' };
  }

  // Carry out a decision.
  function act(state, d) {
    if (d.do === 'keep') R.keepTickets(state, d.keep);
    else if (d.do === 'tickets') R.drawTickets(state);
    else if (d.do === 'claim') R.claim(state, d.route, d.pay);
    else if (d.do === 'card') return R.takeCard(state, d.slot);
    else R.pass(state);
    return null;
  }

  return { decide, act, plan, LEVELS };
})();
if (typeof module !== 'undefined') module.exports = AI;
