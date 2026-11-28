import type { GameCtx, GameEngine, Result } from './types.js';

const N = 8;
const CPU = 'cpu';
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
// 位置权重：四个角最值钱，紧挨着角的格子（送角）最危险
const WEIGHT = [
  [100, -20, 10, 5, 5, 10, -20, 100],
  [-20, -50, -2, -2, -2, -2, -50, -20],
  [10, -2, 1, 1, 1, 1, -2, 10],
  [5, -2, 1, 0, 0, 1, -2, 5],
  [5, -2, 1, 0, 0, 1, -2, 5],
  [10, -2, 1, 1, 1, 1, -2, 10],
  [-20, -50, -2, -2, -2, -2, -50, -20],
  [100, -20, 10, 5, 5, 10, -20, 100],
];

/**
 * 黑白棋（Reversi）：8×8，黑先。落子必须夹住对方的棋子（横、竖、斜），被夹住的全部翻面。
 * 没有可落的位置时自动跳过；双方都无子可下或棋盘下满，数子多的人获胜。
 * 一个人玩时对手是电脑（抢角、避免送角的简单策略，不会作弊）。获胜 +3，平局各 +1，输 0。
 */
export class ReversiGame implements GameEngine {
  private seats: [string, string];
  private cells: number[] = Array(N * N).fill(-1); // -1 空；0 黑；1 白
  private turn: 0 | 1 = 0;
  private last: number | null = null;
  private passed: 0 | 1 | null = null; // 刚刚被跳过的一方
  private finished = false;

  constructor(ctx: GameCtx) {
    const ids = ctx.players.map((p) => p.id);
    const pair: [string, string] = ids.length === 1 ? [ids[0], CPU] : [ids[0], ids[1]];
    this.seats = ctx.rotation % 2 === 0 ? pair : [pair[1], pair[0]];
    this.cells[3 * N + 3] = 1;
    this.cells[4 * N + 4] = 1;
    this.cells[3 * N + 4] = 0;
    this.cells[4 * N + 3] = 0;
    this.maybeCpu();
  }

  /** 在 (x,y) 落下 seat 的子会翻哪些格子（空数组 = 不能落） */
  private flips(x: number, y: number, seat: number): number[] {
    if (this.cells[y * N + x] !== -1) return [];
    const out: number[] = [];
    for (const [dx, dy] of DIRS) {
      const run: number[] = [];
      let cx = x + dx;
      let cy = y + dy;
      while (cx >= 0 && cy >= 0 && cx < N && cy < N && this.cells[cy * N + cx] === 1 - seat) {
        run.push(cy * N + cx);
        cx += dx;
        cy += dy;
      }
      if (run.length && cx >= 0 && cy >= 0 && cx < N && cy < N && this.cells[cy * N + cx] === seat) out.push(...run);
    }
    return out;
  }

  private moves(seat: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < N * N; i++) if (this.flips(i % N, Math.floor(i / N), seat).length) out.push(i);
    return out;
  }

  private count(seat: number) {
    return this.cells.filter((c) => c === seat).length;
  }

  /** 落子并翻面，然后决定下一个该谁（对方无子可下就跳过；双方都没有就结束） */
  private play(i: number) {
    const x = i % N;
    const y = Math.floor(i / N);
    const seat = this.turn;
    for (const f of this.flips(x, y, seat)) this.cells[f] = seat;
    this.cells[i] = seat;
    this.last = i;
    this.passed = null;
    const other = (1 - seat) as 0 | 1;
    if (this.moves(other).length) this.turn = other;
    else if (this.moves(seat).length) this.passed = other; // 对方跳过，我继续
    else this.finished = true;
  }

  handleAction(pid: string, a: any): Result {
    if (!this.seats.includes(pid)) return { ok: false, error: '你不在本局游戏中' };
    if (a?.type !== 'place') return { ok: false, error: '未知操作' };
    if (this.finished) return { ok: false, error: '这一局已经结束' };
    if (this.seats[this.turn] !== pid) return { ok: false, error: '还没轮到你' };
    if (!Number.isInteger(a.x) || !Number.isInteger(a.y) || a.x < 0 || a.y < 0 || a.x >= N || a.y >= N) return { ok: false, error: '位置无效' };
    if (!this.flips(a.x, a.y, this.turn).length) return { ok: false, error: '这里不能落子：必须夹住对方的棋子' };
    this.play(a.y * N + a.x);
    this.maybeCpu();
    return { ok: true };
  }

  /** 轮到电脑就一直下，直到轮到真人或结束（真人被跳过时电脑要连下） */
  private maybeCpu() {
    while (!this.finished && this.seats[this.turn] === CPU) this.play(this.choose());
  }

  /** 玩家长时间不动：替他下一步 */
  onIdle() {
    if (this.finished) return;
    this.play(this.choose());
    this.maybeCpu();
  }

  /** 位置权重加翻面数；同分随机，电脑不会每局都一样 */
  private choose(): number {
    const seat = this.turn;
    let best = -Infinity;
    let pool: number[] = [];
    for (const i of this.moves(seat)) {
      const s = WEIGHT[Math.floor(i / N)][i % N] * 3 + this.flips(i % N, Math.floor(i / N), seat).length;
      if (s > best) {
        best = s;
        pool = [i];
      } else if (s === best) pool.push(i);
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private get winnerSeat(): number | null {
    if (!this.finished) return null;
    const a = this.count(0);
    const b = this.count(1);
    return a === b ? null : a > b ? 0 : 1;
  }

  viewFor() {
    const w = this.winnerSeat;
    return {
      game: 'reversi',
      size: N,
      cells: this.cells,
      seats: this.seats,
      marks: ['黑', '白'],
      counts: [this.count(0), this.count(1)],
      turnId: this.finished ? null : this.seats[this.turn],
      legal: this.finished ? [] : this.moves(this.turn),
      last: this.last,
      passedId: this.passed === null ? null : this.seats[this.passed],
      winnerId: w === null ? null : this.seats[w],
      draw: this.finished && w === null,
      over: this.finished,
      cpu: this.seats.includes(CPU),
    };
  }

  isOver() {
    return this.finished;
  }

  scores(): Record<string, number> {
    const w = this.winnerSeat;
    const s: Record<string, number> = {};
    for (const id of this.seats) if (id !== CPU) s[id] = this.finished && w === null ? 1 : w !== null && this.seats[w] === id ? 3 : 0;
    return s;
  }

  dispose() {}
}
