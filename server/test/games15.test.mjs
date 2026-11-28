// 单人街机：数字记忆、图案记忆、记忆顺序、迷宫、打地鼠、贪吃蛇、颜色反应
// 需要：START_COUNTDOWN_MS=0 MEM_SHOW_SCALE=0.03 WHACK_TOTAL_MS=4000 npm start
import { io } from 'socket.io-client';
import assert from 'node:assert/strict';

const URL = process.env.URL ?? 'http://localhost:3001';
const emit = (s, ev, data) => new Promise((res) => s.emit(ev, data, res));
const wait = (ms = 100) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 6000, what = '') => {
  const t0 = Date.now();
  while (!fn() && Date.now() - t0 < ms) await wait(10);
  assert.ok(fn(), '等待超时：' + what);
};
let n = 0;
const ok = (msg) => console.log(`  ✓ ${++n}. ${msg}`);

async function start(gameId) {
  const s = io(URL, { transports: ['websocket'], forceNew: true });
  s.state = null;
  s.on('room:state', (v) => (s.state = v));
  await new Promise((res) => s.on('connect', res));
  const r = await emit(s, 'room:create', { nickname: 'P0', avatar: '🦊', mode: 'solo' });
  assert.ok(r.ok, JSON.stringify(r));
  await emit(s, 'room:vote', { gameId });
  await emit(s, 'room:ready', { ready: true });
  await wait(80);
  assert.ok((await emit(s, 'room:start')).ok);
  await until(() => s.state?.phase === 'playing', 3000, '开始');
  await wait(30);
  return s;
}
const act = (s, a) => emit(s, 'game:action', a);
const g = (s) => s.state.game;
const input = (s) => until(() => g(s).phase === 'input' || g(s).phase === 'over', 3000, '进入作答阶段');

// ───── 数字记忆 ─────
{
  const s = await start('digits');
  assert.equal(g(s).phase, 'show');
  let secret = g(s).digits;
  assert.match(secret, /^\d{3}$/);
  assert.equal((await act(s, { type: 'answer', text: secret })).ok, false); // 展示阶段不能作答
  await input(s);
  assert.equal(g(s).digits, null);
  ok('数字记忆：展示阶段给数字，作答阶段不再下发；展示时不能作答');
  for (let level = 1; level <= 4; level++) {
    assert.equal(g(s).level, level);
    assert.ok((await act(s, { type: 'answer', text: secret })).ok);
    await wait(40);
    if (level < 4) {
      assert.equal(g(s).level, level + 1);
      secret = g(s).digits;
      assert.equal(secret.length, level + 3);
      await input(s);
    }
  }
  assert.equal(g(s).done, 4);
  // 连错 3 次
  for (let k = 0; k < 3; k++) {
    await until(() => g(s).phase === 'input', 3000, '作答阶段');
    assert.ok((await act(s, { type: 'answer', text: '999999999999' })).ok);
    await wait(40);
  }
  await until(() => s.state.gameOver, 3000, '结算');
  assert.equal(g(s).lives, 0);
  assert.equal(s.state.awards[s.state.you], 1); // 过了 4 关
  ok('数字记忆：答对 4 关，每关多一位；答错 3 次结束，过 4 关 +1 分');
  s.disconnect();
}

// ───── 图案记忆 ─────
{
  const s = await start('pattern');
  const cells = g(s).cells;
  assert.ok(Array.isArray(cells) && cells.length === 3);
  await input(s);
  assert.equal(g(s).cells, null);
  const wrong = [...Array(9).keys()].find((i) => !cells.includes(i));
  assert.ok((await act(s, { type: 'tap', index: cells[0] })).ok);
  assert.equal((await act(s, { type: 'tap', index: cells[0] })).ok, false);
  await wait(30);
  assert.deepEqual(g(s).tapped, [cells[0]]);
  assert.ok((await act(s, { type: 'tap', index: wrong })).ok); // 点错：扣命，换一组
  await wait(40);
  assert.equal(g(s).lives, 2);
  assert.equal(g(s).level, 1);
  ok('图案记忆：点对记录，重复点被拒绝；点错扣一条命并换一组新图案');
  for (let level = 1; level <= 3; level++) {
    await until(() => g(s).phase === 'show' || g(s).phase === 'input', 2000, '新一关');
    const shown = g(s).cells ?? null;
    let target = shown;
    if (!target) await wait(60); // 如果已经错过展示，就用点错来结束这一关
    await until(() => g(s).phase === 'input', 3000, '作答');
    if (target) for (const i of target) assert.ok((await act(s, { type: 'tap', index: i })).ok);
    else break;
    await wait(40);
  }
  assert.ok(g(s).level >= 2);
  ok('图案记忆：点出全部亮过的格子即过关');
  s.disconnect();
}

// ───── 记忆顺序 ─────
{
  const s = await start('simon');
  let seq = g(s).seq;
  assert.equal(seq.length, 2);
  await input(s);
  for (let level = 1; level <= 5; level++) {
    for (const c of seq) assert.ok((await act(s, { type: 'tap', color: c })).ok);
    await wait(40);
    assert.equal(g(s).level, level + 1);
    seq = g(s).seq;
    assert.equal(seq.length, level + 2);
    await input(s);
  }
  assert.equal(g(s).done, 5);
  const wrong = (seq[0] + 1) % 4;
  assert.ok((await act(s, { type: 'tap', color: wrong })).ok);
  await until(() => s.state.gameOver, 3000, '结算');
  assert.equal(s.state.awards[s.state.you], 1);
  ok('记忆顺序：过 5 关，序列每关变长；点错就结束，过 4 关以上 +1 分');
  s.disconnect();
}

// ───── 迷宫 ─────
{
  const s = await start('maze');
  const v = g(s);
  const N = v.size;
  assert.equal(v.wall[N + 1], 0);
  assert.equal(v.pos, N + 1);
  assert.equal((await act(s, { type: 'move', dir: 'up' })).ok, false); // 起点上面是外墙
  // 广度优先找出路
  const prev = new Map([[v.pos, null]]);
  const q = [v.pos];
  const dirs = { up: -N, down: N, left: -1, right: 1 };
  while (q.length) {
    const c = q.shift();
    if (c === v.exit) break;
    for (const [d, off] of Object.entries(dirs)) {
      const nx = c + off;
      if (!v.wall[nx] && !prev.has(nx)) {
        prev.set(nx, [c, d]);
        q.push(nx);
      }
    }
  }
  assert.ok(prev.has(v.exit), '迷宫必须有路');
  const path = [];
  for (let c = v.exit; prev.get(c); c = prev.get(c)[0]) path.unshift(prev.get(c)[1]);
  ok(`迷宫：21×21，起点出口之间有一条 ${path.length} 步的路；撞墙被拒绝`);
  for (const d of path) assert.ok((await act(s, { type: 'move', dir: d })).ok);
  await until(() => s.state.gameOver, 3000, '结算');
  assert.equal(g(s).solved, true);
  assert.equal(g(s).steps, path.length);
  assert.equal(s.state.awards[s.state.you], 3);
  ok('迷宫：走出迷宫，步数一致，用时在 60 秒内 +3 分');
  s.disconnect();
}

// ───── 打地鼠 ─────
{
  const s = await start('whack');
  const v = g(s);
  assert.ok(v.moles.length >= 1 && v.moles.every((m) => m.hole >= 0 && m.hole < 9));
  const first = v.moles[0];
  assert.equal((await act(s, { type: 'whack', hole: 9 })).ok, false);
  // 地鼠还没冒头时点它的洞：打空
  assert.ok((await act(s, { type: 'whack', hole: first.hole })).ok);
  await wait(20);
  assert.equal(g(s).misses, 1);
  // 等它冒头再打（本地时钟 = 服务器已过时间 + 本地流逝）
  const t0 = Date.now() - g(s).elapsedMs;
  await wait(Math.max(0, first.at + 80 - (Date.now() - t0)));
  assert.ok((await act(s, { type: 'whack', hole: first.hole })).ok);
  await wait(20);
  assert.equal(g(s).score, first.gold ? 3 : 1);
  assert.equal(g(s).moles[0].hit, true);
  assert.ok((await act(s, { type: 'whack', hole: first.hole })).ok); // 同一只不能打两次
  await wait(20);
  assert.equal(g(s).score, first.gold ? 3 : 1);
  ok('打地鼠：冒头前点是打空，冒头后点中得分，同一只地鼠不能重复得分');
  await until(() => s.state.gameOver, 8000, '时间到');
  assert.equal(g(s).over, true);
  assert.equal(s.state.awards[s.state.you], 0);
  ok('打地鼠：时间到自动结算（得分不够 8 分，0 分）');
  s.disconnect();
}

// ───── 贪吃蛇 ─────
{
  const s = await start('snake');
  assert.equal(g(s).body.length, 3);
  assert.equal((await act(s, { type: 'turn', dir: 'diagonal' })).ok, false);
  const x0 = g(s).body[0][0];
  await until(() => g(s).body[0][0] > x0, 3000, '蛇自己往前走');
  ok('贪吃蛇：服务器计时，蛇自己向前移动；非法方向被拒绝');
  assert.ok((await act(s, { type: 'turn', dir: 'left' })).ok); // 反向被忽略，不会掉头
  await wait(400);
  assert.ok(g(s).body[0][0] > x0);
  ok('贪吃蛇：直接掉头的指令被忽略');
  await until(() => s.state.gameOver, 8000, '撞墙结束');
  assert.equal(g(s).over, true);
  assert.equal((await act(s, { type: 'turn', dir: 'up' })).ok, false);
  ok(`贪吃蛇：撞墙结束，吃到 ${g(s).score} 个，+${s.state.awards[s.state.you]} 分`);
  s.disconnect();
}

// ───── 颜色反应 ─────
{
  const s = await start('stroop');
  assert.equal(g(s).choices.length, 5);
  assert.equal((await act(s, { type: 'answer', round: 5, color: 'red' })).ok, false);
  assert.equal((await act(s, { type: 'answer', round: 0, color: 'pink' })).ok, false);
  for (let r = 0; r < 20; r++) {
    const v = g(s);
    assert.equal(v.round, r);
    const right = v.choices.find((c) => c.hex === v.hex).id;
    const wrong = v.choices.find((c) => c.id !== right).id;
    assert.ok((await act(s, { type: 'answer', round: r, color: r < 17 ? right : wrong })).ok);
    await wait(15);
  }
  await until(() => s.state.gameOver, 3000, '结算');
  assert.equal(g(s).correct, 17);
  assert.equal(s.state.awards[s.state.you], 3);
  ok('颜色反应：答对 17 题 → +3 分；颜色无效 / 回合不对被拒绝');
  s.disconnect();
}
console.log(`\n全部通过（${n} 项）`);
