import { AwardList, type GameProps } from './shared';
import { t } from '../i18n';

export default function Slide({ room, view, act }: GameProps) {
  const n: number = view.size;
  return (
    <div>
      <h2>🔢 {t('数字华容道')} <small>{t('已走 {n} 步', { n: view.moves })}</small></h2>
      {view.solved ? (
        <p className="question">🎉 {t('排好了！用了 {n} 步', { n: view.moves })}</p>
      ) : (
        <p className="hint">{t('点和空格相邻的数字，把它滑进空格，排成 1~15 的顺序。')}</p>
      )}
      <div className="puz-board slide" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
        {view.tiles.map((v: number, i: number) => (
          <button
            key={i}
            className={'puz-cell slide-tile' + (v === 0 ? ' blank' : '') + (v === (i + 1) % (n * n) ? ' home' : '')}
            disabled={v === 0 || view.solved}
            onClick={() => act({ type: 'move', index: i })}
          >
            {v || ''}
          </button>
        ))}
      </div>
      {view.solved && <AwardList room={room} />}
    </div>
  );
}
