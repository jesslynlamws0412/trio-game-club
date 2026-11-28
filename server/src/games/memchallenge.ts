import type { GameCtx, GameEngine, Result } from './types.js';

export type MemKind = 'digits' | 'pattern' | 'simon';

const CFG: Record<MemKind, { lives: number; maxLevel: number; thresholds: [number, number, number] }> = {
  digits: { lives: 3, maxLevel: 12, thresholds: [4, 6, 8] }, // 过了几关得 +1 / +2 / +3
  pattern: { lives: 3, maxLevel: 12, thresholds: [3, 5, 7] },
  simon: { lives: 1, maxLevel: 20, thresholds: [4, 7, 10] },
};

const rand = (n: number) => Math.floor(Math.random() * n);
// 展示时长的缩放系数：测试时设成很小的数，正常是 1
const SCALE = Number(process.env.MEM_SHOW_SCALE ?? 1);
const ms = (v: number) => Math.max(30, Math.round(v * SCALE));

/**
 * 记忆挑战（单人）：先“展示”一段内容，再让你复述。每过一关内容变长，答错扣一条命，命用完结束。
 *  - digits 数字记忆：展示一串数字，限时后隐藏，输入刚才的数字。
 *  - pattern 图案记忆：方格里有几格亮起，隐藏后依次点出它们（顺序不限）。
 *  - simon 记忆顺序：四种颜色按顺序亮起，按同样的顺序点出来；答错就结束。
 * 展示的内容只在展示阶段发给客户端，答案由服务器判断。
 */
export class MemChallengeGame implements GameEngine {
  private pid: string;
  private cfg;
  private level = 1;
  private lives: number;
  private phase: 'show' | 'input' | 'over' = 'show';
  private digits = '';
  private cells = new Set<number>();
  private tapped = new Set<number>();
  private grid = 3;
  private seq: number[] = [];
  private pos = 0;
  private showMs = 0;
  private showUntil = 0;
  private last: { ok: boolean; answer?: string } | null = null;
  private timer: NodeJS.Timeout | null = null;

  constructor(private ctx: GameCtx, private kind: MemKind) {
    this.pid = ctx.players[0].id;
    this.cfg = CFG[kind];
    this.lives = this.cfg.lives;
    this.startLevel();
  }

  private startLevel() {
    this.tapped.clear();
    this.pos = 0;
    const L = this.level;
    if (this.kind === 'digits') {
      const len = L + 2;
      this.digits = Array.from({ length: len }, () => rand(10)).join('');
      this.showMs = ms(900 + len * 650);
    } else if (this.kind === 'pattern') {
      this.grid = L <= 3 ? 3 : L <= 7 ? 4 : 5;
      const k = Math.min(L + 2, Math.floor(this.grid * this.grid * 0.6));
      this.cells = new Set();
      while (this.cells.size < k) this.cells.add(rand(this.grid * this.grid));
      this.showMs = ms(1400 + k * 250);
    } else {
      this.seq = Array.from({ length: L + 1 }, () => rand(4));
      this.showMs = ms(800 + this.seq.length * 650);
    }
    this.phase = 'show';
    this.showUntil = Date.now() + this.showMs;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.phase === 'show') {
        this.phase = 'input';
        this.ctx.notify();
      }
    }, this.showMs);
  }

  private passed() {
    this.level++;
    this.last = { ok: true };
    if (this.level > this.cfg.maxLevel) this.finish();
    else this.startLevel();
  }

  private failed(answer?: string) {
    this.lives--;
    this.last = { ok: false, answer };
    if (this.lives <= 0) this.finish();
    else this.startLevel(); // 同一关换一组新内容再来
  }

  private finish() {
    this.phase = 'over';
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  handleAction(pid: string, a: any): Result {
    if (pid !== this.pid) return { ok: false, error: '你不在本局游戏中' };
    if (this.phase === 'over') return { ok: false, error: '游戏已经结束' };
    if (this.phase !== 'input') return { ok: false, error: '还在展示中，请先记住' };
    if (this.kind === 'digits') {
      if (a?.type !== 'answer' || typeof a.text !== 'string' || !/^\d{1,20}$/.test(a.text)) return { ok: false, error: '请输入数字' };
      if (a.text === this.digits) this.passed();
      else this.failed(this.digits);
      return { ok: true };
    }
    if (a?.type !== 'tap') return { ok: false, error: '未知操作' };
    if (this.kind === 'pattern') {
      if (!Number.isInteger(a.index) || a.index < 0 || a.index >= this.grid * this.grid) return { ok: false, error: '位置无效' };
      if (this.tapped.has(a.index)) return { ok: false, error: '这一格已经点过了' };
      if (!this.cells.has(a.index)) this.failed();
      else {
        this.tapped.add(a.index);
        if (this.tapped.size === this.cells.size) this.passed();
      }
      return { ok: true };
    }
    if (!Number.isInteger(a.color) || a.color < 0 || a.color > 3) return { ok: false, error: '颜色无效' };
    if (a.color !== this.seq[this.pos]) this.failed();
    else if (++this.pos === this.seq.length) this.passed();
    return { ok: true };
  }

  viewFor() {
    const showing = this.phase === 'show';
    return {
      game: 'mem',
      kind: this.kind,
      phase: this.phase,
      level: this.level,
      lives: this.lives,
      maxLevel: this.cfg.maxLevel,
      done: this.level - 1,
      grid: this.grid,
      // 内容只在展示阶段发出
      digits: showing && this.kind === 'digits' ? this.digits : null,
      cells: showing && this.kind === 'pattern' ? [...this.cells] : null,
      seq: showing && this.kind === 'simon' ? this.seq : null,
      seqLen: this.seq.length,
      cellCount: this.cells.size,
      tapped: [...this.tapped],
      pos: this.pos,
      showMs: this.showMs,
      showEndsInMs: showing ? Math.max(0, this.showUntil - Date.now()) : 0,
      last: this.last,
    };
  }

  isOver() {
    return this.phase === 'over';
  }

  scores(): Record<string, number> {
    const done = this.level - 1;
    const [a, b, c] = this.cfg.thresholds;
    return { [this.pid]: done >= c ? 3 : done >= b ? 2 : done >= a ? 1 : 0 };
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer);
  }
}
