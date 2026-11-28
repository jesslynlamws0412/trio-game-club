import { useRef, useState } from 'react';
import { AwardList, type GameProps } from './shared';
import { t } from '../i18n';

export default function Mines({ room, view, act }: GameProps) {
  const [flagMode, setFlagMode] = useState(false);
  const press = useRef<number | null>(null); // 长按计时器；-1 = 长按已经触发
  const click = (i: number, flag: boolean) => {
    if (view.over) return;
    void act({ type: flag ? 'flag' : 'reveal', x: i % view.w, y: Math.floor(i / view.w) });
  };
  const cancel = () => {
    if (press.current !== null && press.current !== -1) clearTimeout(press.current);
    press.current = null;
  };
  // 手机上长按 = 插旗；电脑上右键 = 插旗；也可以打开“插旗模式”
  const down = (i: number) => {
    press.current = window.setTimeout(() => {
      press.current = -1;
      click(i, true);
    }, 450);
  };
  const up = (i: number) => {
    const fired = press.current === -1;
    cancel();
    if (!fired) click(i, flagMode);
  };

  return (
    <div>
      <h2>🚩 {t('扫雷')} <small>{t('剩余雷数 {n}', { n: view.minesLeft })}</small></h2>
      {view.won && <p className="question">🎉 {t('全部安全格都打开了！')}</p>}
      {view.lost && <p className="question">💥 {t('踩到雷了！')}</p>}
      {!view.over && (
        <p className="hint">
          {t('点开格子；长按（电脑上右键）插旗。第一下一定安全。')}
          <button className={'btn small ' + (flagMode ? 'gold' : 'ghost')} style={{ marginLeft: 8 }} onClick={() => setFlagMode(!flagMode)}>🚩 {t('插旗模式')}</button>
        </p>
      )}
      <div className="puz-board mines" style={{ gridTemplateColumns: `repeat(${view.w}, 1fr)` }}>
        {view.cells.map((v: number, i: number) => (
          <button
            key={i}
            className={'puz-cell mine-cell' + (v >= 0 && v < 9 ? ' open n' + v : '') + (v === 9 ? ' bomb' : '') + (i === view.boom ? ' boom' : '')}
            onPointerDown={() => down(i)}
            onPointerUp={() => up(i)}
            onPointerLeave={cancel}
            onContextMenu={(e) => {
              e.preventDefault();
              click(i, true);
            }}
            disabled={view.over}
            aria-label={t('第 {r} 行第 {c} 列', { r: Math.floor(i / view.w) + 1, c: (i % view.w) + 1 })}
          >
            {v === -2 ? '🚩' : v === -3 ? '❌' : v === 9 ? '💣' : v > 0 ? v : ''}
          </button>
        ))}
      </div>
      {view.over && <AwardList room={room} />}
    </div>
  );
}
