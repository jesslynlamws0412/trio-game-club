import type { GameCtx, GameEngine, Result } from './types.js';

const CELLS = 10; // 10×10 个房间，加上墙一共 21×21 格
const SIZE = CELLS * 2 + 1;
const DIRS: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/**
 * 迷宫挑战：从左上角走到右下角的出口。迷宫由服务器随机生成（深度优先挖通，保证有路），
 * 每一步都由服务器判断能不能走。从第一步开始计时，用时越短得分越高：60 秒内 +3，120 秒内 +2，更久 +1。
 */
export class MazeGame implements GameEngine {
  private pid: string;
  private wall: boolean[] = Array(SIZE * SIZE).fill(true);
  private x = 1;
  private y = 1;
  private steps = 0;
  private startedAt = 0;
  private finishedMs: number | null = null;

  constructor(ctx: GameCtx) {
    this.pid = ctx.players[0].id;
    const stack: [number, number][] = [[1, 1]];
    this.wall[1 * SIZE + 1] = false;
    while (stack.length) {
      const [cx, cy] = stack[stack.length - 1];
      const next = Object.values(DIRS)
        .map(([dx, dy]) => [cx + dx * 2, cy + dy * 2, dx, dy])
        .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < SIZE - 1 && ny < SIZE - 1 && this.wall[ny * SIZE + nx]);
      if (!next.length) {
        stack.pop();
        continue;
      }
      const [nx, ny, dx, dy] = next[Math.floor(Math.random() * next.length)];
      this.wall[(cy + dy) * SIZE + cx + dx] = false;
      this.wall[ny * SIZE + nx] = false;
      stack.push([nx, ny]);
    }
  }

  private get exit() {
    return (SIZE - 2) * SIZE + (SIZE - 2);
  }

  handleAction(pid: string, a: any): Result {
    if (pid !== this.pid) return { ok: false, error: '你不在本局游戏中' };
    if (a?.type !== 'move' || !DIRS[a.dir]) return { ok: false, error: '方向无效' };
    if (this.finishedMs !== null) return { ok: false, error: '游戏已经结束' };
    const [dx, dy] = DIRS[a.dir];
    const nx = this.x + dx;
    const ny = this.y + dy;
    if (this.wall[ny * SIZE + nx]) return { ok: false, error: '前面是墙' };
    if (!this.startedAt) this.startedAt = Date.now();
    this.x = nx;
    this.y = ny;
    this.steps++;
    if (ny * SIZE + nx === this.exit) this.finishedMs = Date.now() - this.startedAt;
    return { ok: true };
  }

  viewFor() {
    return {
      game: 'maze',
      size: SIZE,
      wall: this.wall.map((w) => (w ? 1 : 0)),
      pos: this.y * SIZE + this.x,
      exit: this.exit,
      steps: this.steps,
      elapsedMs: this.finishedMs ?? (this.startedAt ? Date.now() - this.startedAt : 0),
      started: this.startedAt > 0,
      solved: this.finishedMs !== null,
    };
  }

  isOver() {
    return this.finishedMs !== null;
  }

  scores(): Record<string, number> {
    const s = (this.finishedMs ?? Infinity) / 1000;
    return { [this.pid]: s <= 60 ? 3 : s <= 120 ? 2 : s < Infinity ? 1 : 0 };
  }

  dispose() {}
}
