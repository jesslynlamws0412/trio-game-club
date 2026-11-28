import { useEffect, useRef, useState } from 'react';
import { AwardList, nameOf, useCountdown, type GameProps } from './shared';
import { paint, BG, COLORS, H, SIZES, W, type Stroke } from './Draw';
import { t } from '../i18n';

/** 只读画布：把一幅画按笔画画出来 */
function StrokeView({ strokes }: { strokes: Stroke[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    for (const s of strokes) paint(ctx, s);
  }, [strokes]);
  return <canvas ref={ref} className="draw-canvas" width={W} height={H} />;
}

export default function Relay({ room, view, act }: GameProps) {
  const left = useCountdown(view.endsInMs ?? 0, view.step);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const current = useRef<Stroke | null>(null);
  const counter = useRef(0);
  const sent = useRef(-1); // 已经提交过的步骤，防止重复提交
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(SIZES[1]);
  const [eraser, setEraser] = useState(false);
  const [text, setText] = useState('');

  const redraw = () => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    for (const s of strokes.current) paint(ctx, s);
  };

  // 换到新的一步：清空画布和输入框
  useEffect(() => {
    strokes.current = [];
    setText('');
    redraw();
  }, [view.step]);

  const submit = async () => {
    if (view.over || view.mine || sent.current === view.step) return;
    sent.current = view.step;
    const err = await act(
      view.kind === 'draw'
        ? { type: 'submit', step: view.step, strokes: strokes.current }
        : { type: 'submit', step: view.step, text: text.trim() },
    );
    if (err) sent.current = -1; // 失败（比如文字为空）可以再试
  };
  // 倒计时结束：自动交出当前的画 / 文字（文字为空时服务器会拒绝，由服务器的超时记“没写”）
  useEffect(() => {
    if (!view.over && !view.mine && left === 0) void submit();
  }, [left]);

  const pos = (e: React.PointerEvent): [number, number] => {
    const r = canvasRef.current!.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)];
  };
  const down = (e: React.PointerEvent) => {
    if (view.kind !== 'draw' || view.mine) return;
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    const s: Stroke = {
      id: `s${counter.current++}`,
      color: eraser ? BG : color,
      size: eraser ? Math.max(size * 2, 16) : size,
      points: [pos(e)],
    };
    strokes.current.push(s);
    current.current = s;
    paint(canvasRef.current!.getContext('2d')!, s);
  };
  const move = (e: React.PointerEvent) => {
    const s = current.current;
    if (!s) return;
    const from = s.points.length;
    s.points.push(pos(e));
    paint(canvasRef.current!.getContext('2d')!, s, from);
  };
  const up = () => {
    current.current = null;
  };

  if (view.over) {
    return (
      <div>
        <h2>🖍️ {t('接力画画')} · {t('所有的书')}</h2>
        {view.books.map((book: any[], b: number) => (
          <section key={b} className="panel">
            <p className="turn">{t('原词')}：<b>{view.words[b]}</b></p>
            {book.map((e, i) => (
              <div key={i}>
                <p className="hint">
                  {nameOf(room, e.by)} {e.kind === 'word' ? t('拿到的词') : e.kind === 'draw' ? t('画了') : t('写了')}
                </p>
                {e.kind === 'draw' ? <StrokeView strokes={e.strokes} /> : <p className="question">{e.text}</p>}
              </div>
            ))}
          </section>
        ))}
        <ul className="awards">
          {room.players.map((p) => (
            <li key={p.id}><span>{nameOf(room, p.id)}</span><b>{t('{n} 分', { n: view.points[p.id] })}</b></li>
          ))}
        </ul>
        <AwardList room={room} />
      </div>
    );
  }

  const drawing = view.kind === 'draw';
  return (
    <div>
      <h2>🖍️ {t('接力画画')} <small>{t('第 {a} / {b} 步', { a: view.step + 1, b: view.steps })}</small></h2>
      {!view.mine && <div className="timer">{left}</div>}

      <div className="word-card">
        {drawing ? (
          <>
            <div className="label">{t('请你画')}</div>
            <div className="word">{view.prev.text}</div>
          </>
        ) : (
          <>
            <div className="label">{t('这是什么？看画写出来')}</div>
            <StrokeView strokes={view.prev.strokes ?? []} />
          </>
        )}
      </div>

      {view.mine ? (
        <p className="hint">{t('已提交，等待其他人……')}{t('（已提交 {a} / {b}）', { a: view.submitted.length, b: room.players.length })}</p>
      ) : drawing ? (
        <>
          <canvas ref={canvasRef} className="draw-canvas active" width={W} height={H} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
          <div className="toolbar">
            <div className="swatches">
              {COLORS.map((c) => (
                <button key={c} aria-label={t('颜色') + ' ' + c} className={'swatch' + (!eraser && c === color ? ' on' : '')} style={{ background: c }} onClick={() => { setColor(c); setEraser(false); }} />
              ))}
            </div>
            <div className="sizes">
              {SIZES.map((s) => (
                <button key={s} className={'size-btn' + (s === size ? ' on' : '')} onClick={() => setSize(s)} aria-label={t('粗细') + ' ' + s}><span style={{ width: s + 2, height: s + 2 }} /></button>
              ))}
            </div>
            <button className={'btn small ' + (eraser ? 'gold' : 'ghost')} onClick={() => setEraser(!eraser)}>{t('橡皮')}</button>
            <button className="btn small ghost" onClick={() => { strokes.current.pop(); redraw(); }}>{t('撤销')}</button>
            <button className="btn small ghost" onClick={() => { strokes.current = []; redraw(); }}>{t('清空')}</button>
          </div>
          <button className="btn primary wide" onClick={submit}>{t('画好了')}</button>
        </>
      ) : (
        <div className="chat-input">
          <input value={text} maxLength={20} placeholder={t('这幅画画的是……')} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
          <button className="btn small primary" disabled={!text.trim()} onClick={submit}>{t('提交')}</button>
        </div>
      )}
    </div>
  );
}
