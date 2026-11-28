// 数字炸弹：范围缩小、踩中结算、拒绝非法操作、保密
// 需要：START_COUNTDOWN_MS=0 npm start
import { io } from 'socket.io-client';
import assert from 'node:assert/strict';

const URL = process.env.URL ?? 'http://localhost:3001';
const emit = (s, ev, data) => new Promise((res) => s.emit(ev, data, res));
const wait = (ms = 100) => new Promise((r) => setTimeout(r, ms));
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
for (const s of socks) await emit(s, 'room:vote', { gameId: 'bomb' });
for (const s of socks) await emit(s, 'room:ready', { ready: true });
await wait(80);
assert.ok((await emit(socks[0], 'room:start')).ok);
for (let i = 0; i < 100 && !socks.every((s) => s.state?.phase === 'playing'); i++) await wait(30);
await wait(60);

const g = () => socks[0].state.game;
const byTurn = () => socks.find((s) => s.state.you === g().turnId);
assert.equal(g().secret, null);
assert.deepEqual([g().lo, g().hi], [0, 100]);
ok('开局：范围 0~100，炸弹位置不下发');

const other = socks.find((s) => s !== byTurn());
assert.equal((await emit(other, 'game:action', { type: 'guess', n: 50 })).ok, false);
for (const bad of [0, 100, 50.5, '50', null]) assert.equal((await emit(byTurn(), 'game:action', { type: 'guess', n: bad })).ok, false);
ok('不是你的回合 / 范围外 / 非整数，都被拒绝');

// 二分法一路报下去：只要范围里不止一个数，就报最小的数，直到有人踩中
for (let k = 0; k < 120 && !socks[0].state.gameOver; k++) {
  const before = g();
  const res = await emit(byTurn(), 'game:action', { type: 'guess', n: before.lo + 1 });
  assert.ok(res.ok, JSON.stringify(res));
  await wait(40);
}
const end = socks[0].state;
assert.equal(end.gameOver, true);
assert.ok(end.game.loserId && Number.isInteger(end.game.secret));
const awards = end.awards;
assert.equal(awards[end.game.loserId], 0);
assert.equal(Object.values(awards).filter((v) => v === 2).length, 2);
ok(`踩中炸弹 ${end.game.secret}：踩中者 0 分，其余两人各 +2`);

for (const s of socks) s.disconnect();
console.log(`\n全部通过（${n} 项）`);
