import type { GameCtx, GameEngine, Result } from './types.js';

const N = 16;
type Dir = 'up' | 'down' | 'left' | 'right';
const V: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

/**
 * 贪吃蛇：16×16 的格子，蛇自己往前走（服务器计时，每吃一个食物就加快一点），你用方向键 / 滑动改变方向。
 * 撞墙或咬到自己就结束。得分 = 吃到的食物数；15 个以上 +3，8 个以上 +2，3 个以上 +1。
 */
export class SnakeGame implements GameEngine {
  private pid: string;
  private body: [number, number][] = [[8, 8], [7, 8], [6, 8]]; // 头在前
  private dir: Dir = 'right';
  private queued: Dir | null = null; // 一个节拍内最多记一次转向，避免连按掉头
  private food: [number, number] = [12, 8];
  private score = 0;
  private finished = false;
  private timer: NodeJS.Timeout | null = null;

  constructor(private ctx: GameCtx) {
    this.pid = ctx.players[0].id;
    this.placeFood();
    this.timer = setTimeout(() => this.tick(), 900); // 留一点准备时间
  }

  private placeFood() {
    const free: [number, number][] = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!this.body.some(([bx, by]) => bx === x && by === y)) free.push([x, y]);
    this.food = free.length ? free[Math.floor(Math.random() * free.length)] : [-1, -1];
  }

  private tick() {
    if (this.finished) return;
    if (this.queued) {
      this.dir = this.queued;
      this.queued = null;
    }
    const [dx, dy] = V[this.dir];
    const head: [number, number] = [this.body[0][0] + dx, this.body[0][1] + dy];
    const eating = head[0] === this.food[0] && head[1] === this.food[1];
    const tail = eating ? this.body : this.body.slice(0, -1); // 不吃东西时尾巴会让出一格
    if (head[0] < 0 || head[1] < 0 || head[0] >= N || head[1] >= N || tail.some(([x, y]) => x === head[0] && y === head[1])) {
      this.finished = true;
      this.timer = null;
      this.ctx.notify();
      return;
    }
    this.body = [head, ...tail];
    if (eating) {
      this.score++;
      this.placeFood();
      if (this.food[0] < 0) this.finished = true; // 铺满整个棋盘
    }
    this.ctx.notify();
    if (!this.finished) this.timer = setTimeout(() => this.tick(), Math.max(70, 170 - this.score * 5));
  }

  handleAction(pid: string, a: any): Result {
    if (pid !== this.pid) return { ok: false, error: '你不在本局游戏中' };
    if (a?.type !== 'turn' || !V[a.dir as Dir]) return { ok: false, error: '方向无效' };
    if (this.finished) return { ok: false, error: '游戏已经结束' };
    const base = this.queued ?? this.dir;
    if (a.dir !== OPPOSITE[base]) this.queued = a.dir;
    return { ok: true };
  }

  viewFor() {
    return { game: 'snake', size: N, body: this.body, food: this.food, score: this.score, over: this.finished };
  }

  isOver() {
    return this.finished;
  }

  scores(): Record<string, number> {
    return { [this.pid]: this.score >= 15 ? 3 : this.score >= 8 ? 2 : this.score >= 3 ? 1 : 0 };
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer);
  }
}
