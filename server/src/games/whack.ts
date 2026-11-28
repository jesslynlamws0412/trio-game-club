import type { GameCtx, GameEngine, Result } from './types.js';

const HOLES = 9;
const TOTAL_MS = Number(process.env.WHACK_TOTAL_MS ?? 30_000);
const TOLERANCE_MS = 250; // 网络延迟的余量

interface Mole {
  hole: number;
  at: number; // 冒头的时刻（相对开局，毫秒）
  dur: number; // 停留多久
  gold: boolean;
  hit: boolean;
}

/**
 * 打地鼠：30 秒，9 个洞，地鼠随机冒头，越到后面停留越短。点中普通地鼠 +1，金色地鼠 +3。
 * 冒头的时间表在开局时由服务器定好，每一下点击都由服务器按时间核对（没有地鼠的时候点洞算打空）。
 * 得分 25 以上 +3，15 以上 +2，8 以上 +1。
 */
export class WhackGame implements GameEngine {
  private pid: string;
  private moles: Mole[] = [];
  private startedAt = Date.now();
  private score = 0;
  private misses = 0;
  private finished = false;
  private timer: NodeJS.Timeout;

  constructor(private ctx: GameCtx) {
    this.pid = ctx.players[0].id;
    let t = 1200;
    let prev = -1;
    while (t < TOTAL_MS - 800) {
      let hole = Math.floor(Math.random() * HOLES);
      if (hole === prev) hole = (hole + 1 + Math.floor(Math.random() * (HOLES - 1))) % HOLES;
      prev = hole;
      const p = t / TOTAL_MS; // 越往后越快
      this.moles.push({ hole, at: t, dur: Math.round(1100 - 450 * p), gold: Math.random() < 0.12, hit: false });
      t += Math.round(700 - 300 * p + Math.random() * 200);
    }
    this.timer = setTimeout(() => {
      this.finished = true;
      this.ctx.notify();
    }, TOTAL_MS + 400);
  }

  handleAction(pid: string, a: any): Result {
    if (pid !== this.pid) return { ok: false, error: '你不在本局游戏中' };
    if (a?.type !== 'whack') return { ok: false, error: '未知操作' };
    if (this.finished) return { ok: false, error: '游戏已经结束' };
    if (!Number.isInteger(a.hole) || a.hole < 0 || a.hole >= HOLES) return { ok: false, error: '位置无效' };
    const now = Date.now() - this.startedAt;
    const m = this.moles.find((x) => x.hole === a.hole && !x.hit && now >= x.at - TOLERANCE_MS && now <= x.at + x.dur + TOLERANCE_MS);
    if (m) {
      m.hit = true;
      this.score += m.gold ? 3 : 1;
    } else this.misses++;
    return { ok: true };
  }

  viewFor() {
    return {
      game: 'whack',
      holes: HOLES,
      totalMs: TOTAL_MS,
      elapsedMs: Math.min(Date.now() - this.startedAt, TOTAL_MS),
      // 时间表（客户端按它画出地鼠）；已经打中的标记 hit，不再显示
      moles: this.moles.map((m, i) => ({ id: i, hole: m.hole, at: m.at, dur: m.dur, gold: m.gold, hit: m.hit })),
      score: this.score,
      misses: this.misses,
      over: this.finished,
    };
  }

  isOver() {
    return this.finished;
  }

  scores(): Record<string, number> {
    return { [this.pid]: this.score >= 25 ? 3 : this.score >= 15 ? 2 : this.score >= 8 ? 1 : 0 };
  }

  dispose() {
    clearTimeout(this.timer);
  }
}
