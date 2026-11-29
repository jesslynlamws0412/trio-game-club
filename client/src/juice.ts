import { useEffect, useRef } from 'react';
import { getSound } from './audio';

/**
 * 画面手感：在关键时刻给游戏卡片（或某个按钮）加一次短促的震动 / 回弹 / 光晕。
 * 用浏览器自带的 Web Animations API，动画结束后元素自动回到原样，不改任何游戏逻辑。
 * 设置里关掉“画面震动与闪光”，或系统开了“减少动态效果”，就什么都不做。
 */
export type JuiceKind = 'good' | 'bad' | 'hit' | 'win';

const GLOW: Record<JuiceKind, string> = {
  good: '0 0 0 4px #4caf7a',
  bad: '0 0 0 4px #e0574f',
  hit: '0 0 0 3px #8a6d4b',
  win: '0 0 0 6px #ffcc33',
};

// 震动幅度按事件轻重分级：答错/重击才晃，答对和胜利只做回弹，避免晃得头晕
const MOVE: Record<JuiceKind, Keyframe[]> = {
  good: [{ transform: 'scale(1)' }, { transform: 'scale(1.015)' }, { transform: 'scale(1)' }],
  bad: [0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
  hit: [0, -3, 3, -1, 0].map((y) => ({ transform: `translateY(${y}px)` })),
  win: [{ transform: 'scale(1)' }, { transform: 'scale(1.04)' }, { transform: 'scale(0.99)' }, { transform: 'scale(1)' }],
};

const DUR: Record<JuiceKind, number> = { good: 220, bad: 300, hit: 180, win: 520 };

export function motionOff(): boolean {
  return !getSound().motion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function juice(kind: JuiceKind, el: Element | null = document.querySelector('.playing')) {
  if (!el || !(el as HTMLElement).animate || motionOff()) return;
  const h = el as HTMLElement;
  const rest = getComputedStyle(h).boxShadow;
  const end = rest === 'none' ? '0 0 0 0 transparent' : rest;
  h.animate(MOVE[kind], { duration: DUR[kind], easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
  // 光晕只闪一次，远低于每秒 3 次的光敏安全线
  h.animate([{ boxShadow: GLOW[kind] }, { boxShadow: end }], { duration: DUR[kind] + 200, easing: 'ease-out' });
}

/** 服务器状态里某个值变了就调用 onChange（在渲染之后，所以能拿到最新的 DOM）。首次渲染不触发。 */
export function useOnChange<T>(value: T, onChange: (prev: T, cur: T) => void) {
  const prev = useRef(value);
  useEffect(() => {
    if (prev.current !== value) onChange(prev.current, value);
    prev.current = value;
  });
}
