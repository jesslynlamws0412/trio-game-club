// 接力画画：只看得到手里那一页、书一步步传递、超时补空白、结算与公开
// 需要：START_COUNTDOWN_MS=0 RELAY_DRAW_MS=1500 RELAY_GUESS_MS=1500 RELAY_GRACE_MS=300 npm start
import { io } from 'socket.io-client';
import assert from 'node:assert/strict';

const URL = process.env.URL ?? 'http://localhost:3001';
const emit = (s, ev, data) => new Promise((res) => s.emit(ev, data, res));
const wait = (ms = 100) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 5000, what = '') => {
  const t0 = Date.now();
  while (!fn() && Date.now() - t0 < ms) await wait(20);
  assert.ok(fn(), '等待超时：' + what);
};
let n = 0;
const ok = (msg) => console.log(`  ✓ ${++n}. ${msg}`);
const mk = () => {
  const s = io(URL, { transports: ['websocket'], forceNew: true });
  s.state = null;
  s.on('room:state', (v) => (s.state = v));
  return new Promise((res) => s.on('connect', () => res(s)));
};
const socks = await Promise.all([mk(), mk(), mk()]);
const r = await emit(socks[0], 'room:create', { nickname: 'P0', avatar: '🦊', mode: 'trio' });
assert.ok(r.ok, JSON.stringify(r));
for (let i = 1; i < 3; i++) assert.ok((await emit(socks[i], 'room:join', { code: r.code, nickname: 'P' + i, avatar: '🐻' })).ok);
for (const s of socks) await emit(s, 'room:vote', { gameId: 'relay' });
for (const s of socks) await emit(s, 'room:ready', { ready: true });
await wait(80);
assert.ok((await emit(socks[0], 'room:start')).ok);
await until(() => socks.every((s) => s.state?.phase === 'playing'), 3000, '开始');
await wait(60);

const g = (s) => s.state.game;
const you = (s) => s.state.you;
const stroke = (i) => [{ id: 'a', color: '#7a1f2b', size: 10 + i, points: [[10 * (i + 1), 20], [300, 400 + i]] }];
const waitStep = (step) => until(() => socks.every((s) => g(s).step === step) || socks[0].state.gameOver, 4000, '进入第 ' + (step + 1) + ' 步');

// ── 第 1 步：每人看到自己的词 ──
assert.ok(socks.every((s) => g(s).kind === 'draw' && g(s).prev.kind === 'word' && g(s).prev.text));
const own = socks.map((s) => g(s).prev.text);
assert.equal(new Set(own).size, 3);
assert.ok(socks.every((s) => g(s).books === undefined));
ok('第 1 步：每人只看到自己的词，互不相同，看不到别的书');

assert.equal((await emit(socks[0], 'game:action', { type: 'submit', step: 5, strokes: [] })).ok, false);
assert.equal((await emit(socks[0], 'game:action', { type: 'submit', step: 0, strokes: 'x' })).ok, false);
assert.equal((await emit(socks[0], 'game:action', { type: 'submit', step: 0, strokes: [{ color: 'red', size: 5, points: [[1, 1]] }] })).ok, false);
ok('步骤不对 / 笔画格式错误 / 颜色无效，都被拒绝');

assert.ok((await emit(socks[0], 'game:action', { type: 'submit', step: 0, strokes: stroke(0) })).ok);
assert.equal((await emit(socks[0], 'game:action', { type: 'submit', step: 0, strokes: stroke(0) })).ok, false);
assert.ok((await emit(socks[1], 'game:action', { type: 'submit', step: 0, strokes: stroke(1) })).ok);
// 第三个人不交：等超时，服务器补一幅空白画
await waitStep(1);
ok('超时：没交画的人由服务器补空白，游戏继续');

// ── 第 2 步：看上一个人的画写词 ──
const prevOf = (i) => g(socks[i]).prev;
assert.ok(socks.every((s) => g(s).kind === 'guess' && g(s).prev.kind === 'draw'));
const drawers = socks.map((_, i) => prevOf(i).by);
assert.equal(new Set(drawers).size, 3);
assert.ok(socks.every((s, i) => prevOf(i).by !== you(s)));
ok('第 2 步：每人看到的是别人画的画，不是自己的');
for (let i = 0; i < 3; i++) assert.ok((await emit(socks[i], 'game:action', { type: 'submit', step: 1, text: '写错了' + i })).ok);
await waitStep(2);

// ── 第 3 步：看词作画（内容是上一个人写的词） ──
assert.ok(socks.every((s, i) => g(s).kind === 'draw' && /^写错了/.test(g(s).prev.text)));
for (let i = 0; i < 3; i++) assert.ok((await emit(socks[i], 'game:action', { type: 'submit', step: 2, strokes: stroke(i) })).ok);
await waitStep(3);

// ── 第 4 步：看画写词；书传了一圈，回到原主人手里，他写回自己的原词 ──
assert.ok(socks.every((s, i) => g(s).kind === 'guess' && g(s).prev.kind === 'draw'));
assert.equal((await emit(socks[0], 'game:action', { type: 'submit', step: 3, text: '   ' })).ok, false);
for (let i = 0; i < 3; i++) assert.ok((await emit(socks[i], 'game:action', { type: 'submit', step: 3, text: own[i] })).ok);
await until(() => socks[0].state.gameOver, 4000, '结束');

const end = socks[0].state.game;
assert.equal(end.books.length, 3);
assert.ok(end.books.every((b) => b.length === 5 && b[0].kind === 'word' && b[1].kind === 'draw' && b[2].kind === 'guess' && b[3].kind === 'draw' && b[4].kind === 'guess'));
assert.equal(end.books.filter((b) => b[1].strokes.length === 0).length, 1);
ok('结束：公开 3 本书，每本 5 页（词、画、写、画、写），超时的那一页是空白');

// 每人写回了自己的原词：写的人 +2；每本书里第 3 页的画家 +1 → 每人 3 分
assert.deepEqual(Object.values(end.points), [3, 3, 3]);
ok('计分：写对原词 +2，画那幅画的人 +1，三人同分');

for (const s of socks) s.disconnect();
console.log(`\n全部通过（${n} 项）`);
