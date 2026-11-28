import type { GameCtx, GameEngine, Result } from './types.js';

const LOW = 0;
const HIGH = 100;

interface Step {
  by: string;
  n: number;
  /** high = 炸弹比这个数大；low = 炸弹比这个数小；boom = 踩中 */
  res: 'high' | 'low' | 'boom';
}

/**
 * 数字炸弹：服务器在 1~99 里藏一颗炸弹。玩家轮流报一个数，范围越缩越小，
 * 报中炸弹的人出局（0 分），其余人各 +2。范围只剩一个数时，轮到的人直接踩中。
 */
export class BombGame implements GameEngine {
  private ids: string[];
  private order: string[];
  private secret = 1 + Math.floor(Math.random() * (HIGH - 1));
  private lo = LOW;
  private hi = HIGH;
  private turn = 0;
  private log: Step[] = [];
  private loser: string | null = null;

  constructor(ctx: GameCtx) {
    this.ids = ctx.players.map((p) => p.id);
    const k = ctx.rotation % this.ids.length;
    this.order = [...this.ids.slice(k), ...this.ids.slice(0, k)];
  }

  private get current() {
    return this.order[this.turn % this.order.length];
  }

  handleAction(pid: string, a: any): Result {
    if (!this.ids.includes(pid)) return { ok: false, error: '你不在本局游戏中' };
    if (a?.type !== 'guess') return { ok: false, error: '未知操作' };
    if (this.loser) return { ok: false, error: '游戏已经结束' };
    if (pid !== this.current) return { ok: false, error: '还没轮到你' };
    const n = a.n;
    if (!Number.isInteger(n) || n <= this.lo || n >= this.hi) {
      return { ok: false, error: `请输入 ${this.lo + 1} 到 ${this.hi - 1} 之间的整数` };
    }
    if (n === this.secret) {
      this.log.push({ by: pid, n, res: 'boom' });
      this.loser = pid;
      return { ok: true };
    }
    if (n < this.secret) {
      this.lo = n;
      this.log.push({ by: pid, n, res: 'high' });
    } else {
      this.hi = n;
      this.log.push({ by: pid, n, res: 'low' });
    }
    this.turn++;
    // 只剩一个可报的数：下一位必踩，直接结算
    if (this.hi - this.lo === 2) {
      this.log.push({ by: this.current, n: this.lo + 1, res: 'boom' });
      this.loser = this.current;
    }
    return { ok: true };
  }

  /** 超时：报范围里最小的数（不偷看炸弹） */
  onIdle() {
    if (this.loser) return;
    this.handleAction(this.current, { type: 'guess', n: this.lo + 1 });
  }

  viewFor() {
    return {
      game: 'bomb',
      lo: this.lo,
      hi: this.hi,
      turnId: this.loser ? null : this.current,
      log: this.log,
      loserId: this.loser,
      secret: this.loser ? this.secret : null,
      over: !!this.loser,
    };
  }

  isOver() {
    return !!this.loser;
  }

  scores(): Record<string, number> {
    return Object.fromEntries(this.ids.map((id) => [id, this.loser && id !== this.loser ? 2 : 0]));
  }

  dispose() {}
}
