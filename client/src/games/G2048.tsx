import { useEffect, useRef } from 'react';
import { AwardList, type GameProps } from './shared';
import { t } from '../i18n';

const KEYS: Record<string, string> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
const ARROW: Record<string, string> = { left: '←', right: '→', up: '↑', down: '↓' };

export default function G2048({ room, view, act }: GameProps) {
  const touch = useRef<[number, number] | null>(null);
  const move = (dir: string) => {
    if (!view.over) void act({ type: 'move', dir });
  };
  // 方向键监听只绑定一次，通过 ref 调用最新的 move
  const latest = useRef(move);
  latest.current = move;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const dir = KEYS[e.key];
      if (!dir || (e.target as HTMLElement).tagName === 'INPUT') return;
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
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  };

  return (
    <div>
      <h2>🟧 2048 <small>{t('得分 {n}', { n: view.score })} · {t('最大 {n}', { n: view.best })}</small></h2>
      {view.over ? (
        <p className="question">{t('没有可以移动的方向了！最终得分 {n}', { n: view.score })}</p>
      ) : (
        <p className="hint">{t('滑动屏幕（或按方向键），相同的数字相撞合并。')}</p>
      )}
      <div
        className="puz-board g2048"
        style={{ gridTemplateColumns: `repeat(${view.size}, 1fr)`, touchAction: 'none' }}
        onTouchStart={(e) => (touch.current = [e.touches[0].clientX, e.touches[0].clientY])}
        onTouchEnd={swipeEnd}
      >
        {view.grid.map((v: number, i: number) => (
          <div key={i} className={'puz-cell g48' + (v ? ' v' + Math.min(v, 4096) : '')}>{v || ''}</div>
        ))}
      </div>
      {!view.over && (
        <div className="dpad">
          {(['up', 'left', 'down', 'right'] as const).map((d) => (
            <button key={d} className={'btn small ghost ' + d} aria-label={d} onClick={() => move(d)}>{ARROW[d]}</button>
          ))}
        </div>
      )}
      {view.over && <AwardList room={room} />}
    </div>
  );
}
