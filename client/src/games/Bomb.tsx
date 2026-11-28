import { useState } from 'react';
import { AwardList, nameOf, type GameProps } from './shared';
import { t } from '../i18n';

export default function Bomb({ room, view, act }: GameProps) {
  const [text, setText] = useState('');
  const myTurn = view.turnId === room.you;
  const n = Number(text);
  const valid = Number.isInteger(n) && n > view.lo && n < view.hi;

  const submit = async () => {
    if (!valid) return;
    const err = await act({ type: 'guess', n });
    if (!err) setText('');
  };

  return (
    <div>
      <h2>💣 {t('数字炸弹')}</h2>

      <div className="word-card">
        <p className="hint">{t('炸弹就在这两个数之间')}</p>
        <p className="word">{view.lo} &lt; 💣 &lt; {view.hi}</p>
      </div>

      {view.over ? (
        <>
          <p className="question">
            💥 {t('{name} 踩中了炸弹！', { name: nameOf(room, view.loserId) })} {t('炸弹是')} <b>{view.secret}</b>
          </p>
          <AwardList room={room} />
        </>
      ) : myTurn ? (
        <div className="chat-input">
          <input
            inputMode="numeric"
            maxLength={2}
            placeholder={t('输入 {a} 到 {b}', { a: view.lo + 1, b: view.hi - 1 })}
            value={text}
            onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
          <button className="btn small primary" disabled={!valid} onClick={submit}>{t('报数')}</button>
        </div>
      ) : (
        <p className="hint">{t('等待 {name} 报数……', { name: nameOf(room, view.turnId) })}</p>
      )}

      <ul className="guess-log">
        {[...view.log].reverse().map((s: any, i: number) => (
          <li key={i} className={s.by === room.you ? 'mine' : ''}>
            <span>{nameOf(room, s.by)}</span>
            <b className="digits">{s.n}</b>
            <span>{s.res === 'boom' ? t('💥 踩中了！') : s.res === 'high' ? t('太小了 ↑') : t('太大了 ↓')}</span>
          </li>
        ))}
        {view.log.length === 0 && <li className="hint">{t('还没有人报数')}</li>}
      </ul>
    </div>
  );
}
