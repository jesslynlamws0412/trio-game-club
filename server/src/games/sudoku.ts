import type { GameCtx, GameEngine, Result } from './types.js';

const CLUES = 38;

/** 一个数填在 i 位置是否违反行 / 列 / 宫规则（忽略 i 自己） */
function conflicts(grid: number[], i: number, v: number): boolean {
  const r = Math.floor(i / 9);
  const c = i % 9;
  for (let k = 0; k < 9; k++) {
    if (k !== c && grid[r * 9 + k] === v) return true;
    if (k !== r && grid[k * 9 + c] === v) return true;
  }
  const br = r - (r % 3);
  const bc = c - (c % 3);
  for (let y = br; y < br + 3; y++) for (let x = bc; x < bc + 3; x++) if ((y !== r || x !== c) && grid[y * 9 + x] === v) return true;
  return false;
}

/** 随机填满一个合法的数独终盘（回溯，每格的候选数随机排序） */
function fill(grid: number[], i = 0): boolean {
  if (i === 81) return true;
  const order = [1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => Math.random() - 0.5);
  for (const v of order) {
    if (conflicts(grid, i, v)) continue;
    grid[i] = v;
    if (fill(grid, i + 1)) return true;
  }
  grid[i] = 0;
  return false;
}

/**
 * 数独：9×9，每行、每列、每个 3×3 宫都填满 1~9 且不重复。开局已有 38 个数字（不能改）。
 * 服务器按规则检查，填满且全部合法就赢（+3）；不会把答案发给你。
 */
export class SudokuGame implements GameEngine {
  private pid: string;
  private given: boolean[] = Array(81).fill(false);
  private grid: number[] = Array(81).fill(0);
  private moves = 0;

  constructor(ctx: GameCtx) {
    this.pid = ctx.players[0].id;
    fill(this.grid);
    const keep = new Set(Array.from({ length: 81 }, (_, i) => i).sort(() => Math.random() - 0.5).slice(0, CLUES));
    for (let i = 0; i < 81; i++) {
      if (keep.has(i)) this.given[i] = true;
      else this.grid[i] = 0;
    }
  }

  private get solved() {
    return this.grid.every((v, i) => v && !conflicts(this.grid, i, v));
  }

  handleAction(pid: string, a: any): Result {
    if (pid !== this.pid) return { ok: false, error: '你不在本局游戏中' };
    if (a?.type !== 'set') return { ok: false, error: '未知操作' };
    if (this.solved) return { ok: false, error: '游戏已经结束' };
    if (!Number.isInteger(a.index) || a.index < 0 || a.index > 80) return { ok: false, error: '位置无效' };
    if (!Number.isInteger(a.value) || a.value < 0 || a.value > 9) return { ok: false, error: '请填 1~9，0 表示清除' };
    if (this.given[a.index]) return { ok: false, error: '这是题目给的数字，不能修改' };
    this.grid[a.index] = a.value;
    this.moves++;
    return { ok: true };
  }

  viewFor() {
    return { game: 'sudoku', grid: this.grid, given: this.given, moves: this.moves, solved: this.solved };
  }

  isOver() {
    return this.solved;
  }

  scores(): Record<string, number> {
    return { [this.pid]: this.solved ? 3 : 0 };
  }

  dispose() {}
}
