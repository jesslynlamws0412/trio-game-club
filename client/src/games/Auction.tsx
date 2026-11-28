import { useState } from 'react';
import { AwardList, nameOf, useCountdown, type GameProps } from './shared';
import { t } from '../i18n';

const Items = ({ list }: { list: { icon: string; name: string; value: number }[] }) => (
  <span>{list.length ? list.map((i, k) => <span key={k} title={t(i.name)}>{i.icon}</span>) : '—'}</span>
);

export default function Auction({ room, view, act }: GameProps) {
  const [text, setText] = useState('');
  const left = useCountdown(view.endsInMs ?? 0, view);
  const mine: number = view.coins[room.you] ?? 0;

  if (view.phase === 'over') {
    return (
      <div>
        <h2>🔨 {t('暗标拍卖')} · {t('最终排名')}</h2>
        <ol className="rank">
          {view.ranking.map((r: any) => (
            <li key={r.id}>
              <span className="medal">{['🥇', '🥈', '🥉'][r.rank - 1]}</span>
              <span>{nameOf(room, r.id)} <Items list={view.won[r.id]} /></span>
              <span className="score">{t('{n} 分', { n: r.points })} · 🪙{r.coins}</span>
            </li>
          ))}
        </ol>
        <p className="hint">{t('同分比谁剩的金币多。名次奖励：第一 +3、第二 +2、第三 +1。')}</p>
        <AwardList room={room} />
      </div>
    );
  }

  const revealing = view.phase === 'reveal';
  const bid = Number(text);
  const valid = text !== '' && Number.isInteger(bid) && bid >= 0 && bid <= mine;
  const submit = async () => {
    if (!valid) return;
    const err = await act({ type: 'bid', round: view.round, amount: bid });
    if (!err) setText('');
  };

  return (
    <div>
      <h2>🔨 {t('暗标拍卖')} <small>{t('第 {a} / {b} 轮', { a: view.round + 1, b: view.total })}</small></h2>
      {!revealing && <div className="timer">{left}</div>}

      <div className="word-card">
        <p className="word">{view.item.icon}</p>
        <p><b>{t(view.item.name)}</b> · {t('价值 {n} 分', { n: view.item.value })}</p>
      </div>

      {!revealing && (
        view.myBid !== null ? (
          <p className="hint">{t('你出价 {n}，等待其他人……', { n: view.myBid })}{t('（已出价 {a} / {b}）', { a: view.answered.length, b: room.players.length })}</p>
        ) : (
          <div className="chat-input">
            <input
              inputMode="numeric"
              maxLength={3}
              placeholder={t('出价 0 到 {n}', { n: mine })}
              value={text}
              onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
            />
            <button className="btn small primary" disabled={!valid} onClick={submit}>{t('出价')}</button>
          </div>
        )
      )}

      {revealing && (
        <p className="question">
          {view.winnerId ? <>🔨 {t('{name} 以 {n} 金币拍得！', { name: nameOf(room, view.winnerId), n: view.bids[view.winnerId] })}</> : t('最高价相同或无人出价，流拍。')}
        </p>
      )}

      <ul className="awards">
        {room.players.map((p) => (
          <li key={p.id} className={revealing && view.winnerId === p.id ? 'me-row' : ''}>
            <span>{nameOf(room, p.id)} <Items list={view.won[p.id]} /></span>
            <b>
              {revealing ? `${t('出价')} ${view.bids[p.id]}　` : ''}
              {t('{n} 分', { n: view.points[p.id] })} · 🪙{view.coins[p.id]}
            </b>
          </li>
        ))}
      </ul>
    </div>
  );
}
