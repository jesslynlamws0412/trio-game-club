import type { GameCtx, GameEngine, Result } from './types.js';

const ROUNDS = 20;
/** 颜色：名称（显示成文字）和色值（显示成字的颜色） */
const COLORS = [
  { id: 'red', name: '红', hex: '#d93f23' },
  { id: 'blue', name: '蓝', hex: '#2a5bd7' },
  { id: 'green', name: '绿', hex: '#17806f' },
  { id: 'yellow', name: '黄', hex: '#d99a00' },
  { id: 'purple', name: '紫', hex: '#7b4fa0' },
];

/**
 * 颜色反应挑战（斯特鲁普）：屏幕上出现一个颜色的字，但字的颜色常常和字义不一样（比如用蓝色写的“红”）。
 * 你要选出字的“颜色”，而不是字的意思。共 20 题，只给当前这一题，答案由服务器判断。
 * 答对 17 题以上 +3，13 题以上 +2，9 题以上 +1。
 */
export class StroopGame implements GameEngine {
  private pid: string;
  private rounds: { word: number; ink: number }[];
  private round = 0;
  private correct = 0;
  private last: { ok: boolean; ink: string } | null = null;

  constructor(ctx: GameCtx) {
    this.pid = ctx.players[0].id;
    this.rounds = Array.from({ length: ROUNDS }, () => {
      const ink = Math.floor(Math.random() * COLORS.length);
      // 七成的题字义和颜色不同，最有迷惑性
      const word = Math.random() < 0.7 ? (ink + 1 + Math.floor(Math.random() * (COLORS.length - 1))) % COLORS.length : ink;
      return { word, ink };
    });
  }

  handleAction(pid: string, a: any): Result {
    if (pid !== this.pid) return { ok: false, error: '你不在本局游戏中' };
    if (a?.type !== 'answer') return { ok: false, error: '未知操作' };
    if (this.round >= ROUNDS) return { ok: false, error: '游戏已经结束' };
    if (a.round !== this.round) return { ok: false, error: '回合已经切换' };
    const choice = COLORS.findIndex((c) => c.id === a.color);
    if (choice < 0) return { ok: false, error: '颜色无效' };
    const r = this.rounds[this.round];
    const ok = choice === r.ink;
    if (ok) this.correct++;
    this.last = { ok, ink: COLORS[r.ink].name };
    this.round++;
    return { ok: true };
  }

  viewFor() {
    const over = this.round >= ROUNDS;
    const r = this.rounds[Math.min(this.round, ROUNDS - 1)];
    return {
      game: 'stroop',
      round: this.round,
      total: ROUNDS,
      correct: this.correct,
      word: over ? null : COLORS[r.word].name,
      hex: over ? null : COLORS[r.ink].hex,
      choices: COLORS.map((c) => ({ id: c.id, hex: c.hex })),
      last: this.last,
      over,
    };
  }

  isOver() {
    return this.round >= ROUNDS;
  }

  scores(): Record<string, number> {
    return { [this.pid]: this.correct >= 17 ? 3 : this.correct >= 13 ? 2 : this.correct >= 9 ? 1 : 0 };
  }

  dispose() {}
}
