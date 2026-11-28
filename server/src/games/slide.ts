import type { GameCtx, GameEngine, Result } from './types.js';

const N = 4;

/**
 * 数字华容道（15 数码）：4×4 棋盘，点和空格相邻的数字把它滑进空格，最后排成 1~15 顺序。
 * 开局是从完成状态随机滑动 200 步得到的，所以一定有解。用的步数越少得分越高。
 */
export class SlideGame implements GameEngine {
  private pid: string;
  private tiles: number[] = Array.from({ length: N * N }, (_, i) => (i + 1) % (N * N)); // 0 = 空格
  private moves = 0;

  constructor(ctx: GameCtx) {
    this.pid = ctx.players[0].id;
    let blank = N * N - 1;
    let prev = -1;
    for (let k = 0; k < 200 || this.solved; k++) {
      const next = this.near(blank).filter((i) => i !== prev);
      const to = next[Math.floor(Math.random() * next.length)];
      this.tiles[blank] = this.tiles[to];
      this.tiles[to] = 0;
      prev = blank;
      blank = to;
    }
  }

  private near(i: number): number[] {
    const x = i % N;
    const y = Math.floor(i / N);
    const out: number[] = [];
    if (x > 0) out.push(i - 1);
    if (x < N - 1) out.push(i + 1);
    if (y > 0) out.push(i - N);
    if (y < N - 1) out.push(i + N);
    return out;
  }

  private get solved() {
    return this.tiles.every((v, i) => v === (i + 1) % (N * N));
  }

  handleAction(pid: string, a: any): Result {
    if (pid !== this.pid) return { ok: false, error: '你不在本局游戏中' };
    if (a?.type !== 'move') return { ok: false, error: '未知操作' };
    if (this.solved) return { ok: false, error: '游戏已经结束' };
    if (!Number.isInteger(a.index) || a.index < 0 || a.index >= N * N) return { ok: false, error: '位置无效' };
    const blank = this.tiles.indexOf(0);
    if (!this.near(blank).includes(a.index)) return { ok: false, error: '只能移动和空格相邻的数字' };
    this.tiles[blank] = this.tiles[a.index];
    this.tiles[a.index] = 0;
    this.moves++;
    return { ok: true };
  }

  viewFor() {
    return { game: 'slide', size: N, tiles: this.tiles, moves: this.moves, solved: this.solved };
  }

  isOver() {
    return this.solved;
  }

  scores(): Record<string, number> {
    return { [this.pid]: !this.solved ? 0 : this.moves <= 120 ? 3 : this.moves <= 220 ? 2 : 1 };
  }

  dispose() {}
}
