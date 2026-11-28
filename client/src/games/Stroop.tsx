import { AwardList, type GameProps } from './shared';
import { t } from '../i18n';

export default function Stroop({ room, view, act }: GameProps) {
  return (
    <div>
      <h2>🎨 {t('颜色反应挑战')} <small>{t('第 {a} / {b} 题', { a: Math.min(view.round + 1, view.total), b: view.total })} · ✓ {view.correct}</small></h2>
      {view.over ? (
        <>
          <p className="question">{t('一共答对 {a} / {b} 题', { a: view.correct, b: view.total })}</p>
          <AwardList room={room} />
        </>
      ) : (
        <>
          <p className="hint">{view.last ? (view.last.ok ? '✓ ' + t('对了') : '✗ ' + t('上一题的颜色是') + ' ' + t(view.last.ink)) : t('选出字的「颜色」，不是字的意思。')}</p>
          <div className="word-card">
            <p className="word stroop-word" style={{ color: view.hex }}>{t(view.word)}</p>
          </div>
          <div className="stroop-choices">
            {view.choices.map((c: any) => (
              <button key={c.id} className="stroop-btn" style={{ background: c.hex }} aria-label={c.id} onClick={() => act({ type: 'answer', round: view.round, color: c.id })} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
