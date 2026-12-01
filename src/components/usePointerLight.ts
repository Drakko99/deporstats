import { useEffect } from 'react';

/** Solo mide las superficies bajo el puntero. Las listas largas no aumentan el coste por frame. */
export default function usePointerLight() {
  useEffect(() => {
    let frame = 0, x = 0, y = 0;
    let active = new Set<HTMLElement>();
    const clear = () => {
      cancelAnimationFrame(frame); frame = 0;
      active.forEach(el => el.removeAttribute('data-lit')); active.clear();
    };
    const paint = () => {
      frame = 0;
      const next = new Set<HTMLElement>();
      let node = document.elementFromPoint(x,y)?.closest<HTMLElement>('.glass,[data-glow]') ?? null;
      while (node) {
        next.add(node);
        const box = node.getBoundingClientRect();
        node.style.setProperty('--pointer-x', (x-box.left)+'px');
        node.style.setProperty('--pointer-y', (y-box.top)+'px');
        node.setAttribute('data-lit','');
        node = node.parentElement?.closest<HTMLElement>('.glass,[data-glow]') ?? null;
      }
      active.forEach(el => { if (!next.has(el)) el.removeAttribute('data-lit'); });
      active = next;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      x=e.clientX; y=e.clientY;
      if (!frame) frame=requestAnimationFrame(paint);
    };
    const leave = (e: PointerEvent) => { if (!e.relatedTarget) clear(); };
    window.addEventListener('pointermove',move,{passive:true});
    window.addEventListener('pointerout',leave);
    window.addEventListener('blur',clear);
    return () => { window.removeEventListener('pointermove',move); window.removeEventListener('pointerout',leave); window.removeEventListener('blur',clear); clear(); };
  },[]);
}
