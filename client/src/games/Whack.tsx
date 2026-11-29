import { useEffect, useRef, useState } from 'react';
import { AwardList, type GameProps } from './shared';
import { t } from '../i18n';
import { juice } from '../juice';

export default function Whack({ room, view, act }: GameProps) {
  const [now, setNow] = useState(0);
  const [hit, setHit] = useState<Set<number>>(new Set()); // 本地先隐藏刚打中的地鼠，不用等服务器回包
  const base = useRef(0);
  base.current = Date.now() - view.elapsedMs; // 每次收到新状态，用服务器给的已过时间校准本地时钟

  useEffect(() => {
    if (view.over) return;
    const id = setInterval(() => setNow(Date.now() - base.current), 50);
    return () => clearInterval(id);
  }, [view.over]);

  const t0 = view.over ? view.totalMs : Math.max(now, view.elapsedMs);
  const active = new Map<number, any>();
  if (!view.over) for (const m of view.moles) if (!m.hit && !hit.has(m.id) && m.at <= t0 && t0 < m.at + m.dur) active.set(m.hole, m);

  const whack = (hole: number, el: HTMLElement) => {
    const m = active.get(hole);
    if (m) {
      setHit((s) => new Set(s).add(m.id));
      juice(m.gold ? 'win' : 'good', el);
    } else juice('hit', el); // 打空：只晃这个洞，不晃整张卡
    void act({ type: 'whack', hole });
  };
  const leftSec = Math.max(0, Math.ceil((view.totalMs - t0) / 1000));

  return (
    <div>
      <h2>🐹 {t('打地鼠')} <small>{t('得分 {n}', { n: view.score })} · ⏱ {leftSec}s</small></h2>
      {view.over ? (
        <>
          <p className="question">{t('时间到！一共 {n} 分，打空 {m} 次', { n: view.score, m: view.misses })}</p>
          <AwardList room={room} />
        </>
      ) : (
        <p className="hint">{t('点中冒头的地鼠。金色的地鼠值 3 分！')}</p>
      )}
      <div className="puz-board whack" style={{ gridTemplateColumns: `repeat(3, 1fr)` }}>
        {Array.from({ length: view.holes }, (_, h) => {
          const m = active.get(h);
          return (
            <button key={h} className={'puz-cell hole' + (m ? ' up' : '') + (m?.gold ? ' gold' : '')} disabled={view.over} onPointerDown={(e) => whack(h, e.currentTarget)} aria-label={t('洞') + ' ' + (h + 1)}>
              {m ? (m.gold ? '🌟' : '🐹') : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}
