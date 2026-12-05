// Ladder editor: toolbar, rung list, variable picker, undo.
// Tap a tool then a cell, or drag a tool onto a cell. Drag an element to move it.
import { OUT, MAXROWS, CONTACTS, COILS, TIMERS, NAMES, key, emptyRung, layout, parsePT, fmtTime } from './engine.js';
import { rungSVG, toolIcon, esc } from './render.js';

export const TOOLS = [
  { id: 'SEL', label: 'Select', tip: 'Click an element to edit it' },
  { id: 'NO', label: 'Contact', tip: 'Normally open: passes power while its variable is ON' },
  { id: 'NC', label: 'NC', tip: 'Normally closed: passes power while its variable is OFF' },
  { id: 'P', label: 'Rising', tip: 'Passes power for one scan when its variable turns ON' },
  { id: 'N', label: 'Falling', tip: 'Passes power for one scan when its variable turns OFF' },
  { id: 'COIL', label: 'Coil', tip: 'Writes the rung result to a variable, every scan' },
  { id: 'SET', label: 'Set', tip: 'Turns its variable ON and leaves it ON' },
  { id: 'RST', label: 'Reset', tip: 'Turns its variable OFF (or clears a counter)' },
  { id: 'TON', label: 'On-delay', tip: 'Output turns ON after the input has been ON for the preset time' },
  { id: 'TOF', label: 'Off-delay', tip: 'Output stays ON for the preset time after the input turns OFF' },
  { id: 'TP', label: 'Pulse', tip: 'Output is ON for exactly the preset time after a trigger' },
  { id: 'CTU', label: 'Count', tip: 'Counts each time its input turns ON' },
  { id: 'CMP', label: 'Compare', tip: 'Passes power while a comparison is true' },
  { id: 'LINK', label: 'Branch', tip: 'Vertical wire: click a cell to join it to the row below at its right edge' },
  { id: 'ERASE', label: 'Erase', tip: 'Click an element or a branch wire to remove it' },
];
const DESC = {
  NO: 'Closes (passes power) while the variable is ON.',
  NC: 'Closes (passes power) while the variable is OFF.',
  P: 'Passes power for a single scan at the moment the variable goes OFF → ON.',
  N: 'Passes power for a single scan at the moment the variable goes ON → OFF.',
  COIL: 'The variable follows the rung: ON while power reaches the coil, OFF otherwise.',
  SET: 'When power arrives, the variable turns ON and stays ON until something resets it.',
  RST: 'When power arrives, the variable turns OFF. Pointed at a counter, it clears the count.',
  TON: 'Q turns ON once the input has stayed ON for the preset time PT. Input OFF resets it.',
  TOF: 'Q turns ON with the input and stays ON for PT after the input goes OFF.',
  TP: 'A rising input starts a pulse: Q is ON for exactly PT, however long the input is held.',
  CTU: 'Each OFF → ON of the input adds 1 to CV. Q is ON while CV ≥ PV.',
  CMP: 'Passes power while the comparison is true.',
};
// on a phone the editor draws only the columns in use (plus one), so a rung fits the screen
const narrow = matchMedia('(max-width: 700px)');
const family = t => (CONTACTS.includes(t) ? 'c' : COILS.includes(t) ? 'o' : t);

export class Editor {
  constructor(host, bar, opt) {
    this.host = host; this.bar = bar; this.o = opt;
    this.program = opt.program;
    this.tool = 'SEL';
    this.undoStack = []; this.redoStack = [];
    this.flows = null; this.inst = null; this.cache = []; this.sel = null; this.pop = null;
    this.allowed = TOOLS.filter(t => t.id === 'SEL' || t.id === 'ERASE' || opt.tools.includes(t.id));
    this.buildBar();
    this.build();
    this.onDown = e => this.down(e);
    this.onKey = e => this.keydown(e);
    this.onDocDown = e => { if (this.pop && !this.pop.contains(e.target)) this.closePop(); };
    this.onClick = e => { const a = e.target.closest('[data-act]'); if (a) this.rungAct(a.dataset.act, +a.closest('.rung')?.dataset.i); };
    this.onBarDown = e => this.barDown(e);
    // a finger on an element drags it; without this the page would scroll instead
    this.onTouch = e => { if (e.target.closest?.('.hit.full')) e.preventDefault(); };
    host.addEventListener('pointerdown', this.onDown);
    host.addEventListener('click', this.onClick);
    host.addEventListener('touchstart', this.onTouch, { passive: false });
    bar.addEventListener('pointerdown', this.onBarDown);
    document.addEventListener('keydown', this.onKey);
    document.addEventListener('pointerdown', this.onDocDown, true);
  }

  destroy() {
    this.closePop();
    this.g?.stop();
    this.host.removeEventListener('pointerdown', this.onDown);
    this.host.removeEventListener('click', this.onClick);
    this.host.removeEventListener('touchstart', this.onTouch);
    this.bar.removeEventListener('pointerdown', this.onBarDown);
    document.removeEventListener('keydown', this.onKey);
    document.removeEventListener('pointerdown', this.onDocDown, true);
  }

  // ----- toolbar -----
  buildBar() {
    const fresh = this.o.fresh || [];
    let n = 0;
    this.keys = {};
    const btn = t => {
      const k = t.id === 'SEL' ? 'Esc' : t.id === 'ERASE' ? 'E' : t.id === 'LINK' ? 'B' : n < 9 ? String(++n) : '';
      if (k && k !== 'Esc') this.keys[k.toLowerCase()] = t.id;
      return `<button class="tool" data-tool="${t.id}" title="${esc(t.tip)}${k ? `  [${k}]` : ''}">${toolIcon(t.id)}<span>${t.label}</span>${k ? `<kbd>${k}</kbd>` : ''}${fresh.includes(t.id) ? '<i class="new">NEW</i>' : ''}</button>`;
    };
    this.bar.innerHTML = this.allowed.map(btn).join('')
      + `<span class="grow"></span><button class="tool mini" data-do="undo" title="Undo  [⌘Z]">↶</button><button class="tool mini" data-do="redo" title="Redo  [⇧⌘Z]">↷</button>`;
    this.bar.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tool) this.setTool(b.dataset.tool);
      else if (b.dataset.do === 'undo') this.undo();
      else if (b.dataset.do === 'redo') this.redo();
    };
    this.setTool('SEL');
  }

  setTool(id) {
    this.tool = id;
    this.host.dataset.tool = id;
    for (const b of this.bar.querySelectorAll('[data-tool]')) b.classList.toggle('active', b.dataset.tool === id);
  }

  // ----- rung list -----
  build() {
    const one = this.program.length === 1;
    this.host.innerHTML = this.program.map((_, i) => `
      <div class="rung" data-i="${i}">
        <div class="gut"><b>${i + 1}</b><div class="gbtn">
          <button data-act="up" title="Move rung up"${i ? '' : ' disabled'}>▲</button>
          <button data-act="down" title="Move rung down"${i < this.program.length - 1 ? '' : ' disabled'}>▼</button>
          <button data-act="del" title="${one ? 'Clear rung' : 'Delete rung'}">✕</button></div></div>
        <div class="svgw"></div>
      </div>`).join('') + `<button class="addr" data-act="add">+ Add rung</button>`;
    this.cache = [];
    this.paint(this.flows, this.inst);
  }

  paint(flows, inst) {
    this.flows = flows; this.inst = inst;
    if (this.g) return;                 // keep the picture still under a finger
    const els = this.host.querySelectorAll('.svgw');
    this.program.forEach((R, i) => {
      const html = rungSVG(R, { flow: flows?.[i], inst, interactive: true, compact: narrow.matches, sel: this.sel && this.sel.ri === i ? this.sel : null });
      if (html !== this.cache[i] && els[i]) { els[i].innerHTML = html; this.cache[i] = html; }
    });
  }

  // ----- change tracking -----
  snap() { this.undoStack.push(JSON.stringify(this.program)); if (this.undoStack.length > 100) this.undoStack.shift(); this.redoStack = []; }
  changed(rebuild) {
    this.flows = null;
    if (rebuild) this.build(); else this.paint(null, null);
    this.o.onChange(this.program);
  }
  restore(json) { this.program.splice(0, this.program.length, ...JSON.parse(json)); this.closePop(); this.changed(true); }
  undo() { if (!this.undoStack.length) return; this.redoStack.push(JSON.stringify(this.program)); this.restore(this.undoStack.pop()); }
  redo() { if (!this.redoStack.length) return; this.undoStack.push(JSON.stringify(this.program)); this.restore(this.redoStack.pop()); }
  load(program) { this.snap(); this.program.splice(0, this.program.length, ...JSON.parse(JSON.stringify(program))); this.closePop(); this.changed(true); }

  // ----- input -----
  keydown(e) {
    if (e.target.closest('input, select, textarea')) { if (e.key === 'Escape' || e.key === 'Enter') this.closePop(); return; }
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
    if (mod || e.altKey) return;
    if (e.key === 'Escape') { if (this.pop) this.closePop(); else this.setTool('SEL'); return; }
    if ((e.key === 'Backspace' || e.key === 'Delete') && this.sel) {
      const { ri, r, c } = this.sel;
      this.snap(); delete this.program[ri].cells[key(r, c)]; this.closePop(); this.changed();
      return;
    }
    const t = this.keys[e.key.toLowerCase()];
    if (t) { this.closePop(); this.setTool(t); }
  }

  // A press on a cell: a tap places or edits, a drag (on an element) moves it.
  down(e) {
    let hit = e.target.closest('.hit');
    // closing the picker redraws the rung, which replaces the element that was pressed
    if (hit && !hit.isConnected) hit = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.hit');
    if (!hit || !this.host.contains(hit) || e.button > 0 || this.g) return;
    if (e.pointerType === 'mouse') e.preventDefault();
    const at = { ri: +hit.closest('.rung').dataset.i, r: +hit.dataset.r, c: +hit.dataset.c };
    const cell = this.program[at.ri].cells[key(at.r, at.c)];
    try { this.host.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    this.gesture(e, {
      t: cell?.t, label: cell ? cell.v || cell.a || '' : '', canDrag: !!cell,
      tap: () => this.place(at.ri, at.r, at.c),
      drop: to => this.move(at, to),
    });
  }

  // A press on a tool: a tap selects it (the click handler), a drag carries it onto a cell.
  barDown(e) {
    const b = e.target.closest('[data-tool]');
    if (!b || e.button > 0 || this.g) return;
    const t = b.dataset.tool;
    if (t === 'SEL' || t === 'ERASE' || t === 'LINK') return;
    this.gesture(e, { t, label: TOOLS.find(x => x.id === t).label, canDrag: true, drop: to => this.place(to.ri, to.r, to.c, t) });
  }

  gesture(e, g) {
    const far = ev => Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 8;
    let ghost = null, mark = null;
    const show = ev => {
      ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
      const to = this.cellAt(ev.clientX, ev.clientY, g.t);
      mark.hidden = !to;
      if (to) { const b = to.el.getBoundingClientRect(); Object.assign(mark.style, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px' }); }
    };
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return;
      if (!ghost) {
        if (!g.canDrag || !far(ev)) return;
        this.closePop();
        ghost = document.createElement('div'); ghost.className = 'dragghost';
        ghost.innerHTML = toolIcon(g.t) + (g.label ? `<span>${esc(g.label)}</span>` : '');
        mark = document.createElement('div'); mark.className = 'dropmark';
        document.body.append(mark, ghost);
        document.body.classList.add('dragging');
      }
      ev.preventDefault();
      show(ev);
    };
    const stop = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      ghost?.remove(); mark?.remove();
      document.body.classList.remove('dragging');
      this.g = null;
    };
    const end = ev => {
      if (ev.pointerId !== e.pointerId) return;
      const dragged = !!ghost;
      stop();
      if (ev.type === 'pointercancel') return this.paint(this.flows, this.inst);   // the browser took over (scrolling)
      if (dragged) { const to = this.cellAt(ev.clientX, ev.clientY, g.t); if (to) g.drop(to); }
      else if (g.tap && !far(ev)) g.tap();
      this.paint(this.flows, this.inst);
    };
    g.stop = stop;
    this.g = g;
    addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }

  // the cell under a point; a coil always lands in the output column of that row
  cellAt(x, y, t) {
    let el = document.elementFromPoint(x, y)?.closest?.('.hit');
    if (!el || !this.host.contains(el)) return null;
    if (COILS.includes(t)) el = el.closest('svg').querySelector(`.hit[data-r="${el.dataset.r}"][data-c="${OUT}"]`) || el;
    return { ri: +el.closest('.rung').dataset.i, r: +el.dataset.r, c: +el.dataset.c, el };
  }

  // move an element to another cell (any rung); an element already there swaps places
  move(a, b) {
    const A = this.program[a.ri], B = this.program[b.ri], ka = key(a.r, a.c), kb = key(b.r, b.c);
    const cell = A.cells[ka];
    if (!cell || (a.ri === b.ri && ka === kb)) return;
    if (!COILS.includes(cell.t) && b.c === OUT) return this.o.toast('The last column is for coils. Put contacts and blocks to the left of it.');
    this.snap();
    const other = B.cells[kb];
    B.cells[kb] = cell;
    if (other) A.cells[ka] = other; else delete A.cells[ka];
    this.changed();
  }

  rungAct(act, i) {
    const p = this.program;
    this.closePop();
    if (act === 'add') { this.snap(); p.push(emptyRung()); }
    else if (act === 'del') { this.snap(); if (p.length > 1) p.splice(i, 1); else p[0] = emptyRung(); }
    else if (act === 'up' && i > 0) { this.snap(); [p[i - 1], p[i]] = [p[i], p[i - 1]]; }
    else if (act === 'down' && i < p.length - 1) { this.snap(); [p[i + 1], p[i]] = [p[i], p[i + 1]]; }
    else return;
    this.changed(true);
  }

  place(ri, r, c, t = this.tool) {
    const R = this.program[ri];
    let k = key(r, c);
    if (t === 'SEL') { if (R.cells[k]) this.openPop(ri, r, c); return; }
    if (t === 'ERASE') {
      if (R.cells[k]) { this.snap(); delete R.cells[k]; }
      else if (R.links[k]) { this.snap(); delete R.links[k]; }
      else if (r > 0 && R.links[key(r - 1, c)]) { this.snap(); delete R.links[key(r - 1, c)]; }
      else return;
      return this.changed();
    }
    if (t === 'LINK') {
      if (c >= OUT) return this.o.toast('Branches have to join before the output column.');
      if (r >= MAXROWS - 1) return;
      this.snap();
      if (R.links[k]) delete R.links[k]; else R.links[k] = true;
      return this.changed();
    }
    if (COILS.includes(t)) { c = OUT; k = key(r, c); }
    else if (c === OUT) return this.o.toast('The last column is for coils. Put contacts and blocks to the left of it.');
    const old = R.cells[k];
    if (old && old.t === t) return this.openPop(ri, r, c);
    this.snap();
    const cell = { t };
    if (old && family(old.t) === family(t)) cell.v = old.v;
    if (TIMERS.includes(t)) { cell.v = old && TIMERS.includes(old.t) ? old.v : this.freeName('T'); cell.pt = old?.pt ?? 1000; }
    if (t === 'CTU') { cell.v = this.freeName('C'); cell.pv = 3; }
    if (t === 'CMP') { cell.a = this.numSources()[0]?.name || ''; cell.op = '>='; cell.b = '1'; }
    R.cells[k] = cell;
    this.changed();
    this.openPop(ri, r, c);
  }

  // ----- names available to the picker -----
  instances() {
    const out = {};
    for (const R of this.program) for (const k in R.cells) {
      const c = R.cells[k];
      if (c.v && (TIMERS.includes(c.t) || c.t === 'CTU')) out[c.v] = c.t;
    }
    return out;
  }
  freeName(p) { const used = this.instances(); for (let i = 1; ; i++) if (!used[p + i]) return p + i; }
  numSources() {
    return Object.entries(this.instances()).map(([n, t]) => t === 'CTU'
      ? { name: n + '.CV', desc: `count of ${n}` } : { name: n + '.ET', desc: `elapsed time of ${n}` });
  }

  // ----- picker popover -----
  closePop() {
    if (this.pop) { this.pop.remove(); this.pop = null; }
    if (this.sel) { this.sel = null; this.paint(this.flows, this.inst); }
  }

  openPop(ri, r, c) {
    this.closePop();
    const cell = this.program[ri].cells[key(r, c)];
    if (!cell) return;
    this.sel = { ri, r, c };
    this.paint(this.flows, this.inst);
    const pop = this.pop = document.createElement('div');
    pop.className = 'pop';
    let dirty = false;
    const touch = () => { if (!dirty) { this.snap(); dirty = true; } };
    const draw = () => { pop.innerHTML = this.popHTML(cell); };
    draw();
    document.body.append(pop);

    const anchor = this.host.querySelector(`.rung[data-i="${ri}"] .hit[data-r="${r}"][data-c="${c}"]`);
    const a = anchor.getBoundingClientRect();
    let top = a.bottom + 6;
    if (top + pop.offsetHeight > innerHeight - 10) top = Math.max(8, a.top - pop.offsetHeight - 6);
    pop.style.left = Math.max(8, Math.min(a.left, innerWidth - pop.offsetWidth - 10)) + 'px';
    pop.style.top = top + 'px';

    pop.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.close != null) return this.closePop();
      if (b.dataset.del != null) { touch(); delete this.program[ri].cells[key(r, c)]; this.closePop(); return this.changed(); }
      touch();
      if (b.dataset.v != null) {
        cell.v = b.dataset.v;
        this.changed();
        if (family(cell.t) === 'c' || family(cell.t) === 'o') return this.closePop();
      } else if (b.dataset.pt != null) { cell.pt = +b.dataset.pt; this.changed(); }
      else if (b.dataset.pv != null) { cell.pv = +b.dataset.pv; this.changed(); }
      else if (b.dataset.a != null) { cell.a = b.dataset.a; this.changed(); }
      else if (b.dataset.op != null) { cell.op = b.dataset.op; this.changed(); }
      draw();
    });
    pop.addEventListener('input', e => {
      const f = e.target.dataset.f, val = e.target.value.trim();
      if (f === 'pt') { const ms = parsePT(val); e.target.classList.toggle('bad', !ms); if (!ms) return; touch(); cell.pt = ms; }
      else if (f === 'pv') { const n = parseInt(val, 10); e.target.classList.toggle('bad', !(n > 0)); if (!(n > 0)) return; touch(); cell.pv = n; }
      else if (f === 'b') { touch(); cell.b = val; }
      else return;
      this.changed();
    });
    pop.querySelector('input')?.select();
  }

  popHTML(cell) {
    const t = cell.t, vars = this.o.vars, inst = this.instances();
    const chip = (name, desc, attr = 'v', cur = cell.v) =>
      `<button class="chip${String(cur) === String(name) ? ' on' : ''}" data-${attr}="${esc(name)}"><b>${esc(name)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}</button>`;
    const group = (title, items) => (items.length ? `<h5>${title}</h5><div class="chips">${items.join('')}</div>` : '');
    const of = kind => vars.filter(v => v.kind === kind).map(v => chip(v.name, v.desc));
    let body = '';

    if (CONTACTS.includes(t)) {
      const qs = Object.entries(inst).map(([n, ty]) => chip(n + '.Q', ty === 'CTU' ? 'counter reached its target' : 'timer output'));
      body = group('Inputs', of('in')) + group('Outputs', of('out')) + group('Memory', of('mem')) + group('Timers & counters', qs);
    } else if (COILS.includes(t)) {
      const cs = t === 'RST' ? Object.entries(inst).filter(([, ty]) => ty === 'CTU').map(([n]) => chip(n, 'clear this counter')) : [];
      body = group('Outputs', of('out')) + group('Memory', of('mem')) + group('Counters', cs);
    } else if (TIMERS.includes(t)) {
      const names = ['T1', 'T2', 'T3', 'T4'];
      body = group('Timer name', names.map(n => chip(n, '')))
        + `<h5>Preset time (PT)</h5><div class="row"><input data-f="pt" value="${fmtTime(cell.pt)}" spellcheck="false"><span class="hint">e.g. 3s, 500ms</span></div>`
        + `<div class="chips">${[500, 1000, 2000, 3000, 5000, 10000].map(ms => chip(ms, '', 'pt', cell.pt).replace(`<b>${ms}</b>`, `<b>${fmtTime(ms)}</b>`)).join('')}</div>`;
    } else if (t === 'CTU') {
      body = group('Counter name', ['C1', 'C2', 'C3'].map(n => chip(n, '')))
        + `<h5>Target count (PV)</h5><div class="row"><input data-f="pv" value="${cell.pv}" inputmode="numeric"><span class="hint">Q turns ON at this count</span></div>`
        + `<p class="popnote">To clear it, point a <b>Reset</b> coil at ${esc(cell.v)}.</p>`;
    } else if (t === 'CMP') {
      const src = this.numSources();
      body = (src.length ? group('Value', src.map(s => chip(s.name, s.desc, 'a', cell.a))) : `<p class="popnote">Add a timer or a counter first. Then you can compare its value here.</p>`)
        + `<h5>Is</h5><div class="chips">${['<', '<=', '=', '<>', '>=', '>'].map(op => chip(op, '', 'op', cell.op).replace('&lt;&gt;</b>', '≠</b>')).join('')}</div>`
        + `<h5>Than</h5><div class="row"><input data-f="b" value="${esc(cell.b ?? '')}" spellcheck="false"><span class="hint">a number, or a time like 4s</span></div>`;
    }
    return `<div class="pop-h">${toolIcon(t)}<b>${NAMES[t]}</b><button class="x" data-close>✕</button></div>
      <p class="pop-d">${DESC[t]}</p>${body}
      <div class="pop-f"><button class="danger" data-del>Delete</button><button class="ok" data-close>Done</button></div>`;
  }
}

export { layout };
