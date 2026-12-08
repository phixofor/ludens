// Rules and balance check, no browser needed: node test.js
// Runs the code between //<SIM> and //</SIM> in index.html untouched.
const fs = require('fs'), assert = require('assert'), html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const S = new Function(html.slice(html.indexOf('//<SIM>'), html.indexOf('//</SIM>')) +
  ';return { GODS, ITEMS, EVENTS, NEEDS, POW, L, REV, newGame, enroll, startDay, step, drop, tapAt, buy, shown, freeSlot, slotPos, meltdown };')();
const DT = 1 / 30;

// A player who does one thing every `react` seconds, and believes the thought bubbles (so Loki fools it too).
function act(g) {
  const free = g.kids.filter(k => !k.at && k.stun <= 0);
  for (const k of free) if (k.cry > 0 && S.drop(g, k, 'out') === 'ok') return;
  if (g.ghosts.length) { const p = S.slotPos(g, g.ghosts[0].sid, g.ghosts[0].slot); if (S.tapAt(g, p.x, p.y)) return; }
  const want = free.map(k => [k, S.shown(g, k)]).filter(x => x[1] && x[1] !== 'out').sort((a, b) => a[0].need[a[1]] - b[0].need[b[1]]);
  for (const [k, n] of want) { if (S.drop(g, k, n) === 'ok') return; if (g.lie > 0) return; } // a lie costs the turn
  if (g.puddles.length) S.tapAt(g, g.puddles[0].x, g.puddles[0].y);
}
function play(seed, react, days = 5) { // returns how many whole days were survived
  const g = S.newGame(seed);
  for (let d = 1; d <= days; d++) {
    S.startDay(g);
    for (let next = react; g.phase === 'play';) { S.step(g, DT); if (g.t >= next) { next += react; act(g); } }
    if (g.phase === 'over') return d - 1;
    for (const it of g.shop.slice().sort((a, b) => a.cost - b.cost)) S.buy(g, it.id);
    if (g.offer) S.enroll(g, g.offer[0].id);
    for (const k of g.kids) for (const n of S.NEEDS) assert(Number.isFinite(k.need[n]), 'needs stay numbers');
    assert(Number.isFinite(g.chaos) && Number.isFinite(g.coins));
  }
  return days;
}
const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
const rate = (react, days) => SEEDS.filter(s => play(s, react, days) === days).length / SEEDS.length;
const mean = react => SEEDS.reduce((a, s) => a + play(s, react), 0) / SEEDS.length;

// 1. Doing nothing loses on Monday, every time.
for (const s of SEEDS) assert.strictEqual(play(s, 1e9), 0, 'an idle player does not survive Monday');

// 2. Every power is safe to fire in any room, including an almost empty one.
for (const god of S.GODS) for (let n = 1; n <= 8; n++) {
  const g = S.newGame(n); g.kids = [];
  const me = S.enroll(g, god.id);
  for (const o of S.GODS.filter(x => x !== god).slice(0, n - 1)) S.enroll(g, o.id);
  S.startDay(g); S.meltdown(g, me, 'fun'); S.meltdown(g, me, 'food');
  for (let t = 0; t < 20; t += DT) S.step(g, DT);
  assert(g.log.length > 0 && !g.log.some(l => /undefined|null|NaN|\{/.test(l)), god.id + ' writes a clean log line: ' + g.log.join(' | '));
}

// 3. The rules the player is told about.
{
  const g = S.newGame(7); S.startDay(g); const [a, b, c] = g.kids;
  a.need.food = 10; assert.strictEqual(S.drop(g, a, 'food'), 'ok');
  for (let t = 0; t < 10; t += DT) S.step(g, DT);
  assert(a.need.food > 90 && !a.at, 'a station fills the need and lets the kid go');
  b.need.nap = 99; assert.strictEqual(S.drop(g, b, 'nap'), 'nope', 'a kid who is not tired will not nap');
  assert.strictEqual(S.drop(g, c, 'out'), c.id === 'hades' ? 'ok' : 'innocent');
  b.cry = 8; assert.strictEqual(S.drop(g, b, 'food'), 'crying'); assert.strictEqual(S.drop(g, b, 'out'), 'ok');
  for (let t = 0; t < 3; t += DT) S.step(g, DT);
  assert(b.cry <= 0 && !b.at, 'time-out ends a tantrum');
  g.puddles.push({ x: 100, y: 200, r: 28, life: 9 }); assert.strictEqual(S.tapAt(g, 100, 200), 'mop'); assert.strictEqual(g.puddles.length, 0);
  g.coins = 30; assert(S.buy(g, 's_nap')); assert.strictEqual(g.slots.nap, 3); assert(!S.buy(g, 's_nap'), 'nothing is sold twice');
}

// 4. Balance: a steady hand usually gets through the week, a slow one does not, and nobody is safe.
const fast = rate(.6, 5), steady = rate(1.4, 5), slow = rate(2.5, 5);
console.log(`week survived: fast ${fast.toFixed(2)}  steady ${steady.toFixed(2)}  slow ${slow.toFixed(2)}   mean days: fast ${mean(.6).toFixed(1)} steady ${mean(1.4).toFixed(1)} slow ${mean(2.5).toFixed(1)}`);
assert(fast >= .85, 'a fast player nearly always survives the week');
assert(steady >= .35 && steady <= .9, 'a steady player can survive the week, but not for free');
assert(slow <= .15, 'a slow player does not');
assert(rate(.6, 15) < fast, 'the weeks after the first get harder');
console.log('ok');
