import { useEffect, useRef, useState } from 'react';
import { AwardList, type GameProps } from './shared';
import { t } from '../i18n';

const KEYS: Record<string, string> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
const ARROW: Record<string, string> = { left: '←', right: '→', up: '↑', down: '↓' };

export default function Maze({ room, view, act }: GameProps) {
  const me = room.players.find((p) => p.id === room.you);
  const [now, setNow] = useState(0);
  const base = useRef(0);
  base.current = Date.now() - view.elapsedMs; // 每次收到新状态，用服务器给的已用时间校准

  const move = (dir: string) => {
    if (!view.solved) void act({ type: 'move', dir });
  };
  const latest = useRef(move);
  latest.current = move;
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
  useEffect(() => {
    if (!view.started || view.solved) return;
    const id = setInterval(() => setNow(Date.now() - base.current), 250);
    return () => clearInterval(id);
  }, [view.started, view.solved]);

  const secs = Math.floor((view.solved || !view.started ? view.elapsedMs : Math.max(now, view.elapsedMs)) / 1000);
  return (
    <div>
      <h2>🌀 {t('迷宫挑战')} <small>{t('{n} 步', { n: view.steps })} · ⏱ {secs}s</small></h2>
      {view.solved ? (
        <p className="question">🏁 {t('走出来了！用时 {n} 秒', { n: secs })}</p>
      ) : (
        <p className="hint">{t('用方向键或下面的按钮走到右下角的 🏁。第一步开始计时。')}</p>
      )}
      <div className="puz-board maze" style={{ gridTemplateColumns: `repeat(${view.size}, 1fr)` }}>
        {view.wall.map((w: number, i: number) => (
          <div key={i} className={'maze-cell' + (w ? ' wall' : '')}>
            {i === view.pos ? (me?.avatar ?? '🙂') : i === view.exit ? '🏁' : ''}
          </div>
        ))}
      </div>
      {!view.solved && (
        <div className="dpad">
          {(['up', 'left', 'down', 'right'] as const).map((d) => (
            <button key={d} className={'btn small ghost ' + d} aria-label={d} onClick={() => move(d)}>{ARROW[d]}</button>
          ))}
        </div>
      )}
      {view.solved && <AwardList room={room} />}
    </div>
  );
}
