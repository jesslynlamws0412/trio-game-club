import { useEffect, useState } from 'react';
import { AwardList, useCountdown, type GameProps } from './shared';
import { t } from '../i18n';

const TITLE: Record<string, { icon: string; name: string }> = {
  digits: { icon: '🔢', name: '数字记忆' },
  pattern: { icon: '🔷', name: '图案记忆' },
  simon: { icon: '🔀', name: '记忆顺序' },
};
const PADS = ['red', 'blue', 'green', 'yellow'];

/** 数字记忆 / 图案记忆 / 记忆顺序：先展示，再复述 */
export default function MemChallenge({ room, view, act }: GameProps) {
  const [text, setText] = useState('');
  const [lit, setLit] = useState<number | null>(null); // 记忆顺序：正在亮的颜色
  const left = useCountdown(view.showEndsInMs, view);
  const title = TITLE[view.kind];
  const showing = view.phase === 'show';
  const over = view.phase === 'over';

  // 记忆顺序：展示阶段按顺序点亮四个色块
  useEffect(() => {
    if (view.kind !== 'simon' || !showing || !view.seq) return;
    const timers: number[] = [];
    view.seq.forEach((c: number, i: number) => {
      timers.push(window.setTimeout(() => setLit(c), 500 + i * 650));
      timers.push(window.setTimeout(() => setLit(null), 500 + i * 650 + 420));
    });
    return () => timers.forEach(clearTimeout);
  }, [view.level, view.lives, showing]);

  useEffect(() => setText(''), [view.level, view.lives]);

  const submitDigits = async () => {
    if (!text) return;
    await act({ type: 'answer', text });
    setText('');
  };

  return (
    <div>
      <h2>{title.icon} {t(title.name)} <small>{t('第 {a} 关', { a: Math.min(view.level, view.maxLevel) })} · {'❤️'.repeat(view.lives) || '💔'}</small></h2>

      {over ? (
        <>
          <p className="question">{view.done >= view.maxLevel ? '🎉 ' + t('全部通过！') : t('游戏结束，一共通过了 {n} 关', { n: view.done })}</p>
          {view.last && !view.last.ok && view.last.answer && <p className="hint">{t('正确答案是')} <b>{view.last.answer}</b></p>}
          <AwardList room={room} />
        </>
      ) : (
        <>
          {view.last && !view.last.ok && <p className="hint bad">✗ {t('答错了，换一组再来')}{view.last.answer ? '（' + t('刚才是') + ' ' + view.last.answer + '）' : ''}</p>}
          {view.last?.ok && <p className="hint">✓ {t('答对了，下一关！')}</p>}

          {showing ? (
            <p className="turn">{t('记住它！')} {left}</p>
          ) : (
            <p className="turn">{view.kind === 'digits' ? t('输入刚才的数字') : view.kind === 'pattern' ? t('点出刚才亮起的方格') : t('按同样的顺序点出来')}</p>
          )}

          {view.kind === 'digits' && (
            showing ? (
              <div className="word-card"><p className="word">{view.digits}</p></div>
            ) : (
              <div className="chat-input">
                <input inputMode="numeric" autoFocus value={text} maxLength={20} placeholder={t('输入数字')} onChange={(e) => setText(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && submitDigits()} />
                <button className="btn small primary" disabled={!text} onClick={submitDigits}>{t('提交')}</button>
              </div>
            )
          )}

          {view.kind === 'pattern' && (
            <div className="puz-board mem-grid" style={{ gridTemplateColumns: `repeat(${view.grid}, 1fr)` }}>
              {Array.from({ length: view.grid * view.grid }, (_, i) => (
                <button
                  key={i}
                  className={'puz-cell mem-cell' + ((showing && view.cells?.includes(i)) || view.tapped.includes(i) ? ' lit' : '')}
                  disabled={showing || over}
                  onClick={() => act({ type: 'tap', index: i })}
                  aria-label={t('第 {r} 行第 {c} 列', { r: Math.floor(i / view.grid) + 1, c: (i % view.grid) + 1 })}
                />
              ))}
            </div>
          )}

          {view.kind === 'simon' && (
            <>
              <div className="simon">
                {PADS.map((p, i) => (
                  <button key={p} className={'simon-pad ' + p + (lit === i ? ' on' : '')} disabled={showing} onClick={() => act({ type: 'tap', color: i })} aria-label={p} />
                ))}
              </div>
              {!showing && <p className="hint">{t('已点对 {a} / {b}', { a: view.pos, b: view.seqLen })}</p>}
            </>
          )}
        </>
      )}
    </div>
  );
}
