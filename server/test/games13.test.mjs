// 黑白棋：开局、合法落子提示、翻面、拒绝非法落子、对电脑和双人对战到结束
// 需要：START_COUNTDOWN_MS=0 npm start
import { io } from 'socket.io-client';
import assert from 'node:assert/strict';

const URL = process.env.URL ?? 'http://localhost:3001';
const emit = (s, ev, data) => new Promise((res) => s.emit(ev, data, res));
const wait = (ms = 100) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 4000, what = '') => {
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

async function start(mode, count) {
  const list = await Promise.all(Array.from({ length: count }, mk));
  const r = await emit(list[0], 'room:create', { nickname: 'P0', avatar: '🦊', mode });
  assert.ok(r.ok, JSON.stringify(r));
  for (let i = 1; i < count; i++) assert.ok((await emit(list[i], 'room:join', { code: r.code, nickname: 'P' + i, avatar: '🐻' })).ok);
  for (const s of list) await emit(s, 'room:vote', { gameId: 'reversi' });
  for (const s of list) await emit(s, 'room:ready', { ready: true });
  await wait(80);
  assert.ok((await emit(list[0], 'room:start')).ok);
  await until(() => list.every((s) => s.state?.phase === 'playing'), 3000, '开始');
  await wait(60);
  return list;
}
const count = (v, c) => v.cells.filter((x) => x === c).length;

// ── 对电脑 ──
{
  const [me] = await start('solo', 1);
  const v = me.state.game;
  assert.equal(v.size, 8);
  assert.deepEqual([count(v, 0), count(v, 1)], [2, 2]);
  assert.equal(v.turnId, me.state.you);
  assert.deepEqual([...v.legal].sort((a, b) => a - b), [19, 26, 37, 44]);
  ok('开局：8×8，黑白各 2 子，黑先，4 个合法落子点（19/26/37/44）');

  assert.equal((await emit(me, 'game:action', { type: 'place', x: 0, y: 0 })).ok, false);
  assert.equal((await emit(me, 'game:action', { type: 'place', x: 3, y: 3 })).ok, false);
  assert.equal((await emit(me, 'game:action', { type: 'place', x: 8, y: 0 })).ok, false);
  ok('不夹子 / 已有棋子 / 越界，都被拒绝');

  assert.ok((await emit(me, 'game:action', { type: 'place', x: 3, y: 2 })).ok); // index 19
  await wait(60);
  const w = me.state.game;
  assert.equal(w.cells.filter((c) => c >= 0).length, 6); // 4 颗开局子 + 我的 1 颗 + 电脑的 1 颗
  ok('我落子后，电脑立刻应手（棋盘上共 6 颗子）');

  for (let k = 0; k < 80 && !me.state.gameOver; k++) {
    const g = me.state.game;
    if (g.turnId === me.state.you && g.legal.length) {
      const i = g.legal[0];
      assert.ok((await emit(me, 'game:action', { type: 'place', x: i % 8, y: Math.floor(i / 8) })).ok);
    }
    await wait(30);
  }
  await until(() => me.state.gameOver, 4000, '结束');
  const e = me.state.game;
  assert.equal(e.over, true);
  assert.ok(count(e, 0) + count(e, 1) <= 64);
  const mine = me.state.you;
  const expected = e.draw ? 1 : e.winnerId === mine ? 3 : 0;
  assert.equal(me.state.awards[mine], expected);
  ok(`对电脑打完：黑 ${count(e, 0)} : 白 ${count(e, 1)}，${e.draw ? '平局 +1' : e.winnerId === mine ? '你赢 +3' : '你输 0'}`);
  me.disconnect();
}

// ── 双人对战 ──
{
  const list = await start('duo', 2);
  const byTurn = () => list.find((s) => s.state.you === list[0].state.game.turnId);
  const other = list.find((s) => s !== byTurn());
  assert.equal((await emit(other, 'game:action', { type: 'place', x: 3, y: 2 })).ok, false);
  ok('双人：不是你的回合不能落子');
  assert.ok((await emit(byTurn(), 'game:action', { type: 'place', x: 3, y: 2 })).ok);
  await wait(60);
  assert.equal(list[0].state.game.cells[19], 0);
  assert.equal(list[0].state.game.cells[27], 0); // 被夹住的白子翻成黑
  assert.equal(list[0].state.game.turnId, other.state.you);
  ok('落子后被夹住的棋子翻面，并轮到对手');
  for (let k = 0; k < 200 && !list[0].state.gameOver; k++) {
    const g = list[0].state.game;
    const s = byTurn();
    if (!s) break;
    const i = g.legal[k % g.legal.length];
    assert.ok((await emit(s, 'game:action', { type: 'place', x: i % 8, y: Math.floor(i / 8) })).ok);
    await wait(25);
  }
  await until(() => list[0].state.gameOver, 4000, '结束');
  const e = list[0].state.game;
  const total = Object.values(list[0].state.awards).reduce((a, b) => a + b, 0);
  assert.equal(total, e.draw ? 2 : 3);
  ok(`双人打完：黑 ${count(e, 0)} : 白 ${count(e, 1)}，${e.draw ? '平局各 +1' : '胜者 +3'}`);
  for (const s of list) s.disconnect();
}
console.log(`\n全部通过（${n} 项）`);
