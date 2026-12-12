import { useCallback, useLayoutEffect, useRef, useState } from 'react';

// Keep the clicked section selected during smooth scrolling, then follow reading position.
export default function useSectionPosition(ids, getOffset, container) {
  const [current, setCurrent] = useState(ids[0] || '');
  const offset = useRef(getOffset);
  offset.current = getOffset;
  const controller = useRef(null);
  const key = ids.join(' ');
  const select = useCallback(id => controller.current?.select(id), []);
  useLayoutEffect(() => {
    const targetIds = key.split(' ').filter(Boolean);
    const readTargets = () => targetIds.map(id => document.getElementById(id)).filter(Boolean);
    if (!readTargets().length) { setCurrent(''); return; }
    const hasScrollEnd = 'onscrollend' in document;
    let frame = 0, settle = 0, intended = '', moving = false;
    const update = () => {
      frame = 0;
      const atEnd = document.documentElement.scrollHeight > innerHeight + 1
        && scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      const targets = readTargets();
      if (!targets.length) return;
      const top = offset.current();
      const passed = targets.findLast(target => target.getBoundingClientRect().top <= top);
      setCurrent(intended || (atEnd ? targets.at(-1) : passed || targets[0]).id);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const release = () => {
      intended = '';
      moving = false;
      clearTimeout(settle);
      schedule();
    };
    const settled = () => {
      if (!moving || !intended) return;
      moving = false;
      const requested = document.getElementById(intended);
      const clamped = scrollY + innerHeight >= document.documentElement.scrollHeight - 2
        && requested?.getBoundingClientRect().top > offset.current();
      if (!clamped) release();
    };
    const scroll = () => {
      schedule();
      if (!intended) return;
      moving = true;
      // Never start a timer from the click. The browser may still be waiting
      // for the first animation frame when that timer would expire.
      if (!hasScrollEnd) {
        clearTimeout(settle);
        settle = window.setTimeout(settled, 160);
      }
    };
    const keys = event => { if (['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)) release(); };
    controller.current = { select(id) {
      if (!targetIds.includes(id)) return;
      clearTimeout(settle);
      moving = false;
      intended = id;
      setCurrent(id);
    } };
    const observer = new ResizeObserver(schedule);
    const root = container.current?.closest('.discovery-detail') || container.current;
    if (root) observer.observe(root);
    update();
    window.addEventListener('scroll', scroll, {passive:true});
    if (hasScrollEnd) document.addEventListener('scrollend', settled);
    window.addEventListener('resize', schedule);
    window.addEventListener('wheel', release, {passive:true});
    window.addEventListener('touchstart', release, {passive:true});
    window.addEventListener('pointerdown', release, {passive:true});
    window.addEventListener('keydown', keys);
    return () => {
      controller.current = null;
      observer.disconnect(); clearTimeout(settle); cancelAnimationFrame(frame);
      window.removeEventListener('scroll', scroll);
      if (hasScrollEnd) document.removeEventListener('scrollend', settled);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('wheel', release);
      window.removeEventListener('touchstart', release);
      window.removeEventListener('pointerdown', release);
      window.removeEventListener('keydown', keys);
    };
  }, [key, container]);
  return { current, select };
}
