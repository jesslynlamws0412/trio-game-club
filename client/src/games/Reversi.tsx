import { AwardList, nameOf, type GameProps } from './shared';
import { t } from '../i18n';

/** 黑白棋：8×8 棋盘，轮到你时用小圆点提示能落子的位置 */
export default function Reversi({ room, view, act }: GameProps) {
  const n: number = view.size;
  const myTurn = view.turnId === room.you;
  const legal = new Set<number>(myTurn ? view.legal : []);

  return (
    <div>
      <h2>⚪ {t('黑白棋')}</h2>
      <p className="hint">
        {view.seats.map((id: string, i: number) => (
          <span key={id} className="seat-tag">{view.marks[i]}：{nameOf(room, id)}　</span>
        ))}
      </p>
      <p className="turn">{t('黑 {a} : 白 {b}', { a: view.counts[0], b: view.counts[1] })}</p>
      {view.over ? (
        <p className="question">{view.draw ? t('平局！') : <>🏆 {t('{name} 获胜！', { name: nameOf(room, view.winnerId) })}</>}</p>
      ) : (
        <>
          {view.passedId && <p className="hint">{t('{name} 没有可下的位置，被跳过了', { name: nameOf(room, view.passedId) })}</p>}
          <p className="hint">{myTurn ? t('轮到你了，点一个有提示点的位置') : view.turnId === 'cpu' ? t('电脑思考中……') : t('等待 {name} 落子……', { name: nameOf(room, view.turnId) })}</p>
        </>
      )}
      <div className="rev-board" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
        {view.cells.map((c: number, i: number) => (
          <button
            key={i}
            className={'rev-cell' + (i === view.last ? ' last' : '') + (legal.has(i) ? ' legal' : '')}
            disabled={!legal.has(i)}
            aria-label={t('第 {r} 行第 {c} 列', { r: Math.floor(i / n) + 1, c: (i % n) + 1 })}
            onClick={() => act({ type: 'place', x: i % n, y: Math.floor(i / n) })}
          >
            {c >= 0 && <span className={'disc d' + c} />}
          </button>
        ))}
      </div>
      {view.over && <AwardList room={room} />}
    </div>
  );
}
