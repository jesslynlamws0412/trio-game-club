// 单人益智：数字华容道、2048、扫雷、数独
// 需要：START_COUNTDOWN_MS=0 npm start
import { io } from 'socket.io-client';
import assert from 'node:assert/strict';

const URL = process.env.URL ?? 'http://localhost:3001';
const emit = (s, ev, data) => new Promise((res) => s.emit(ev, data, res));
const wait = (ms = 100) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 4000, what = '') => {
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
  await wait(40);
  return s;
}
const act = (s, a) => emit(s, 'game:action', a);
const g = (s) => s.state.game;

// ───── 数字华容道 ─────
{
  const s = await start('slide');
  const v = g(s);
  assert.equal(v.tiles.length, 16);
  assert.deepEqual([...v.tiles].sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i));
  const inv = v.tiles.filter((x) => x).reduce((c, x, i, a) => c + a.slice(i + 1).filter((y) => y < x).length, 0);
  const blankRowFromBottom = 4 - Math.floor(v.tiles.indexOf(0) / 4);
  assert.equal((inv + blankRowFromBottom) % 2, 1, '开局必须有解');
  assert.equal(v.solved, false);
  ok('华容道：16 格含空格，开局有解（逆序数奇偶校验）');

  const blank = v.tiles.indexOf(0);
  const far = v.tiles.findIndex((_, i) => Math.abs((i % 4) - (blank % 4)) + Math.abs(Math.floor(i / 4) - Math.floor(blank / 4)) > 1);
  assert.equal((await act(s, { type: 'move', index: far })).ok, false);
  assert.equal((await act(s, { type: 'move', index: 99 })).ok, false);
  const near = blank % 4 > 0 ? blank - 1 : blank + 1;
  assert.ok((await act(s, { type: 'move', index: near })).ok);
  await wait(40);
  assert.equal(g(s).tiles[near], 0);
  assert.equal(g(s).moves, 1);
  assert.ok((await act(s, { type: 'move', index: blank })).ok); // 滑回去
  await wait(40);
  assert.deepEqual(g(s).tiles, v.tiles);
  ok('华容道：不相邻 / 越界被拒绝；滑动后空格移动，滑回去恢复原样');
  s.disconnect();
}

// ───── 2048 ─────
{
  const s = await start('g2048');
  assert.equal(g(s).grid.filter((x) => x).length, 2);
  assert.equal((await act(s, { type: 'move', dir: 'sideways' })).ok, false);
  ok('2048：开局 2 个方块，非法方向被拒绝');
  let last = 0;
  const dirs = ['left', 'up', 'right', 'down'];
  for (let k = 0; k < 4000 && !g(s).over; k++) {
    await act(s, { type: 'move', dir: dirs[k % 4] });
    await wait(1);
    const v = g(s);
    assert.ok(v.score >= last);
    assert.ok(v.grid.every((x) => x === 0 || (x & (x - 1)) === 0), '方块都是 2 的幂');
    last = v.score;
  }
  await until(() => g(s).over, 3000, '2048 结束');
  assert.equal((await act(s, { type: 'move', dir: 'left' })).ok, false);
  const expect = last >= 5000 ? 3 : last >= 2000 ? 2 : last >= 600 ? 1 : 0;
  await until(() => s.state.gameOver, 3000, '房间结算');
  assert.equal(s.state.awards[s.state.you], expect);
  ok(`2048：转圈乱滑直到无路可走，得分 ${last}（最大 ${g(s).best}）→ +${expect}`);
  s.disconnect();
}

// ───── 扫雷 ─────
{
  const s = await start('mines');
  assert.ok(g(s).cells.every((c) => c === -1));
  assert.equal(g(s).minesLeft, 10);
  assert.ok((await act(s, { type: 'flag', x: 8, y: 8 })).ok);
  await wait(30);
  assert.equal(g(s).cells[80], -2);
  assert.equal((await act(s, { type: 'reveal', x: 8, y: 8 })).ok, false);
  assert.ok((await act(s, { type: 'flag', x: 8, y: 8 })).ok); // 取消
  assert.equal((await act(s, { type: 'reveal', x: 9, y: 0 })).ok, false);
  ok('扫雷：插旗 / 取消；插旗的格子不能点开；越界被拒绝');

  assert.ok((await act(s, { type: 'reveal', x: 4, y: 4 })).ok);
  await wait(40);
  const v = g(s);
  assert.equal(v.over, false);
  assert.ok(v.cells[4 * 9 + 4] === 0, '第一下一定安全，且周围没有雷（会连开一片）');
  assert.ok(v.cells.filter((c) => c >= 0).length > 1);
  assert.ok(!v.cells.includes(9), '游戏结束前不发雷的位置');
  ok('扫雷：第一下安全并连开一片，雷的位置不下发');

  for (let i = 0; i < 81 && !g(s).over; i++) {
    if (g(s).cells[i] === -1) {
      await act(s, { type: 'reveal', x: i % 9, y: Math.floor(i / 9) });
      await wait(1);
    }
  }
  await until(() => g(s).over, 3000, '扫雷结束');
  const e = g(s);
  await until(() => s.state.gameOver, 3000, '房间结算');
  if (e.won) {
    assert.equal(e.cells.filter((c) => c >= 0 && c < 9).length, 71);
    assert.equal(s.state.awards[s.state.you], 3);
  } else {
    assert.ok(e.lost && e.boom >= 0);
    assert.equal(e.cells.filter((c) => c === 9).length, 10);
    assert.equal(s.state.awards[s.state.you], 0);
  }
  ok(`扫雷：逐格点开直到结束，${e.won ? '赢（+3）' : '踩雷，公开 10 颗雷（0 分）'}`);
  s.disconnect();
}

// ───── 数独 ─────
{
  const s = await start('sudoku');
  const v = g(s);
  assert.equal(v.given.filter(Boolean).length, 38);
  assert.ok(v.grid.every((x, i) => (v.given[i] ? x >= 1 && x <= 9 : x === 0)));
  const gi = v.given.indexOf(true);
  assert.equal((await act(s, { type: 'set', index: gi, value: 5 })).ok, false);
  const ei = v.given.indexOf(false);
  assert.equal((await act(s, { type: 'set', index: ei, value: 10 })).ok, false);
  assert.equal((await act(s, { type: 'set', index: 81, value: 1 })).ok, false);
  ok('数独：38 个题目数字，不能修改；非法值 / 越界被拒绝');

  // 在测试里自己回溯求解一遍，再逐格填入
  const grid = [...v.grid];
  const bad = (i, x) => {
    const r = Math.floor(i / 9), c = i % 9;
    for (let k = 0; k < 9; k++) if ((k !== c && grid[r * 9 + k] === x) || (k !== r && grid[k * 9 + c] === x)) return true;
    for (let y = r - (r % 3); y < r - (r % 3) + 3; y++) for (let xx = c - (c % 3); xx < c - (c % 3) + 3; xx++) if ((y !== r || xx !== c) && grid[y * 9 + xx] === x) return true;
    return false;
  };
  const solve = (i = 0) => {
    while (i < 81 && grid[i]) i++;
    if (i === 81) return true;
    for (let x = 1; x <= 9; x++) {
      if (bad(i, x)) continue;
      grid[i] = x;
      if (solve(i + 1)) return true;
    }
    grid[i] = 0;
    return false;
  };
  assert.ok(solve(), '服务器出的题必须有解');
  ok('数独：服务器出的题有解');
  for (let i = 0; i < 81; i++) if (!v.given[i]) assert.ok((await act(s, { type: 'set', index: i, value: grid[i] })).ok);
  await until(() => g(s).solved, 3000, '解出');
  await until(() => s.state.gameOver, 3000, '房间结算');
  assert.equal(s.state.awards[s.state.you], 3);
  assert.equal((await act(s, { type: 'set', index: ei, value: 1 })).ok, false);
  ok('数独：填满且合法 → 解出，+3 分，结束后不能再改');
  s.disconnect();
}
console.log(`\n全部通过（${n} 项）`);
