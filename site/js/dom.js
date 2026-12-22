// h('button.tick', { onclick, 'aria-label': '…' }, child, …). Text children are
// always inserted as text, never as markup.
export function h(spec, props, ...kids) {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (props instanceof Node || typeof props !== 'object' || props === null || Array.isArray(props)) { kids.unshift(props); props = {}; }
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter((c) => c != null && c !== false));
  return el;
}

const NS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

const PATHS = {
  back: 'M15 5l-7 7 7 7', prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', down: 'M6 9l6 6 6-6',
  plus: 'M12 5v14M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5', close: 'M6 6l12 12M18 6L6 18',
  more: 'M5 12h.01M12 12h.01M19 12h.01', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  timer: 'M12 8v5l3 2M9 2h6M12 21a8 8 0 100-16 8 8 0 000 16z',
  play: 'M8 5.5v13l10.5-6.500z', pause: 'M8.500 6v12M15.500 6v12',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
};
export const icon = (name) => s('svg', { viewBox: '0 0 24 24', class: `i i-${name}`, 'aria-hidden': 'true' }, s('path', { d: PATHS[name] }));

const arc = (cx, cy, r, a0, a1) => {
  const p = (a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)].map((n) => n.toFixed(2)).join(' ');
  return `M${p(a0)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`;
};

/** A weight plate seen face on: one color per workout, a steel ring for abs. */
export function plate(types, abs = false) {
  const el = s('svg', { viewBox: '0 0 44 44', class: 'plate', 'aria-hidden': 'true' });
  if (types.length === 1) el.append(s('circle', { cx: 22, cy: 22, r: 15.3, 'data-t': types[0], class: 'weight' }));
  else types.forEach((t, i) => {
    const step = (2 * Math.PI) / types.length;
    const off = types.length === 2 ? Math.PI : 0; // first workout on the left
    el.append(s('path', { d: arc(22, 22, 15.3, off + i * step + 0.07, off + (i + 1) * step - 0.07), 'data-t': t, class: 'weight' }));
  });
  if (abs) el.append(s('circle', { cx: 22, cy: 22, r: 20.8, class: 'steel' }));
  return el;
}
