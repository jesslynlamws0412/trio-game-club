import type { GameCtx, GameEngine, Result } from './types.js';

const N = 4;
type Dir = 'left' | 'right' | 'up' | 'down';

/**
 * 2048：4×4 棋盘，滑动方向，相同数字相撞合并。每次有效滑动后服务器随机冒出一个 2（90%）或 4。
 * 没有空格也没有可合并的相邻数字时结束。得分 = 所有合并出的数字之和。
 */
export class Game2048 implements GameEngine {
  private pid: string;
  private grid: number[] = Array(N * N).fill(0);
  private score = 0;
  private moves = 0;
  private finished = false;

  constructor(ctx: GameCtx) {
    this.pid = ctx.players[0].id;
    this.spawn();
    this.spawn();
  }

  private spawn() {
    const empty = this.grid.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
    if (!empty.length) return;
    this.grid[empty[Math.floor(Math.random() * empty.length)]] = Math.random() < 0.9 ? 2 : 4;
  }

  /** 把一行（已按滑动方向排好）向前压紧并合并，返回新行和这一行得到的分数 */
  private squash(line: number[]): { line: number[]; gain: number } {
    const nums = line.filter((v) => v);
    const out: number[] = [];
    let gain = 0;
    for (let i = 0; i < nums.length; i++) {
      if (nums[i] === nums[i + 1]) {
        out.push(nums[i] * 2);
        gain += nums[i] * 2;
        i++;
      } else out.push(nums[i]);
    }
    while (out.length < N) out.push(0);
    return { line: out, gain };
  }

  /** 沿 dir 滑动后的新棋盘（不修改当前棋盘） */
  private slide(dir: Dir, grid = this.grid): { grid: number[]; gain: number } {
    const next = [...grid];
    let gain = 0;
    for (let k = 0; k < N; k++) {
      // 第 k 行（左右滑）或第 k 列（上下滑），按“滑向的那一头在最前面”的顺序取格子
      const idx = Array.from({ length: N }, (_, j) =>
        dir === 'left' ? k * N + j : dir === 'right' ? k * N + (N - 1 - j) : dir === 'up' ? j * N + k : (N - 1 - j) * N + k,
      );
      const r = this.squash(idx.map((i) => grid[i]));
      idx.forEach((i, j) => (next[i] = r.line[j]));
      gain += r.gain;
    }
    return { grid: next, gain };
  }

  private get stuck() {
    return (['left', 'right', 'up', 'down'] as Dir[]).every((d) => this.slide(d).grid.every((v, i) => v === this.grid[i]));
  }

  handleAction(pid: string, a: any): Result {
    if (pid !== this.pid) return { ok: false, error: '你不在本局游戏中' };
    if (a?.type !== 'move') return { ok: false, error: '未知操作' };
    if (this.finished) return { ok: false, error: '游戏已经结束' };
    if (!['left', 'right', 'up', 'down'].includes(a.dir)) return { ok: false, error: '方向无效' };
    const r = this.slide(a.dir);
    if (r.grid.every((v, i) => v === this.grid[i])) return { ok: false, error: '这个方向动不了' };
    this.grid = r.grid;
    this.score += r.gain;
    this.moves++;
    this.spawn();
    if (this.stuck) this.finished = true;
    return { ok: true };
  }

  viewFor() {
    return { game: 'g2048', size: N, grid: this.grid, score: this.score, best: Math.max(...this.grid), moves: this.moves, over: this.finished };
  }

  isOver() {
    return this.finished;
  }

  scores(): Record<string, number> {
    return { [this.pid]: this.score >= 5000 ? 3 : this.score >= 2000 ? 2 : this.score >= 600 ? 1 : 0 };
  }

  dispose() {}
}
