import type { GameCtx, GameEngine, Result } from './types.js';
import { shuffle } from './util.js';

const ROUNDS = 8;
const BUDGET = 100;
const BID_MS = 20_000;
const REVEAL_MS = Number(process.env.AUCTION_REVEAL_MS ?? 3500);
type Phase = 'bid' | 'reveal' | 'over';

/** 拍品：图标、名称、价值（所有人都看得到价值，比的是怎么出价） */
const ITEMS = [
  { icon: '💎', name: '钻石', value: 10 },
  { icon: '👑', name: '皇冠', value: 9 },
  { icon: '🏺', name: '古董花瓶', value: 8 },
  { icon: '🎻', name: '小提琴', value: 7 },
  { icon: '📜', name: '古卷轴', value: 6 },
  { icon: '🕰️', name: '怀表', value: 5 },
  { icon: '🖼️', name: '油画', value: 4 },
  { icon: '🔭', name: '望远镜', value: 3 },
  { icon: '🎩', name: '礼帽', value: 2 },
  { icon: '🧸', name: '旧玩偶', value: 1 },
];

/**
 * 暗标拍卖：共 8 轮，每轮一件拍品（价值公开）。所有人同时秘密出价，每人总预算 100。
 * 出价最高的人得到拍品并付出价钱；最高价相同则流拍，谁也不付钱。没出价算 0。
 * 最后拍品价值总和最高的人赢；同分比谁剩的钱多。
 */
export class AuctionGame implements GameEngine {
  private ids: string[];
  private items = shuffle(ITEMS).slice(0, ROUNDS);
  private round = 0;
  private phase: Phase = 'bid';
  private bids = new Map<string, number>();
  private coins: Record<string, number> = {};
  private points: Record<string, number> = {};
  private won: Record<string, number[]> = {};
  private winner: string | null = null; // 本轮得主；null = 流拍
  private startedAt = 0;
  private timer: NodeJS.Timeout | null = null;

  constructor(private ctx: GameCtx) {
    this.ids = ctx.players.map((p) => p.id);
    for (const id of this.ids) {
      this.coins[id] = BUDGET;
      this.points[id] = 0;
      this.won[id] = [];
    }
    this.startRound();
  }

  private startRound() {
    this.phase = 'bid';
    this.bids.clear();
    this.winner = null;
    this.startedAt = Date.now();
    this.timer = setTimeout(() => {
      if (this.phase === 'bid') {
        this.reveal();
        this.ctx.notify();
      }
    }, BID_MS);
  }

  private reveal() {
    if (this.timer) clearTimeout(this.timer);
    const bid = (id: string) => this.bids.get(id) ?? 0;
    const top = Math.max(...this.ids.map(bid));
    const tops = this.ids.filter((id) => bid(id) === top);
    // 只有一人出到最高价才成交；最高价为 0 也算流拍
    if (tops.length === 1 && top > 0) {
      const w = tops[0];
      this.winner = w;
      this.coins[w] -= top;
      this.points[w] += this.items[this.round].value;
      this.won[w].push(this.round);
    }
    this.phase = 'reveal';
    this.timer = setTimeout(() => {
      this.round++;
      if (this.round >= ROUNDS) {
        this.phase = 'over';
        this.timer = null;
      } else {
        this.startRound();
      }
      this.ctx.notify();
    }, REVEAL_MS);
  }

  handleAction(pid: string, a: any): Result {
    if (!this.ids.includes(pid)) return { ok: false, error: '你不在本局游戏中' };
    if (a?.type !== 'bid') return { ok: false, error: '未知操作' };
    if (this.phase !== 'bid') return { ok: false, error: '现在不能出价' };
    if (a.round !== this.round) return { ok: false, error: '回合已经切换' };
    if (this.bids.has(pid)) return { ok: false, error: '这一轮你已经出过价了' };
    const n = a.amount;
    if (!Number.isInteger(n) || n < 0 || n > this.coins[pid]) return { ok: false, error: '出价必须是 0 到你剩余金币之间的整数' };
    this.bids.set(pid, n);
    if (this.ids.every((id) => this.bids.has(id))) this.reveal();
    return { ok: true };
  }

  viewFor(pid: string) {
    const base = {
      game: 'auction',
      phase: this.phase,
      total: ROUNDS,
      points: this.points,
      coins: this.coins,
      won: Object.fromEntries(this.ids.map((id) => [id, this.won[id].map((r) => this.items[r])])),
    };
    if (this.phase === 'over') {
      const ranking = [...this.ids]
        .sort((x, y) => this.points[y] - this.points[x] || this.coins[y] - this.coins[x])
        .map((id, i) => ({ id, rank: i + 1, points: this.points[id], coins: this.coins[id] }));
      return { ...base, ranking };
    }
    const view: any = {
      ...base,
      round: this.round,
      item: this.items[this.round],
      answered: this.ids.filter((id) => this.bids.has(id)),
      myBid: this.bids.get(pid) ?? null,
      endsInMs: this.phase === 'bid' ? Math.max(0, this.startedAt + BID_MS - Date.now()) : 0,
    };
    if (this.phase === 'reveal') {
      view.bids = Object.fromEntries(this.ids.map((id) => [id, this.bids.get(id) ?? 0]));
      view.winnerId = this.winner;
    }
    return view;
  }

  isOver() {
    return this.phase === 'over';
  }

  scores(): Record<string, number> {
    const ranked = [...this.ids]
      .sort((x, y) => this.points[y] - this.points[x] || this.coins[y] - this.coins[x])
      .map((id, i) => [id, [3, 2, 1][i] ?? 0] as const);
    return Object.fromEntries(ranked);
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer);
  }
}
