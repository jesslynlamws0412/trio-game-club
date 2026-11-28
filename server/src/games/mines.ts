import type { GameCtx, GameEngine, Result } from './types.js';

const W = 9;
const H = 9;
const MINES = 10;

/**
 * 扫雷：9×9 棋盘藏 10 颗雷。点开格子显示周围 8 格里的雷数，0 会自动连开一片；
 * 可以插旗标记。第一下一定安全（雷在你第一次点开之后才布置，避开那一格和它周围）。
 * 点开全部 71 个安全格就赢（+3），踩雷就输（0）。服务器不会把雷的位置发给你，除非游戏结束。
 */
export class MinesGame implements GameEngine {
  private pid: string;
  private mines: boolean[] | null = null;
  private opened: boolean[] = Array(W * H).fill(false);
  private flags: boolean[] = Array(W * H).fill(false);
  private lost = false;

  constructor(ctx: GameCtx) {
    this.pid = ctx.players[0].id;
  }

  private near(i: number): number[] {
    const x = i % W;
    const y = Math.floor(i / W);
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if ((dx || dy) && nx >= 0 && ny >= 0 && nx < W && ny < H) out.push(ny * W + nx);
      }
    return out;
  }

  private count(i: number) {
    return this.near(i).filter((j) => this.mines![j]).length;
  }

  private place(safe: number) {
    const banned = new Set([safe, ...this.near(safe)]);
    const cells = Array.from({ length: W * H }, (_, i) => i).filter((i) => !banned.has(i));
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    this.mines = Array(W * H).fill(false);
    for (const i of cells.slice(0, MINES)) this.mines[i] = true;
  }

  private get won() {
    return !this.lost && this.mines !== null && this.opened.filter(Boolean).length === W * H - MINES;
  }

  handleAction(pid: string, a: any): Result {
    if (pid !== this.pid) return { ok: false, error: '你不在本局游戏中' };
    if (a?.type !== 'reveal' && a?.type !== 'flag') return { ok: false, error: '未知操作' };
    if (this.lost || this.won) return { ok: false, error: '游戏已经结束' };
    if (!Number.isInteger(a.x) || !Number.isInteger(a.y) || a.x < 0 || a.y < 0 || a.x >= W || a.y >= H) return { ok: false, error: '位置无效' };
    const i = a.y * W + a.x;
    if (this.opened[i]) return { ok: false, error: '这个格子已经打开了' };
    if (a.type === 'flag') {
      this.flags[i] = !this.flags[i];
      return { ok: true };
    }
    if (this.flags[i]) return { ok: false, error: '这个格子插了旗，先取消旗子' };
    if (!this.mines) this.place(i);
    if (this.mines![i]) {
      this.lost = true;
      this.opened[i] = true;
      return { ok: true };
    }
    const stack = [i];
    while (stack.length) {
      const c = stack.pop()!;
      if (this.opened[c] || this.mines![c]) continue;
      this.opened[c] = true;
      this.flags[c] = false;
      if (this.count(c) === 0) stack.push(...this.near(c));
    }
    return { ok: true };
  }

  viewFor() {
    const over = this.lost || this.won;
    // -1 没打开；-2 旗子；0~8 周围雷数；9 雷（结束后才给）；-3 插错旗（结束后才给）
    const cells = Array.from({ length: W * H }, (_, i) => {
      if (this.opened[i]) return this.mines![i] ? 9 : this.count(i);
      if (over && this.mines![i] && !this.flags[i]) return 9;
      if (over && this.flags[i] && !this.mines![i]) return -3;
      return this.flags[i] ? -2 : -1;
    });
    return { game: 'mines', w: W, h: H, cells, minesLeft: MINES - this.flags.filter(Boolean).length, won: this.won, lost: this.lost, over, boom: this.lost ? this.opened.findIndex((o, i) => o && this.mines![i]) : -1 };
  }

  isOver() {
    return this.lost || this.won;
  }

  scores(): Record<string, number> {
    return { [this.pid]: this.won ? 3 : 0 };
  }

  dispose() {}
}
