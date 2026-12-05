// Ladder model + scan-cycle simulator. No DOM in here, so it also runs under node (see test/check.mjs).
//
// A rung is a grid: COLS columns, the last one reserved for coils.
//   rung.cells["r,c"] = { t, v, ... }   an element
//   rung.links["r,c"] = true            a vertical wire on the right edge of cell (r,c), joining row r and row r+1
// Empty cells between two connected things are wire automatically (see layout()).

export const COLS = 7;
export const OUT = COLS - 1;
export const MAXROWS = 5;
export const SCAN_MS = 100;

export const CONTACTS = ['NO', 'NC', 'P', 'N'];
export const COILS = ['COIL', 'NCOIL', 'SET', 'RST'];
export const TIMERS = ['TON', 'TOF', 'TP'];

export const NAMES = {
  NO: 'Normally open contact', NC: 'Normally closed contact',
  P: 'Rising-edge contact', N: 'Falling-edge contact',
  COIL: 'Coil', NCOIL: 'Negated coil', SET: 'Set coil', RST: 'Reset coil',
  TON: 'On-delay timer', TOF: 'Off-delay timer', TP: 'Pulse timer',
  CTU: 'Up counter', CMP: 'Compare',
};

export const key = (r, c) => r + ',' + c;
export const emptyRung = () => ({ cells: {}, links: {} });
export const clone = x => JSON.parse(JSON.stringify(x));

// ---------- numbers and times ----------
export function parseNum(s) {
  const m = /^(-?\d+(?:\.\d+)?)(ms|s)?$/.exec(String(s).trim());
  if (!m) return null;
  return m[2] === 's' ? +m[1] * 1000 : +m[1];
}
// preset time typed by a person: "3s", "500ms", "1.5s", or a bare number meaning seconds
export function parsePT(s) {
  const m = /^(\d+(?:\.\d+)?)\s*(ms|s)?$/.exec(String(s).trim());
  if (!m) return null;
  const ms = m[2] === 'ms' ? +m[1] : +m[1] * 1000;
  return ms > 0 ? Math.round(ms) : null;
}
export const fmtTime = ms => (ms < 1000 ? ms + 'ms' : +(ms / 1000).toFixed(2) + 's');

// ---------- compact notation used by the lessons ----------
// rung('START| /STOP = MOTOR', 'MOTOR')
//   one string per row, one token per column, ' = ' before the coil
//   X  NO contact      /X  NC contact      P:X  N:X  edge contacts
//   TON:T1:3s  TOF:..  TP:..  CTU:C1:5  CMP:C1.CV>=3
//   .  empty cell      trailing |  vertical link down from the right edge of this cell
//   coils:  X   /X   S:X   R:X
export function rung(...rows) {
  const R = emptyRung();
  rows.forEach((row, r) => {
    const [logic, coil] = (' ' + row + ' ').split(' = ');
    logic.trim().split(/\s+/).filter(Boolean).forEach((tok, c) => {
      if (tok.endsWith('|')) { R.links[key(r, c)] = true; tok = tok.slice(0, -1); }
      if (tok && tok !== '.') R.cells[key(r, c)] = parseTok(tok);
    });
    if (coil && coil.trim()) R.cells[key(r, OUT)] = parseCoil(coil.trim());
  });
  return R;
}
function parseTok(t) {
  let m;
  if (t[0] === '/') return { t: 'NC', v: t.slice(1) };
  if ((m = /^([PN]):(.+)$/.exec(t))) return { t: m[1], v: m[2] };
  if ((m = /^(TON|TOF|TP):(\w+):(.+)$/.exec(t))) return { t: m[1], v: m[2], pt: parsePT(m[3]) };
  if ((m = /^CTU:(\w+):(\d+)$/.exec(t))) return { t: 'CTU', v: m[1], pv: +m[2] };
  if ((m = /^CMP:(.+?)(>=|<=|<>|=|>|<)(.+)$/.exec(t))) return { t: 'CMP', a: m[1], op: m[2], b: m[3] };
  return { t: 'NO', v: t };
}
function parseCoil(t) {
  if (t[0] === '/') return { t: 'NCOIL', v: t.slice(1) };
  if (t.startsWith('S:')) return { t: 'SET', v: t.slice(2) };
  if (t.startsWith('R:')) return { t: 'RST', v: t.slice(2) };
  return { t: 'COIL', v: t };
}

// ---------- geometry: which cells are wire ----------
// Boundaries are numbered 0 (left rail) .. COLS (right rail); cell c sits between boundary c and c+1.
// Row 0 is always a full wire from rail to rail. A lower row is wire between its outermost anchors
// (elements and link ends); it reaches the left rail only if nothing links into it before its first element.
const touches = (R, r, b) => b >= 1 && b <= OUT && !!(R.links[key(r, b - 1)] || (r > 0 && R.links[key(r - 1, b - 1)]));

export function layout(R) {
  let rows = 0;
  for (const k in R.cells) rows = Math.max(rows, +k.split(',')[0] + 1);
  for (const k in R.links) rows = Math.max(rows, +k.split(',')[0] + 2);
  const span = [], dang = [];
  for (let r = 0; r < rows; r++) {
    let lo = Infinity, hi = -Infinity, firstEl = Infinity, firstLink = Infinity;
    for (let c = 0; c < COLS; c++) {
      if (R.cells[key(r, c)]) { lo = Math.min(lo, c); hi = Math.max(hi, c + 1); firstEl = Math.min(firstEl, c); }
      if (touches(R, r, c + 1)) { lo = Math.min(lo, c + 1); hi = Math.max(hi, c + 1); firstLink = Math.min(firstLink, c + 1); }
    }
    if (r === 0) { span.push({ lo: 0, hi: COLS }); dang.push(false); continue; }
    if (lo === Infinity) { span.push(null); dang.push(false); continue; }
    if (firstEl !== Infinity && firstLink > firstEl) lo = 0;
    span.push({ lo, hi });
    dang.push(hi < COLS && !touches(R, r, hi));
  }
  return { rows, span, dang };
}

// ---------- the machine ----------
export class Machine {
  constructor(program, vars = []) {
    this.program = program;
    this.mem = {};
    this.inst = {};
    this.edge = {};
    this.time = 0;
    for (const v of vars) this.mem[v.name] = v.init ?? false;
    for (const R of program) for (const k in R.cells) {
      const c = R.cells[k];
      if (!c.v) continue;
      if (TIMERS.includes(c.t)) this.inst[c.v] ??= { type: c.t, Q: false, ET: 0, IN: false, run: false };
      if (c.t === 'CTU') this.inst[c.v] ??= { type: 'CTU', Q: false, CV: 0, IN: false };
    }
  }

  read(name) {
    if (name == null || name === '') return false;
    const n = parseNum(name);
    if (n !== null) return n;
    const i = name.indexOf('.');
    if (i > 0) { const o = this.inst[name.slice(0, i)]; return o ? (o[name.slice(i + 1)] ?? false) : false; }
    return this.mem[name] ?? false;
  }

  // One scan: every rung, top to bottom. Returns per-rung power flow for drawing.
  scan(dt = SCAN_MS) {
    const flows = this.program.map((R, i) => this.evalRung(R, i, dt));
    this.time += dt;
    return flows;
  }

  evalRung(R, ri, dt) {
    const { rows, span } = layout(R);
    const pin = [], pout = [], on = [], link = {};
    for (let r = 0; r < rows; r++) { pin.push([]); pout.push([]); on.push([]); }
    let P = span.map(s => !!s && s.lo === 0);
    for (let c = 0; c < COLS; c++) {
      const out = [];
      for (let r = 0; r < rows; r++) {
        const cell = R.cells[key(r, c)], p = P[r], s = span[r];
        pin[r][c] = p;
        if (cell) out[r] = c === OUT ? p : this.exec(cell, p, dt, ri + ':' + r + ',' + c, v => (on[r][c] = v));
        else out[r] = p && !!s && c >= s.lo && c + 1 <= s.hi;
      }
      if (c < OUT) {
        // rows joined by vertical links at this boundary share power
        for (let r = 0; r < rows;) {
          let e = r;
          while (e < rows - 1 && R.links[key(e, c)]) e++;
          if (e > r) {
            let any = false;
            for (let i = r; i <= e; i++) any ||= out[i];
            for (let i = r; i <= e; i++) out[i] = any;
            for (let i = r; i < e; i++) link[key(i, c)] = any;
          }
          r = e + 1;
        }
      }
      for (let r = 0; r < rows; r++) pout[r][c] = out[r];
      P = out;
    }
    for (let r = 0; r < rows; r++) {
      const coil = R.cells[key(r, OUT)];
      if (coil) on[r][OUT] = this.coil(coil, pin[r][OUT]);
    }
    return { rows, pin, pout, on, link };
  }

  exec(cell, p, dt, id, mark) {
    const v = cell.v;
    switch (cell.t) {
      case 'NO': { const s = !!v && !!this.read(v); mark(s); return p && s; }
      case 'NC': { const s = !!v && !this.read(v); mark(s); return p && s; }
      case 'P': case 'N': {
        const cur = !!this.read(v), prev = this.edge[id] ?? false;
        this.edge[id] = cur;
        const s = cell.t === 'P' ? cur && !prev : !cur && prev;
        mark(s); return p && s;
      }
      case 'CMP': {
        const a = +this.read(cell.a), b = +this.read(cell.b);
        const s = { '>=': a >= b, '<=': a <= b, '>': a > b, '<': a < b, '=': a === b, '<>': a !== b }[cell.op] ?? false;
        mark(s); return p && s;
      }
    }
    const o = this.inst[v];
    if (!o) return false;
    switch (cell.t) {
      case 'TON':
        if (p) { o.ET = o.IN ? Math.min(o.ET + dt, cell.pt) : 0; o.Q = o.ET >= cell.pt; }
        else { o.ET = 0; o.Q = false; }
        break;
      case 'TOF':
        if (p) { o.Q = true; o.ET = 0; }
        else if (o.Q) { o.ET = Math.min(o.ET + dt, cell.pt); if (o.ET >= cell.pt) o.Q = false; }
        break;
      case 'TP':
        if (!o.run && p && !o.IN) { o.run = true; o.ET = 0; o.Q = true; }
        else if (o.run) { o.ET += dt; if (o.ET >= cell.pt) { o.ET = cell.pt; o.Q = false; o.run = false; } }
        if (!o.run && !p) o.ET = 0;
        break;
      case 'CTU':
        if (p && !o.IN) o.CV++;
        o.Q = o.CV >= cell.pv;
        break;
    }
    o.IN = p;
    mark(o.Q);
    return o.Q;
  }

  coil(cell, p) {
    const v = cell.v;
    if (!v) return false;
    switch (cell.t) {
      case 'COIL': this.mem[v] = p; return p;
      case 'NCOIL': this.mem[v] = !p; return !p;
      case 'SET': if (p) this.mem[v] = true; return !!this.mem[v];
      case 'RST':
        if (p) {
          const o = this.inst[v];
          if (!o) this.mem[v] = false;
          else if ('CV' in o) { o.CV = 0; o.Q = false; }
          else { o.ET = 0; o.Q = false; o.run = false; }
        }
        return p;
    }
    return false;
  }
}

// ---------- checks before a program is graded ----------
export function lint(program, vars) {
  const msgs = [];
  const inputs = new Set(vars.filter(v => v.kind === 'in').map(v => v.name));
  let any = false;
  program.forEach((R, i) => {
    const n = i + 1, L = layout(R);
    if (!L.rows) return;
    any = true;
    let acts = false;
    for (const k in R.cells) {
      const c = R.cells[k];
      if (c.t === 'CMP') { if (!c.a || c.b === '' || c.b == null) msgs.push(`Rung ${n}: the compare block is missing a value.`); }
      else if (!c.v) msgs.push(`Rung ${n}: a ${NAMES[c.t].toLowerCase()} has no variable yet. Click it to pick one.`);
      if (COILS.includes(c.t) && inputs.has(c.v)) msgs.push(`Rung ${n}: ${c.v} is an input. The program can read it but not write it.`);
      if (COILS.includes(c.t) || TIMERS.includes(c.t) || c.t === 'CTU') acts = true;
    }
    if (!acts) msgs.push(`Rung ${n} has no coil, so it does nothing.`);
    L.dang.forEach((d, r) => { if (d) msgs.push(`Rung ${n}: the branch on row ${r + 1} has a loose end. Close it with the Branch tool.`); });
  });
  if (!any) msgs.push('The program is empty. Place a contact and a coil to get started.');
  return msgs;
}

export function checkRules(program, lesson) {
  const used = new Set();
  for (const R of program) for (const k in R.cells) used.add(R.cells[k].t);
  const msgs = [];
  for (const q of lesson.require || []) if (!q.t.some(t => used.has(t))) msgs.push(q.msg);
  for (const q of lesson.forbid || []) if (q.t.some(t => used.has(t))) msgs.push(q.msg);
  return msgs;
}

// ---------- grading ----------
// step: 'START=1 ~3s | MOTOR=1'   set inputs, optionally wait (~time) or run #n scans, then expectations
export function parseStep(s) {
  if (typeof s !== 'string') return s;
  const [l, r = ''] = s.split('|');
  const step = { set: {}, expect: {} };
  for (const t of l.trim().split(/\s+/).filter(Boolean)) {
    if (t[0] === '~') step.wait = parseNum(t.slice(1));
    else if (t[0] === '#') step.scans = +t.slice(1);
    else { const [k, v] = t.split('='); step.set[k] = v === '1'; }
  }
  for (const t of r.trim().split(/\s+/).filter(Boolean)) { const [k, v] = t.split('='); step.expect[k] = v === '1'; }
  return step;
}

export function lessonTests(lesson) {
  const tests = [...(lesson.tests || [])];
  const t = lesson.truth;
  if (t) {
    const n = t.ins.length;
    for (let m = 0; m < 1 << n; m++) {
      const set = {};
      t.ins.forEach((name, i) => (set[name] = !!((m >> (n - 1 - i)) & 1)));
      tests.push({ name: t.ins.map(k => `${k} ${set[k] ? 'ON' : 'OFF'}`).join(', '), steps: [{ set, expect: t.fn(set) }] });
    }
  }
  return tests;
}

const onoff = b => (b ? 'ON' : 'OFF');

export function runTests(program, lesson) {
  return lessonTests(lesson).map(t => {
    const m = new Machine(program, lesson.vars);
    const log = [];
    let ok = true;
    for (const raw of t.steps) {
      const s = parseStep(raw);
      Object.assign(m.mem, s.set);
      const n = s.scans ?? (s.wait != null ? Math.max(1, Math.round(s.wait / SCAN_MS)) : 2);
      for (let i = 0; i < n; i++) m.scan();
      const acts = Object.entries(s.set || {}).map(([k, v]) => `${k} → ${onoff(v)}`);
      if (s.wait != null) acts.push(`wait ${fmtTime(s.wait)}`);
      if (s.scans != null) acts.push(`${s.scans} scan${s.scans > 1 ? 's' : ''}`);
      const checks = Object.entries(s.expect || {}).map(([k, v]) => ({ name: k, want: !!v, got: !!m.read(k) }));
      const pass = checks.every(c => c.want === c.got);
      log.push({ action: acts.join(', ') || 'then', checks, ok: pass });
      if (!pass) { ok = false; break; }
    }
    return { name: t.name, ok, log };
  });
}
