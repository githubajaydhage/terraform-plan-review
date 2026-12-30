// The architecture of this project: a map of its parts, the way of a request through them, and how to set it up.
import data from './arch-data.mjs';
const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(Boolean)); return n; };
const words = (tag, text) => el(tag, '', ...text.split('`').map((t, i) => i % 2 ? el('code', '', t) : t)); // `like this` becomes code
const button = (text, click, cls = 'quiet') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = click; return b; };
const host = document.getElementById('architecture'), still = matchMedia('(prefers-reduced-motion:reduce)'), SVG = 'http://www.w3.org/2000/svg';
const map = el('div', 'arc-map'), panel = el('div', 'arc-panel'), tabs = el('div', 'row'), parts = {}, ids = Object.keys(data.parts);
const MODES = [{ name: 'The parts' }, ...data.flows, { name: 'Set it up yourself', steps: data.setup, build: true }];
let mode = 0, step = 0, part = ids[0], timer = 0;

const draw = document.createElementNS(SVG, 'svg'), top = document.createElementNS(SVG, 'svg'); for (const s of [draw, top]) s.setAttribute('aria-hidden', 'true'); top.classList.add('arc-top');
map.append(draw, ...ids.map(id => { const p = data.parts[id], [c, r] = p.at.split(' '), b = button('', () => { mode = 0; part = id; show(); }, 'arc-part'); b.append(p.name); b.style.setProperty('--c', c); b.style.setProperty('--r', r); parts[id] = b; return b; }), top);
map.style.setProperty('--cols', Math.max(...ids.map(id => +data.parts[id].at.split(' ')[0]))); map.style.setProperty('--rows', Math.max(...ids.map(id => +data.parts[id].at.split(' ')[1])));

const middle = id => { const b = parts[id]; return [b.offsetLeft + b.offsetWidth / 2, b.offsetTop + b.offsetHeight / 2]; };
// From the edge of one box to the edge of the next
function ends(a, b) {
  const [x, y] = middle(a), [u, v] = middle(b), dx = u - x, dy = v - y;
  const cut = (id, gap) => Math.min((parts[id].offsetWidth / 2 + gap) / Math.abs(dx || 1e-9), (parts[id].offsetHeight / 2 + gap) / Math.abs(dy || 1e-9)), s = cut(a, 3), e = 1 - cut(b, 5);
  return [x + dx * s, y + dy * s, x + dx * e, y + dy * e];
}
function line(a, b, cls) {
  const [x, y, u, v] = ends(a, b), n = document.createElementNS(SVG, 'path'), t = Math.atan2(v - y, u - x), w = 7, tip = s => `${u - w * Math.cos(t + s)} ${v - w * Math.sin(t + s)}`;
  n.setAttribute('d', `M${x} ${y}L${u} ${v}M${tip(0.5)}L${u} ${v}L${tip(-0.5)}`); n.setAttribute('class', cls); draw.append(n);
}
const here = () => MODES[mode].steps?.[step], way = () => (here()?.path || '').split(' ').filter(Boolean);
function lines() {
  draw.replaceChildren(); const on = way(), built = ready(), pairs = on.slice(1).map((b, i) => [on[i], b]), lit = new Set(pairs.map(p => p.join())), back = new Set(pairs.map(p => [...p].reverse().join()));
  for (const l of data.links) { const [a, b] = l.split(' '); if (!lit.has([a, b].join()) && !back.has([a, b].join())) line(a, b, built && !(built.has(a) && built.has(b)) ? 'gone' : ''); }
  for (const [a, b] of pairs) line(a, b, 'on');
}
// While you set it up, only the parts that exist by now are drawn solid
const ready = () => MODES[mode].build ? new Set(MODES[mode].steps.slice(0, step + 1).flatMap(s => (s.has || '').split(' '))) : null;
async function travel() {
  const on = way(), mine = here(); if (still.matches || on.length < 2) return;
  const dot = document.createElementNS(SVG, 'circle'); dot.setAttribute('r', 7); top.replaceChildren(dot);
  for (let i = 1; i < on.length && here() === mine; i++) { const [x, y, u, v] = ends(on[i - 1], on[i]); try { await dot.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: `translate(${u}px,${v}px)` }], { duration: 300 + Math.hypot(u - x, v - y) * 2.6, easing: 'ease-in-out', fill: 'forwards' }).finished; } catch { break; } }
  dot.remove();
}
const copy = text => button('Copy', async ev => { try { await navigator.clipboard.writeText(text); ev.target.textContent = 'Copied'; } catch { ev.target.textContent = 'Select it and copy'; } });
const terminal = (text, title) => el('div', 'arc-code', el('p', 'arc-from', title, copy(text)), el('pre', '', text));
function source(c) {
  if (!c) return null; const a = el('a', '', `${c.file}, line ${c.line}`); a.href = `https://github.com/githubajaydhage/${data.repo}/blob/${data.commit}/${c.file}#L${c.line}-L${c.line + c.lines - 1}`;
  return el('div', 'arc-code', el('p', 'arc-from', 'The real code: ', a), el('pre', '', c.text));
}
const stop = () => { clearInterval(timer); timer = 0; };
function go(to) { step = to; show(); travel(); }
function show(keep) {
  const m = MODES[mode], s = here(), on = way(), built = ready(); if (!keep) stop();
  tabs.childNodes.forEach((b, i) => b.setAttribute('aria-pressed', i === mode));
  for (const id of ids) { const b = parts[id]; b.className = `arc-part${s && on.includes(id) || built && (s.has || '').split(' ').includes(id) ? ' on' : ''}${built && !built.has(id) ? ' gone' : ''}`; if (s) b.removeAttribute('aria-pressed'); else b.setAttribute('aria-pressed', id === part); }
  if (!s) { const p = data.parts[part]; panel.replaceChildren(el('h3', '', p.name), words('p', p.what), source(p.code) || '', p.try ? terminal(p.try, 'See it on your cluster'.replace('on your cluster', p.where || 'on your cluster')) : ''); }
  else {
    const count = m.steps.length, back = button('Back', () => go(step - 1)), next = button(step < count - 1 ? 'Next' : 'From the start', () => go((step + 1) % count), ''), play = button(timer ? 'Pause' : 'Play', () => { if (timer) { stop(); play.textContent = 'Play'; return; } go(step < count - 1 ? step + 1 : 0); timer = setInterval(() => { if (step >= count - 1) { stop(); show(); return; } step++; show(true); travel(); }, 5200); show(true); });
    back.disabled = !step; const was = document.activeElement?.textContent, inside = panel.contains(document.activeElement);
    panel.replaceChildren(el('div', 'row arc-steps', back, next, m.build ? null : play, el('span', '', `${step + 1} of ${count}`)), words('p', s.say), s.run ? terminal(s.run, m.build ? 'In your terminal' : 'What a person types') : '', source(s.code) || '');
    if (inside) (was === 'Back' && step ? back : was === 'Play' || was === 'Pause' ? play : next).focus({ preventScroll: true });
  }
  lines();
}
tabs.append(...MODES.map((m, i) => button(m.name, () => { mode = i; step = 0; show(); travel(); }))); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'What to look at'); panel.setAttribute('aria-live', 'polite');
host.append(el('h2', '', 'How it is built, end to end'), words('p', data.lead), el('div', 'plate arc', tabs, el('div', 'arc-two', map, panel)), el('h3', '', 'Before you use it for real'), el('ul', 'arc-real', ...data.real.map(t => words('li', t))));
show(); new ResizeObserver(lines).observe(map); document.fonts?.ready.then(lines);
