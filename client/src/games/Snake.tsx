import { useEffect, useRef } from 'react';
import { AwardList, type GameProps } from './shared';
import { t } from '../i18n';

const KEYS: Record<string, string> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' };
const ARROW: Record<string, string> = { left: '←', right: '→', up: '↑', down: '↓' };

export default function Snake({ room, view, act }: GameProps) {
  const touch = useRef<[number, number] | null>(null);
  const turn = (dir: string) => {
    if (!view.over) void act({ type: 'turn', dir });
  };
  const latest = useRef(turn);
  latest.current = turn;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const dir = KEYS[e.key];
      if (!dir) return;
      e.preventDefault();
      latest.current(dir);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const swipeEnd = (e: React.TouchEvent) => {
    const s = touch.current;
    touch.current = null;
    if (!s) return;
    const dx = e.changedTouches[0].clientX - s[0];
    const dy = e.changedTouches[0].clientY - s[1];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  };

  const n: number = view.size;
  const cells: string[] = Array(n * n).fill('');
  view.body.forEach(([x, y]: [number, number], i: number) => (cells[y * n + x] = i === 0 ? 'head' : 'body'));
  if (view.food[0] >= 0) cells[view.food[1] * n + view.food[0]] = 'food';

  return (
    <div>
      <h2>🐛 {t('贪吃蛇')} <small>{t('吃到 {n} 个', { n: view.score })}</small></h2>
      {view.over ? (
        <>
          <p className="question">{t('游戏结束，一共吃到 {n} 个', { n: view.score })}</p>
          <AwardList room={room} />
        </>
      ) : (
        <p className="hint">{t('用方向键（或滑动）控制方向，吃到食物，别撞墙和自己。')}</p>
      )}
      <div className="puz-board snk" style={{ gridTemplateColumns: `repeat(${n}, 1fr)`, touchAction: 'none' }} onTouchStart={(e) => (touch.current = [e.touches[0].clientX, e.touches[0].clientY])} onTouchEnd={swipeEnd}>
        {cells.map((c, i) => (
          <div key={i} className={'snk-cell ' + c}>{c === 'food' ? '🍎' : ''}</div>
        ))}
      </div>
      {!view.over && (
        <div className="dpad">
          {(['up', 'left', 'down', 'right'] as const).map((d) => (
            <button key={d} className={'btn small ghost ' + d} aria-label={d} onClick={() => turn(d)}>{ARROW[d]}</button>
          ))}
        </div>
      )}
    </div>
  );
}
