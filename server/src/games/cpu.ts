import type { GamePlayer } from './types.js';

/** 电脑每走一步之间的间隔，让真人看得清它做了什么（测试里可以调成 0） */
const CPU_DELAY_MS = Number(process.env.CPU_DELAY_MS ?? 900);

export const isCpu = (id: string) => id.startsWith('cpu');

/** 生成 n 个电脑座位：cpu1、cpu2……昵称不用中文，中英文房间都能直接显示 */
export function cpuSeats(n: number): GamePlayer[] {
  return Array.from({ length: n }, (_, i) => ({ id: `cpu${i + 1}`, nickname: `CPU ${i + 1}` }));
}

/**
 * 轮到电脑时，隔一会儿走一步，再通知房间推送新状态；接着如果还轮到电脑就继续。
 * 引擎在构造完、每次真人操作后、超时代走后调用 kick()；dispose() 时停止。
 */
export class CpuTurns {
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private notify: () => void,
    private whose: () => string | null,
    private step: () => void,
  ) {}

  kick() {
    if (this.timer) return;
    const id = this.whose();
    if (!id || !isCpu(id)) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.step();
      this.notify();
      this.kick();
    }, CPU_DELAY_MS);
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
