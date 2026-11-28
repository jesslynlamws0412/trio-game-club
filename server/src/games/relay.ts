import type { GameCtx, GameEngine, Result } from './types.js';
import { cleanText, rankPoints, shuffle } from './util.js';
import { DRAW_WORDS } from '../data/drawWords.js';
import { hasEnglish, wordForms } from '../i18n.js';

const DRAW_MS = Number(process.env.RELAY_DRAW_MS ?? 60_000);
const GUESS_MS = Number(process.env.RELAY_GUESS_MS ?? 30_000);
const GRACE_MS = Number(process.env.RELAY_GRACE_MS ?? 4_000); // 客户端在倒计时结束时自动提交，留一点网络时间
const MAX_STROKES = 200;
const MAX_POINTS = 6_000;
/** 步骤：画词 → 看画写词 → 看词作画 → 看画写词（共 4 步，书本传给下一个人） */
const KINDS = ['draw', 'guess', 'draw', 'guess'] as const;

interface Stroke {
  id: string;
  color: string;
  size: number;
  points: [number, number][];
}
interface Entry {
  by: string;
  kind: 'word' | 'draw' | 'guess';
  strokes?: Stroke[];
  text?: string;
}

const normalize = (s: string) => s.replace(/\s+/g, '').toLowerCase();

function cleanStrokes(raw: unknown): Stroke[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_STROKES) return null;
  let total = 0;
  const out: Stroke[] = [];
  for (const s of raw) {
    if (!s || typeof s.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(s.color)) return null;
    if (!Number.isFinite(s.size) || s.size < 1 || s.size > 60) return null;
    if (!Array.isArray(s.points) || s.points.length < 1 || s.points.length > 2000) return null;
    const points: [number, number][] = [];
    for (const p of s.points) {
      if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null;
      points.push([Math.max(0, Math.min(1000, Math.round(p[0]))), Math.max(0, Math.min(1000, Math.round(p[1])))]);
    }
    total += points.length;
    if (total > MAX_POINTS) return null;
    out.push({ id: String(s.id ?? out.length).slice(0, 40), color: s.color, size: s.size, points });
  }
  return out;
}

/**
 * 接力画画：每人拿到一个词开一本“书”。第 1 步所有人画自己的词，之后书传给下一个人：
 * 看画写词 → 看词作画 → 看画写词。结束后公开每本书，看词是怎么一路变形的。
 * 计分：某一步写出的词和原词一致，写的人 +2，画那幅画的人 +1。最后按分数排名。
 */
export class RelayGame implements GameEngine {
  private ids: string[];
  private words: [string, string][];
  private books: Entry[][] = [];
  private step = 0;
  private done = new Set<string>();
  private points: Record<string, number> = {};
  private over = false;
  private startedAt = 0;
  private timer: NodeJS.Timeout | null = null;

  constructor(private ctx: GameCtx) {
    const k = ctx.rotation % ctx.players.length;
    const ids = ctx.players.map((p) => p.id);
    this.ids = [...ids.slice(k), ...ids.slice(0, k)];
    const pool = ctx.english ? DRAW_WORDS.filter(([w]) => hasEnglish(w)) : DRAW_WORDS;
    this.words = shuffle(pool).slice(0, this.ids.length);
    this.books = this.words.map(([w], b) => [{ by: this.ids[b], kind: 'word', text: w }]);
    for (const id of this.ids) this.points[id] = 0;
    this.startStep();
  }

  private get n() {
    return this.ids.length;
  }
  /** 这一步 pid 手里的是哪本书 */
  private bookOf(pid: string) {
    return (this.ids.indexOf(pid) - this.step + this.n * 4) % this.n;
  }
  private get kind() {
    return KINDS[this.step];
  }

  private startStep() {
    this.done.clear();
    this.startedAt = Date.now();
    const ms = this.kind === 'draw' ? DRAW_MS : GUESS_MS;
    this.timer = setTimeout(() => {
      if (!this.over) {
        this.finishStep();
        this.ctx.notify();
      }
    }, ms + GRACE_MS);
  }

  private finishStep() {
    if (this.timer) clearTimeout(this.timer);
    // 没交的人：画画留空白，写词留“（没写）”
    for (const pid of this.ids) {
      if (this.done.has(pid)) continue;
      this.books[this.bookOf(pid)].push(this.kind === 'draw' ? { by: pid, kind: 'draw', strokes: [] } : { by: pid, kind: 'guess', text: '（没写）' });
    }
    // 计分：写词的一步里，和原词一致就得分
    if (this.kind === 'guess') {
      for (const pid of this.ids) {
        const book = this.books[this.bookOf(pid)];
        const guess = book[book.length - 1];
        const original = this.words[this.books.indexOf(book)][0];
        if (guess.text && wordForms(original).some((w) => normalize(w) === normalize(guess.text!))) {
          this.points[pid] += 2;
          this.points[book[book.length - 2].by] += 1;
        }
      }
    }
    this.step++;
    if (this.step >= KINDS.length) {
      this.over = true;
      this.timer = null;
    } else {
      this.startStep();
    }
  }

  handleAction(pid: string, a: any): Result {
    if (!this.ids.includes(pid)) return { ok: false, error: '你不在本局游戏中' };
    if (a?.type !== 'submit') return { ok: false, error: '未知操作' };
    if (this.over) return { ok: false, error: '游戏已经结束' };
    if (a.step !== this.step) return { ok: false, error: '回合已经切换' };
    if (this.done.has(pid)) return { ok: false, error: '这一步你已经提交过了' };
    const book = this.books[this.bookOf(pid)];
    if (this.kind === 'draw') {
      const strokes = cleanStrokes(a.strokes);
      if (!strokes) return { ok: false, error: '画得太多或笔画无效，请清空重画' };
      book.push({ by: pid, kind: 'draw', strokes });
    } else {
      const text = cleanText(a.text, 20);
      if (!text) return { ok: false, error: '请输入 1~20 个字' };
      book.push({ by: pid, kind: 'guess', text });
    }
    this.done.add(pid);
    if (this.done.size === this.n) this.finishStep();
    return { ok: true };
  }

  viewFor(pid: string) {
    const base = { game: 'relay', step: this.step, steps: KINDS.length, points: this.points, over: this.over };
    if (this.over) return { ...base, kind: null, books: this.books, words: this.words.map(([w]) => w) };
    // 只给你这一步手里那本书的上一页：第 1 步是你的词，之后是上一个人的画或文字
    const prev = this.books[this.bookOf(pid)].at(-1)!;
    const ms = this.kind === 'draw' ? DRAW_MS : GUESS_MS;
    return {
      ...base,
      kind: this.kind,
      prev,
      submitted: [...this.done],
      mine: this.done.has(pid),
      endsInMs: Math.max(0, this.startedAt + ms - Date.now()),
    };
  }

  isOver() {
    return this.over;
  }

  scores(): Record<string, number> {
    return Object.fromEntries(rankPoints(this.points, this.ids).map((r) => [r.id, r.bonus]));
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer);
  }
}
