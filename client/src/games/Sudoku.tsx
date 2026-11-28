import { useEffect, useRef, useState } from 'react';
import { AwardList, type GameProps } from './shared';
import { t } from '../i18n';

/** 这个数在行 / 列 / 宫里有没有重复（只用来在界面上标红，输赢以服务器为准） */
function clash(grid: number[], i: number): boolean {
  const v = grid[i];
  if (!v) return false;
  const r = Math.floor(i / 9);
  const c = i % 9;
  for (let k = 0; k < 9; k++) if ((k !== c && grid[r * 9 + k] === v) || (k !== r && grid[k * 9 + c] === v)) return true;
  const br = r - (r % 3);
  const bc = c - (c % 3);
  for (let y = br; y < br + 3; y++) for (let x = bc; x < bc + 3; x++) if ((y !== r || x !== c) && grid[y * 9 + x] === v) return true;
  return false;
}

export default function Sudoku({ room, view, act }: GameProps) {
  const [sel, setSel] = useState<number | null>(null);
  const put = (v: number) => {
    if (sel === null || view.given[sel] || view.solved) return;
    void act({ type: 'set', index: sel, value: v });
  };
  const latest = useRef(put);
  latest.current = put;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) latest.current(Number(e.key));
      else if (e.key === 'Backspace' || e.key === 'Delete') latest.current(0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filled = view.grid.filter((v: number) => v).length;
  return (
    <div>
      <h2>9️⃣ {t('数独')} <small>{t('已填 {a} / 81', { a: filled })}</small></h2>
      {view.solved ? (
        <p className="question">🎉 {t('解出来了！')}</p>
      ) : (
        <p className="hint">{t('每行、每列、每个 3×3 宫里都填 1~9，不能重复。红色的数字有冲突。')}</p>
      )}
      <div className="puz-board sudoku" style={{ gridTemplateColumns: 'repeat(9, 1fr)' }}>
        {view.grid.map((v: number, i: number) => {
          const r = Math.floor(i / 9);
          const c = i % 9;
          return (
            <button
              key={i}
              className={
                'puz-cell sd-cell' + (view.given[i] ? ' given' : '') + (sel === i ? ' sel' : '') + (clash(view.grid, i) ? ' bad' : '') +
                (c % 3 === 2 && c < 8 ? ' rb' : '') + (r % 3 === 2 && r < 8 ? ' bb' : '')
              }
              onClick={() => setSel(i)}
            >
              {v || ''}
            </button>
          );
        })}
      </div>
      {!view.solved && (
        <div className="numpad">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => (
            <button key={v} className="btn small ghost" onClick={() => put(v)}>{v}</button>
          ))}
          <button className="btn small ghost" onClick={() => put(0)}>⌫</button>
        </div>
      )}
      {view.solved && <AwardList room={room} />}
    </div>
  );
}
