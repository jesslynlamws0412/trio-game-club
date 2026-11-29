// 电脑对手单元测试（UNO / 大富翁）：座位补齐、打法规则、整局能自动打完、牌不会凭空多出或消失。
// 运行：npx tsx server/test/cpu.unit.ts
import assert from 'node:assert/strict';

process.env.CPU_DELAY_MS = '0';
process.env.MONOPOLY_MAX_ROUNDS = '8';
const { UnoGame } = await import('../src/games/uno.js');
const { MonopolyGame } = await import('../src/games/monopoly.js');
const { BOARD } = await import('../src/data/board.js');

let n = 0;
const ok = (m: string) => console.log(`  ✓ ${++n}. ${m}`);
const tick = () => new Promise((r) => setTimeout(r, 1));
const solo = [{ id: 'h', nickname: '真人' }];
const ctx = (players = solo) => ({ players, rotation: 0, notify: () => {} });

/** 真人用超时代走（保守打法），电脑自己走；直到结束或超过步数上限 */
async function playOut(g: any, isOver: () => boolean, check?: () => void, limit = 5000) {
  for (let i = 0; i < limit && !isOver(); i++) {
    if (g.cpu && g.cpu.whose() === 'h') g.onIdle();
    await tick();
    check?.();
  }
  return isOver();
}

// ───── UNO ─────
{
  const g: any = new UnoGame(ctx());
  assert.deepEqual(g.ids, ['h', 'cpu1', 'cpu2']);
  assert.equal(g.nameOf.cpu1, 'CPU 1');
  g.dispose();
  ok('UNO 单人：自动加入 2 个电脑（cpu1、cpu2）');

  const g2: any = new UnoGame(ctx([{ id: 'a', nickname: 'A' }, { id: 'b', nickname: 'B' }]));
  assert.deepEqual(g2.ids, ['a', 'b']);
  g2.dispose();
  ok('UNO 双人：不加电脑');
}

{
  // 下家只剩 1 张：电脑优先出 +2 卡他，而不是普通数字牌
  const g: any = new UnoGame(ctx());
  g.dispose();
  g.turn = 1; // cpu1，下家是 cpu2
  g.dir = 1;
  g.color = 'r';
  g.discard.push({ id: 900, color: 'r', kind: '5' });
  g.hands.cpu1 = [{ id: 901, color: 'r', kind: '7' }, { id: 902, color: 'r', kind: 'd2' }, { id: 903, color: 'b', kind: '1' }];
  g.hands.cpu2 = [{ id: 904, color: 'g', kind: '3' }];
  g.cpuStep();
  assert.equal(g.top.id, 902);
  assert.equal(g.hands.cpu2.length, 3);
  ok('UNO 电脑：下家快出完时出 +2 卡住他');
}

{
  // 没有威胁时留着万能牌，先出普通牌
  for (let k = 0; k < 20; k++) {
    const g: any = new UnoGame(ctx());
    g.dispose();
    g.turn = 1;
    g.color = 'y';
    g.discard.push({ id: 900, color: 'y', kind: '2' });
    g.hands.cpu1 = [{ id: 911, color: 'w', kind: 'wild' }, { id: 912, color: 'w', kind: 'w4' }, { id: 913, color: 'y', kind: '4' }];
    g.hands.cpu2 = Array.from({ length: 6 }, (_, i) => ({ id: 920 + i, color: 'g', kind: '3' }));
    g.cpuStep();
    assert.equal(g.top.id, 913);
  }
  ok('UNO 电脑：下家牌多时留着万能牌，先出普通牌（20 次随机都一样）');
}

{
  // 万能牌的颜色选自己最多的颜色
  const g: any = new UnoGame(ctx());
  g.dispose();
  g.turn = 1;
  g.color = 'y';
  g.discard.push({ id: 900, color: 'y', kind: '2' });
  g.hands.cpu1 = [{ id: 931, color: 'w', kind: 'wild' }, { id: 932, color: 'b', kind: '1' }, { id: 933, color: 'b', kind: '8' }];
  g.cpuStep();
  assert.equal(g.top.id, 931);
  assert.equal(g.color, 'b');
  ok('UNO 电脑：万能牌改成自己手里最多的颜色');
}

{
  // 整局：真人超时代走、电脑自己走，一直到有人出完；全程 108 张牌不多不少
  for (let k = 0; k < 5; k++) {
    const g: any = new UnoGame(ctx());
    const total = () => Object.values(g.hands).reduce((s: number, h: any) => s + h.length, 0) + g.deck.length + g.discard.length;
    const done = await playOut(g, () => g.isOver(), () => assert.equal(total(), 108));
    g.dispose();
    assert.ok(done, '一局 UNO 应该在步数上限内打完');
    assert.ok(g.winner);
  }
  ok('UNO 整局：5 局都能自动打完，全程牌数始终是 108 张');
}

// ───── 大富翁 ─────
{
  const g: any = new MonopolyGame(ctx());
  assert.deepEqual(g.ps.map((p: any) => p.id), ['h', 'cpu1', 'cpu2']);
  g.dispose();
  const g2: any = new MonopolyGame(ctx([{ id: 'a', nickname: 'A' }, { id: 'b', nickname: 'B' }]));
  assert.deepEqual(g2.ps.map((p: any) => p.id), ['a', 'b', 'cpu1']);
  g2.dispose();
  const g3: any = new MonopolyGame(ctx([{ id: 'a', nickname: 'A' }, { id: 'b', nickname: 'B' }, { id: 'c', nickname: 'C' }]));
  assert.equal(g3.ps.length, 3);
  assert.ok(!g3.ps.some((p: any) => p.id.startsWith('cpu')));
  g3.dispose();
  ok('大富翁：单人补 2 个电脑、双人补 1 个、三人不补');
}

{
  const buyable = BOARD.findIndex((t: any) => t.kind === 'prop');
  const price = (BOARD[buyable] as any).price;
  const setup = (cash: number) => {
    const g: any = new MonopolyGame(ctx());
    g.dispose();
    g.turn = 1;
    g.phase = 'buy';
    g.pendingBuy = buyable;
    g.cur.cash = cash;
    return g;
  };
  const rich = setup(price + 500);
  rich.cpuStep();
  assert.equal(rich.owner[buyable], 'cpu1');
  const poor = setup(price + 50);
  poor.cpuStep();
  assert.equal(poor.owner[buyable], null);
  const completes = setup(price + 50);
  for (const j of completes.group(buyable)) if (j !== buyable) completes.owner[j] = 'cpu1';
  completes.cpuStep();
  assert.equal(completes.owner[buyable], 'cpu1');
  ok('大富翁电脑：钱够留备用金就买；钱紧就放弃；能凑齐同色组时只要买得起就买');
}

{
  // 拥有整组且钱多：先盖房，再掷骰
  const g: any = new MonopolyGame(ctx());
  g.dispose();
  g.turn = 1;
  const first = BOARD.findIndex((t: any) => t.kind === 'prop');
  for (const j of g.group(first)) g.owner[j] = 'cpu1';
  g.cur.cash = 2000;
  g.cpuStep();
  assert.equal(g.group(first).reduce((s: number, j: number) => s + g.level[j], 0), 1);
  assert.equal(g.phase, 'roll');
  ok('大富翁电脑：拥有整组且现金充裕时先盖房');
}

{
  // 真人破产：只剩电脑时游戏立即结束
  const g: any = new MonopolyGame(ctx());
  g.dispose();
  g.charge(g.ps[0], 999999, null);
  assert.equal(g.phase, 'over');
  ok('大富翁：真人破产、只剩电脑时游戏直接结束');
}

{
  // 整局：最多 8 回合
  for (let k = 0; k < 3; k++) {
    const g: any = new MonopolyGame(ctx());
    const done = await playOut(g, () => g.isOver());
    g.dispose();
    assert.ok(done, '一局大富翁应该在步数上限内结束');
    assert.equal(g.final.ranking.length, 3);
  }
  ok('大富翁整局：3 局都能自动打到结束并排名');
}

{
  // dispose 之后电脑不会再动
  let calls = 0;
  const g: any = new UnoGame({ players: solo, rotation: 1, notify: () => calls++ }); // rotation 1 → cpu1 先手
  g.dispose();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(calls, 0);
  ok('结束/中止游戏（dispose）后，电脑的计时器被清掉，不再行动');
}

console.log(`\n全部 ${n} 项通过`);
