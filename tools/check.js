// Quick checks of the rules and computer players (no browser needed):   node tools/check.js
const assert = require('assert');
const { BOARD: board, BOARDS, useBoard } = require('../map-data.js');
const R = require('../rules.js');
const AI = require('../ai.js');

const seat = (ai) => ({ name: ai || 'You', color: 'x', ai });
const route = (a, b, lane = 0) => board.routes.find((r) => ((r.a === a && r.b === b) || (r.a === b && r.b === a)) && r.lane === lane);
const TOTAL = 8 * 12 + 14;

function fresh(n = 2, length = 'full') {
  const s = R.newGame(Array.from({ length: n }, () => seat(null)), length);
  while (s.firstPick) R.keepTickets(s, s.offer.slice(0, 2));
  return s;
}

// ---- paying for routes
{
  const s = fresh();
  const p = s.players[0];
  R.KINDS.forEach((k) => { p.hand[k] = 0; });
  const r = board.routes.find((x) => x.color === 'red' && x.len === 4);
  p.hand.red = 3; p.hand.blue = 4;
  assert.strictEqual(R.payments(s, r, 0).length, 0, '3 red is not enough for 4 red');
  p.hand.wild = 1;
  assert.deepStrictEqual(R.payments(s, r, 0), [{ color: 'red', count: 3, wild: 1 }]);
  assert.throws(() => R.claim(s, r.id, { color: 'blue', count: 4, wild: 0 }));
  R.claim(s, r.id, { color: 'red', count: 3, wild: 1 });
  assert.strictEqual(p.score, 7);
  assert.strictEqual(p.trains, 36);
  assert.strictEqual(p.hand.red + p.hand.wild, 0);
  assert.strictEqual(s.turn, 1);
}
// ---- double tracks
for (const n of [2, 3, 4]) {
  const s = fresh(n);
  const [x, y] = [route('SFO', 'LAX', 0), route('SFO', 'LAX', 1)];
  s.owner[x.id] = 0;
  assert.strictEqual(R.isOpen(s, y, 0), false, 'never both tracks for one player');
  assert.strictEqual(R.isOpen(s, y, 1), n === 4, 'second track only with 4 players');
}
// ---- drawing: a face-up engine ends the turn, and can't be the second card
{
  const s = fresh();
  s.market = ['wild', 'red', 'blue', 'green', 'black'];
  s.deck.push('white');
  R.takeCard(s, 1);
  assert.strictEqual(s.phase, 'second');
  assert.strictEqual(R.canTake(s, 0), false);
  R.takeCard(s, 'deck');
  assert.strictEqual(s.turn, 1);
  s.market[0] = 'wild';
  R.takeCard(s, 0);
  assert.strictEqual(s.turn, 0, 'engine used the whole turn');
}
// ---- tickets and longest line
{
  const s = fresh();
  for (const [a, b] of [['SEA', 'POR'], ['POR', 'SFO'], ['SFO', 'LAX'], ['LAX', 'LAS'], ['LAS', 'SFO']]) s.owner[route(a, b).id] = 0;
  const t = board.tickets.find((x) => x.a === 'POR' && x.b === 'LAS');
  assert(R.isDone(s, 0, t.id) && !R.isDone(s, 1, t.id));
  assert.strictEqual(R.longestLine(s, 0), 1 + 5 + 3 + 2 + 4, 'a loop counts every route once');
  assert.strictEqual(R.ownPath(s, 0, 'SEA', 'LAS').at(-1).to, 'LAS');
}
console.log('rules ok');

// ---- play whole games between computers; no illegal moves, no lost cards
function game(levels, length) {
  const s = R.newGame(levels.map(seat), length, map);
  let steps = 0;
  while (s.phase !== 'over') {
    AI.act(s, AI.decide(s));
    const cards = s.deck.length + s.discard.length + s.market.length + s.players.reduce((n, p) => n + R.handSize(p), 0);
    assert.strictEqual(cards, TOTAL, 'cards went missing');
    assert(++steps < 3000, 'game never ended');
    if (s.firstPick) steps = 0;
  }
  s.players.forEach((p, i) => assert.strictEqual(
    p.trains + board.routes.filter((r) => s.owner[r.id] === i).reduce((n, r) => n + r.len, 0), R.LENGTHS[length].trains));
  return { s, turns: steps };
}

function match(levels, length, n) {
  const stats = {};
  let turns = 0;
  for (let g = 0; g < n; g++) {
    const seats = levels.map((_, i) => levels[(i + g) % levels.length]);     // take turns going first
    const { s, turns: t } = game(seats, length);
    turns += t;
    s.results.forEach((r, i) => {
      const k = (stats[seats[i]] ||= { wins: 0, total: 0, done: 0, tickets: 0, n: 0 });
      k.n++; k.total += r.total; k.done += r.done; k.tickets += r.tickets.length;
      if (s.ranking[0] === i) k.wins++;
    });
  }
  console.log(`${length} ${levels.join(' v ')} (${(turns / n / levels.length).toFixed(0)} actions each):`,
    Object.entries(stats).map(([k, v]) => `${k} wins ${(100 * v.wins / n).toFixed(0)}%, avg ${(v.total / v.n).toFixed(0)} pts, `
      + `${(v.done / v.n).toFixed(1)}/${(v.tickets / v.n).toFixed(1)} tickets`).join(' | '));
}
const N = +process.argv[2] || 60;
let map;
for (map of Object.keys(BOARDS)) {
  useBoard(map);
  console.log(`\n${board.name}`);
  match(['easy', 'medium'], 'full', N);
  match(['medium', 'hard'], 'full', N);
  match(['medium', 'hard'], 'quick', N);
  match(['easy', 'medium', 'hard', 'hard'], 'full', N);
}
