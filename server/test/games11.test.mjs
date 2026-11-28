// 暗标拍卖：出价保密、同时揭晓、最高价相同流拍、预算限制、结算
// 需要：START_COUNTDOWN_MS=0 AUCTION_REVEAL_MS=150 npm start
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
const socks = await Promise.all([mk(), mk(), mk()]);
const r = await emit(socks[0], 'room:create', { nickname: 'P0', avatar: '🦊', mode: 'trio' });
assert.ok(r.ok, JSON.stringify(r));
for (let i = 1; i < 3; i++) assert.ok((await emit(socks[i], 'room:join', { code: r.code, nickname: 'P' + i, avatar: '🐻' })).ok);
for (const s of socks) await emit(s, 'room:vote', { gameId: 'auction' });
for (const s of socks) await emit(s, 'room:ready', { ready: true });
await wait(80);
assert.ok((await emit(socks[0], 'room:start')).ok);
await until(() => socks.every((s) => s.state?.phase === 'playing'), 3000, '开始');
await wait(60);

const g = (s = socks[0]) => s.state.game;
const bid = (s, amount) => emit(s, 'game:action', { type: 'bid', round: g(s).round, amount });
const nextRound = async (round) => {
  await until(() => g().phase === 'bid' && g().round === round, 3000, '进入第 ' + (round + 1) + ' 轮');
};

assert.equal(g().round, 0);
assert.ok(g().item.value >= 1 && g().item.value <= 10);
assert.deepEqual(Object.values(g().coins), [100, 100, 100]);
assert.equal(g().bids, undefined);
ok('开局：8 轮、每人 100 金币，拍品价值公开');

for (const bad of [-1, 101, 5.5, '5', null]) assert.equal((await bid(socks[0], bad)).ok, false);
assert.equal((await emit(socks[0], 'game:action', { type: 'bid', round: 3, amount: 5 })).ok, false);
ok('出价超出预算 / 负数 / 非整数 / 回合不对，都被拒绝');

const v0 = g().item.value;
assert.ok((await bid(socks[0], 30)).ok);
assert.equal((await bid(socks[0], 40)).ok, false);
await wait(60);
assert.equal(socks[1].state.game.bids, undefined);
assert.equal(socks[1].state.game.myBid, null);
assert.deepEqual(g().answered.length, 1);
ok('出价保密：别人看不到你的出价，不能改价');

assert.ok((await bid(socks[1], 20)).ok);
assert.ok((await bid(socks[2], 10)).ok);
await until(() => g().phase === 'reveal', 2000, '揭晓');
const me = socks[0].state.you;
assert.equal(g().winnerId, me);
assert.equal(g().coins[me], 70);
assert.equal(g().points[me], v0);
ok(`揭晓：最高价 30 的人得拍品（+${v0} 分），付 30 金币`);

await nextRound(1);
assert.ok((await bid(socks[0], 50)).ok);
assert.ok((await bid(socks[1], 50)).ok);
assert.ok((await bid(socks[2], 0)).ok);
await until(() => g().phase === 'reveal', 2000, '揭晓');
assert.equal(g().winnerId, null);
assert.equal(g().coins[me], 70);
ok('最高价相同：流拍，谁也不付钱');

await nextRound(2);
assert.equal((await bid(socks[0], 71)).ok, false);
ok('剩余 70 金币时不能出价 71');

// 后面的回合：第一位每轮出 1，其他人不出（超时前手动出 0）
for (let round = 2; round < 8; round++) {
  await nextRound(round);
  assert.ok((await bid(socks[0], 1)).ok);
  assert.ok((await bid(socks[1], 0)).ok);
  assert.ok((await bid(socks[2], 0)).ok);
  await until(() => g().phase === 'reveal' || g().phase === 'over', 2000, '揭晓');
}
await until(() => socks[0].state.gameOver, 4000, '结束');
const end = socks[0].state;
assert.equal(end.game.ranking[0].id, me);
assert.equal(end.awards[me], 3);
assert.equal(end.game.ranking.length, 3);
ok('结算：拍品价值最高的人第一，+3 分');

for (const s of socks) s.disconnect();
console.log(`\n全部通过（${n} 项）`);
