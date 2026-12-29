import { ACTIONS, headline, markdown, review } from './review.mjs';
import { EXAMPLE } from './example.mjs';
const $ = id => document.getElementById(id), el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
let now;
function show(plan, from) {
  now = review(plan); $('headline').textContent = headline(now); $('from').textContent = from;
  $('look').hidden = !now.findings.length; $('everything').hidden = !now.resources.length;
  $('findings').replaceChildren(...now.findings.map(f => { const a = el('article'); a.append(el('span', `lamp ${f.level === 'stop' ? 'bad' : 'warn'}`), el('b', '', f.message), el('code', '', f.address), el('p', '', f.why)); return a; }));
  $('modules').replaceChildren(...[...new Set(now.resources.map(r => r.module))].sort().map(m => {
    const s = el('div', 'module'), box = el('div', 'plate'); s.append(el('h3', '', m || 'Main folder'), box);
    for (const r of now.resources.filter(x => x.module === m)) {
      const d = el('details', `a-${r.action}`), top = el('summary'), t = el('table'), b = el('tbody'), changes = r.changes.filter(c => c.secret || c.unknown || c.before !== null || c.after !== null);
      top.append(el('b', '', ACTIONS[r.action]), el('code', '', m ? r.address.slice(m.length + 1) : r.address), el('span', 'n', r.why.length ? `because of ${r.why.join(', ')}` : `${changes.length} ${changes.length === 1 ? 'value' : 'values'}`));
      for (const c of changes) { const tr = el('tr'), th = el('th', '', c.path), td = el('td'); th.scope = 'row'; if (c.secret) td.append('sensitive, not shown'); else { if (c.before !== null && c.before !== undefined) td.append(el('span', 'old', c.before), ' '); td.append(c.unknown ? 'known after apply' : el('span', 'new', c.after ?? 'removed')); } tr.append(th, td); b.append(tr); }
      t.append(b); d.append(top, t); box.append(d);
    }
    return s;
  }));
}
async function open(file) {
  if (!file) return;
  try { show(JSON.parse(await file.text()), `From ${file.name}`); }
  catch (e) { $('headline').textContent = 'I cannot read this file'; $('from').textContent = e instanceof SyntaxError ? 'It is not JSON. Use terraform show -json plan.out.' : e.message; $('look').hidden = $('everything').hidden = true; now = null; }
}
$('file').onchange = ev => open(ev.target.files[0]);
$('example').onclick = () => show(EXAMPLE, 'An example, not a real plan');
$('copy').onclick = async () => { if (!now) return; try { await navigator.clipboard.writeText(markdown(now)); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Your browser did not allow it'; } setTimeout(() => { $('copy').textContent = 'Copy for a pull request'; }, 2000); };
addEventListener('dragover', ev => { ev.preventDefault(); document.body.classList.add('drop'); });
addEventListener('dragleave', ev => { if (!ev.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', ev => { ev.preventDefault(); document.body.classList.remove('drop'); open(ev.dataTransfer.files[0]); });
show(EXAMPLE, 'An example, not a real plan');
