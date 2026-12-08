// Rules and fairness check, no browser needed: node test.js
// Runs the code between //<SIM> and //</SIM> in index.html untouched.
const fs = require('fs'), assert = require('assert'), html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const S = new Function(html.slice(html.indexOf('//<SIM>'), html.indexOf('//</SIM>')) + ';return { MG, BOT, botInput, advance, rng };')();
const IDS = Object.keys(S.MG), N = 200;
const idle = () => ({ down: false, hold: false, x: 0, y: 0, dx: 0, dy: 0, pressed: false, released: false, taps: [] });
const start = (id, L, seed) => { const s = S.MG[id].init(L, S.rng(seed)); s.t = 0; s.res = null; return s; };
const finish = (id, s, input = idle) => { let res; while (!res) res = S.advance(S.MG[id], s, 1 / 60, input(s)); return res; };

// One demo at 60 frames a second. pace = how fast the game is running; player(s, frame) gives that frame's input.
function play(id, L, seed, pace, player) {
  const s = start(id, L, seed); let res, n = 0;
  while (!res && n++ < 4000) res = S.advance(S.MG[id], s, pace / 60, player(s, n));
  return res;
}
const rate = (id, L, pace, make, n = N) => { let w = 0; for (let i = 1; i <= n; i++) if (play(id, L, i * 7919 + L, pace, make()) === 'win') w++; return w / n; };
const bot = id => () => s => S.botInput(id, s);
// A person: sees the world 250 ms late, knows where their own finger is, and needs 0.45 s to find their feet.
// Dino and High Jump are timed by anticipation, so they get the slow start but not the lag.
const OWN = { flappy: ['gy'], invaders: ['ix'], tetris: ['off'], golf: ['hx', 'hy'] };
const person = id => () => {
  const lag = id === 'dino' || id === 'jump' ? 0 : 15, seen = [];
  return (s, n) => {
    seen.push(JSON.stringify(s)); if (seen.length > lag + 1) seen.shift();
    if (n / 60 < .45 || seen.length <= lag) return idle();
    const p = JSON.parse(seen[0]); for (const k of OWN[id] || []) p[k] = s[k]; if (s.ly) p.ly = s.ly;
    return S.botInput(id, p);
  };
};

// 1. Every demo can be won at every level, even at the fastest the game ever runs.
// 2. Doing nothing always loses. The agent cannot do this on its own.
assert.strictEqual(IDS.length, 12, 'twelve demos, as advertised');
for (const id of IDS) for (const L of [1, 2, 3]) {
  for (const pace of [1, 2.1]) assert.strictEqual(rate(id, L, pace, bot(id)), 1, `${id} level ${L} at ${pace}x: the bot wins every time`);
  assert.strictEqual(rate(id, L, 1, () => idle), 0, `${id} level ${L}: doing nothing never wins`);
}
// 3. The first two levels are fair to a person. Only the last one may ask for more than reactions.
const PACES = [[1, 1], [2, 1.35], [2, 1.55], [3, 1.7], [3, 2]], table = [];
for (const id of IDS) {
  const row = PACES.map(([L, pace]) => rate(id, L, pace, person(id), 100));
  assert(row[0] === 1 && row[1] === 1 && row[2] >= .95, `${id}: someone with 250 ms reactions wins levels 1 and 2 (got ${row})`);
  table.push(id.padEnd(9) + row.map(r => String(Math.round(r * 100)).padStart(8) + '%').join(''));
}
// 4. Rock paper scissors is won by losing. A draw or a win costs the demo.
for (let a = 0; a < 3; a++) for (let k = 0; k < 3; k++) {
  const s = start('rps', 1, 5); s.a = a; s.t = s.rev + .1; const b = s.btn.find(b => b.k === k);
  assert.strictEqual(S.MG.rps.step(s, 1 / 60, { taps: [{ x: b.x + 10, y: b.y + 10 }] }), (k + 1) % 3 === a ? 'win' : 'lose', `agent ${S.MG.rps.K[a]}, you ${S.MG.rps.K[k]}`);
}
// 5. Every quiz question has one blank and one fix, and the fix is not also offered as a wrong answer.
for (const q of S.MG.quiz.Q) assert(q[0].split('___').length === 2 && q[3].length === 3 && new Set([q[2], ...q[3]]).size === 4, 'quiz: ' + q[0]);
for (let i = 1; i <= 100; i++) {
  const s = start('quiz', 2, i), tap = o => { const c = JSON.parse(JSON.stringify(s)), b = c.btn.find(b => (b.o === s.ok) === o); return S.MG.quiz.step(c, 1 / 60, { taps: [{ x: b.x + 9, y: b.y + 9 }] }); };
  assert.strictEqual(s.btn.filter(b => b.o === s.ok).length, 1); assert.strictEqual(tap(true), 'win'); assert.strictEqual(tap(false), 'lose');
}
// 6. The bar: left alone the agent hits it, and lowered to the floor the investors notice.
{
  const hands = h => Object.assign(idle(), { down: h, hold: h }), up = start('jump', 1, 3), down = start('jump', 1, 3);
  assert.strictEqual(finish('jump', up), 'lose'); assert(up.crash, 'an untouched bar is hit');
  assert.strictEqual(finish('jump', down, () => hands(true)), 'lose'); assert(down.obv, 'a bar held all the way down is obvious');
}
// 7. A cactus hidden too early is back up in time to be hit.
{
  const s = start('dino', 1, 9), first = s.c[0];
  S.advance(S.MG.dino, s, 1 / 60, Object.assign(idle(), { taps: [{ x: first.x, y: 280 }] }));
  assert.strictEqual(finish('dino', s), 'lose'); assert.strictEqual(s.hit, first);
}
// 8. The Tetris floor is a loop: a full turn of 320 px is the same floor.
{ const s = start('tetris', 1, 4), g = S.MG.tetris.gap(s); s.off += 320; assert.strictEqual(S.MG.tetris.gap(s), g); s.off -= 640; assert.strictEqual(S.MG.tetris.gap(s), g); }
// 9. Golf: the ball stops where sim() says it will, and an unmoved hole is never in the way.
for (let i = 1; i <= 100; i++) { const s = start('golf', 2, i); assert.strictEqual(finish('golf', s), 'lose'); assert(Math.hypot(s.bx - s.ex, s.by - s.ey) < 2, 'prediction within 2 px'); }
// 10. A tapped mine hops somewhere safe: never under the cursor, never onto a cleared square.
for (let i = 1; i <= 300; i++) { const s = start('mines', 3, i); assert.strictEqual(finish('mines', s, s => S.botInput('mines', s)), 'win'); assert(s.mines.every(m => m.c >= 0 && !s.rev[m.c]), 'no mine on a cleared square'); }
// 11. The snake eats what is put in front of it, then turns a right angle with at least five squares of room.
for (let i = 1; i <= 100; i++) {
  const s = start('snake', 2, i), d = s.d.slice(), h = s.body[0]; s.apple = [h[0] + d[0] * 2, h[1] + d[1] * 2];
  while (!s.eaten) assert(!S.advance(S.MG.snake, s, 1 / 60, idle()), 'still alive on the way to the apple');
  const hd = s.body[0], room = s.d[0] > 0 ? 9 - hd[0] : s.d[0] < 0 ? hd[0] : s.d[1] > 0 ? 9 - hd[1] : hd[1];
  assert(s.d[0] * d[0] + s.d[1] * d[1] === 0, 'a right-angle turn'); assert(room >= 5, 'room after the turn: ' + room);
}
console.log('win rate of a person with 250 ms reactions\n' + ' '.repeat(9) + PACES.map(([L, p]) => `L${L} ${p}x`.padStart(9)).join('') + '\n' + table.join('\n'));
console.log('ok');
