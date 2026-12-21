// Dragging by touch, pen or mouse.
//
// Tray chips scroll sideways and lift upward: `touch-action: pan-x` in the CSS
// leaves sideways swipes to the browser and gives vertical moves to us, so
// scrolling the tray and pulling an exercise out of it never compete.

const EDGE = 70;

/**
 * opts.list      element the item can be dropped into
 * opts.rows      () => current row elements, top to bottom
 * opts.lift      'up' for tray chips, 'any' for handles
 * opts.onDrop    (index) => void, where index is the gap between rows
 */
export function draggable(el, opts) {
  el.addEventListener('pointerdown', (down) => {
    if (down.button || !down.isPrimary) return;
    let ghost = null;
    let gap = null;
    let raf = 0;
    let x = down.clientX;
    let y = down.clientY;
    const src = opts.source?.() || el;
    const box = src.getBoundingClientRect();
    const line = document.createElement('div');
    line.className = 'dropline';

    const begin = () => {
      ghost = src.cloneNode(true);
      ghost.classList.add('ghost');
      ghost.removeAttribute('id');
      ghost.dataset.t = src.closest('[data-t]')?.dataset.t || '';
      ghost.style.width = `${box.width}px`;
      // An open sheet covers everything outside it, so the ghost goes inside.
      (src.closest('dialog') || document.body).append(ghost);
      document.body.classList.add('dragging');
      src.classList.add('lifted');
      raf = requestAnimationFrame(scroll);
    };
    const place = () => {
      ghost.style.transform = `translate(${x - (down.clientX - box.left)}px, ${y - (down.clientY - box.top)}px)`;
      const zone = opts.scroller.getBoundingClientRect();
      const inside = x >= zone.left && x <= zone.right && y >= zone.top - 40 && y <= zone.bottom;
      opts.list.classList.toggle('over', inside);
      if (!inside) { gap = null; line.remove(); return; }
      const rows = opts.rows();
      gap = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return y < b.top + Math.min(b.height / 2, 60); });
      if (gap < 0) gap = rows.length;
      const next = rows[gap] || null;
      if (line.parentNode !== opts.list || line.nextElementSibling !== next) {
        if (next) opts.list.insertBefore(line, next);
        else if (rows.length) rows[rows.length - 1].after(line);
        else opts.list.prepend(line);
      }
    };
    const scroll = () => {
      const z = opts.scroller.getBoundingClientRect();
      if (y < z.top + EDGE) opts.scroller.scrollTop -= Math.min(12, (z.top + EDGE - y) / 5);
      else if (y > z.bottom - EDGE && y < z.bottom) opts.scroller.scrollTop += Math.min(12, (y - z.bottom + EDGE) / 5);
      place();
      raf = requestAnimationFrame(scroll);
    };
    const moveTo = (e) => {
      if (e.pointerId !== down.pointerId) return;
      x = e.clientX; y = e.clientY;
      if (ghost) return;
      const dx = Math.abs(x - down.clientX);
      const dy = y - down.clientY;
      const touch = down.pointerType !== 'mouse';
      if (opts.lift === 'up' && touch ? dy < -8 && -dy > dx : Math.hypot(dx, dy) > 5) begin();
    };
    const end = (e) => {
      if (e.type !== 'keydown' && e.pointerId !== down.pointerId) return;
      if (e.type === 'keydown' && e.key !== 'Escape') return;
      ac.abort();
      if (!ghost) return;
      cancelAnimationFrame(raf);
      ghost.remove(); line.remove();
      src.classList.remove('lifted');
      document.body.classList.remove('dragging');
      opts.list.classList.remove('over');
      // The browser may send a click after a drag: that must not also add it.
      const eat = (c) => { c.preventDefault(); c.stopPropagation(); };
      addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', eat, true), 60);
      if (e.type === 'pointerup' && gap != null) opts.onDrop(gap);
    };
    const ac = new AbortController();
    const o = { signal: ac.signal };
    addEventListener('pointermove', moveTo, o);
    addEventListener('pointerup', end, o);
    addEventListener('pointercancel', end, o);
    addEventListener('keydown', end, o);
  });
}
