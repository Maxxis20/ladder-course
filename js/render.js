// Draws one rung as SVG. Used by the editor, the live examples and the solution preview.
import { COLS, OUT, MAXROWS, CONTACTS, TIMERS, key, layout, fmtTime } from './engine.js';

export const CW = 92, CH = 80, WY = 46, RAIL = 12;

export const esc = s => String(s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const ln = (x1, y1, x2, y2, c) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${c}"/>`;

export function rungSVG(R, o = {}) {
  const { flow = null, inst = null, interactive = false, compact = false, sel = null } = o;
  const L = layout(R);
  const shown = interactive ? Math.min(MAXROWS, Math.max(1, L.rows + (L.rows ? 1 : 0))) : Math.max(1, L.rows);
  let used = 1;
  if (compact) {
    for (const k in R.cells) { const c = +k.split(',')[1]; if (c < OUT) used = Math.max(used, c + 1); }
    for (const k in R.links) used = Math.max(used, +k.split(',')[1] + 1);
  }
  // logic columns drawn; a compact editor keeps one free column to build into
  const nl = !compact ? OUT : interactive ? Math.min(OUT, Math.max(used + 1, 3)) : used;
  const X = c => RAIL + (c === OUT ? nl : c) * CW;
  // in the editor the spare row under the last used one is a slim strip, so it costs little height
  const slim = interactive && L.rows > 0 && shown > L.rows;
  const Y = r => (slim && r === L.rows ? r * CH + 17 : r * CH + WY);
  const W = RAIL * 2 + (nl + 1) * CW, H = slim ? L.rows * CH + 40 : shown * CH + 6;

  let s = '', hits = '';
  for (let r = 0; r < shown; r++) for (let c = 0; c < COLS; c++) {
    if (c >= nl && c < OUT) continue;
    const x = X(c), y = Y(r), cell = R.cells[key(r, c)], sp = L.span[r];
    const pin = !!flow?.pin[r]?.[c], pout = !!flow?.pout[r]?.[c], on = !!flow?.on[r]?.[c];
    if (cell) s += cellSVG(cell, x, y, pin, pout, on, flow ? inst : null);
    else if (sp && c >= sp.lo && c + 1 <= sp.hi) s += ln(x, y, x + CW, y, 'w' + (pin ? ' on' : ''));
    else if (!L.rows && r === 0) s += ln(x, y, x + CW, y, 'w idle');
    if (interactive) {
      const isSel = sel && sel.r === r && sel.c === c;
      hits += `<g class="cg"><rect class="hit${isSel ? ' sel' : ''}${cell ? ' full' : ''}" x="${x + 2}" y="${r * CH + 5}" width="${CW - 4}" height="${slim && r === L.rows ? 26 : CH - 6}" rx="7" data-r="${r}" data-c="${c}"/>`
        + (c < OUT && r < shown - 1 ? ln(x + CW, y, x + CW, Y(r + 1), 'ghost') : '') + '</g>';
    }
  }
  for (const k in R.links) {
    const [r, c] = k.split(',').map(Number), x = X(c) + CW, cls = flow?.link[k] ? ' on' : '';
    s += ln(x, Y(r), x, Y(r + 1), 'w' + cls)
      + `<circle cx="${x}" cy="${Y(r)}" r="3" class="dot${cls}"/><circle cx="${x}" cy="${Y(r + 1)}" r="3" class="dot${cls}"/>`;
  }
  L.dang.forEach((d, r) => { if (d) s += `<circle cx="${RAIL + L.span[r].hi * CW}" cy="${Y(r)}" r="4.5" class="dang"/>`; });

  const rails = ln(RAIL, 6, RAIL, H - 4, 'rail') + ln(W - RAIL, 6, W - RAIL, H - 4, 'rail');
  return `<svg class="lad" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${rails}${s}${hits}</svg>`;
}

function cellSVG(cell, x, y, pin, pout, on, inst) {
  const xm = x + CW / 2, wi = 'w' + (pin ? ' on' : ''), wo = 'w' + (pout ? ' on' : ''), e = 'e' + (on ? ' on' : '');
  const label = cell.v ? `<text x="${xm}" y="${y - 23}" class="lab">${esc(cell.v)}</text>` : `<text x="${xm}" y="${y - 23}" class="lab miss">pick…</text>`;
  const t = cell.t;

  if (CONTACTS.includes(t)) {
    return ln(x, y, xm - 9, y, wi) + ln(xm + 9, y, x + CW, y, wo)
      + (on ? `<rect x="${xm - 8}" y="${y - 13}" width="16" height="26" class="closed"/>` : '')
      + ln(xm - 9, y - 15, xm - 9, y + 15, e) + ln(xm + 9, y - 15, xm + 9, y + 15, e)
      + (t === 'NC' ? ln(xm - 7, y + 12, xm + 7, y - 12, e) : '')
      + (t === 'P' || t === 'N' ? `<text x="${xm}" y="${y + 4}" class="sym${on ? ' on' : ''}">${t}</text>` : '')
      + label;
  }
  if (t === 'COIL' || t === 'NCOIL' || t === 'SET' || t === 'RST') {
    const ch = { COIL: '', NCOIL: '/', SET: 'S', RST: 'R' }[t];
    return ln(x, y, xm - 12, y, wi) + ln(xm + 12, y, x + CW, y, wi)
      + (on ? `<ellipse cx="${xm}" cy="${y}" rx="11" ry="13" class="closed"/>` : '')
      + `<path d="M${xm - 6} ${y - 14}Q${xm - 18} ${y} ${xm - 6} ${y + 14}" class="${e}"/><path d="M${xm + 6} ${y - 14}Q${xm + 18} ${y} ${xm + 6} ${y + 14}" class="${e}"/>`
      + (ch ? `<text x="${xm}" y="${y + 4}" class="sym${on ? ' on' : ''}">${ch}</text>` : '')
      + label;
  }
  // blocks
  let title = t, param = '', top = label;
  const o = inst?.[cell.v];
  if (TIMERS.includes(t)) param = o ? `${(o.ET / 1000).toFixed(1)} / ${fmtTime(cell.pt)}` : `PT ${fmtTime(cell.pt)}`;
  else if (t === 'CTU') param = o ? `${o.CV} / ${cell.pv}` : `PV ${cell.pv}`;
  else if (t === 'CMP') { title = cell.a || '?'; param = `${cell.op === '<>' ? '≠' : cell.op} ${cell.b ?? '?'}`; top = `<text x="${xm}" y="${y - 23}" class="lab dimlab">compare</text>`; }
  return ln(x, y, x + 8, y, wi) + ln(x + CW - 8, y, x + CW, y, wo)
    + `<rect x="${x + 8}" y="${y - 17}" width="${CW - 16}" height="43" rx="6" class="blk${on ? ' on' : ''}"/>`
    + `<text x="${xm}" y="${y - 1}" class="bt">${esc(title)}</text><text x="${xm}" y="${y + 15}" class="bp">${esc(param)}</text>` + top;
}

// small toolbar icons
const P = d => `<path d="${d}"/>`;
const T = (s, x = 17, y = 15, z = 9) => `<text x="${x}" y="${y}" font-size="${z}">${s}</text>`;
const ICONS = {
  SEL: P('M9 3L9 18L13 14L16 20L18.5 19L15.5 13L21 13Z'),
  NO: P('M2 11H13M21 11H32M13 4V18M21 4V18'),
  NC: P('M2 11H13M21 11H32M13 4V18M21 4V18M12.5 17L21.5 5'),
  P: P('M2 11H11M23 11H32M11 4V18M23 4V18') + T('P'),
  N: P('M2 11H11M23 11H32M11 4V18M23 4V18') + T('N'),
  COIL: P('M2 11H10M24 11H32M14 4Q7 11 14 18M20 4Q27 11 20 18'),
  SET: P('M2 11H8M26 11H32M12 4Q5 11 12 18M22 4Q29 11 22 18') + T('S'),
  RST: P('M2 11H8M26 11H32M12 4Q5 11 12 18M22 4Q29 11 22 18') + T('R'),
  TON: `<rect x="3" y="3" width="28" height="16" rx="3"/>` + T('TON', 17, 14, 8),
  TOF: `<rect x="3" y="3" width="28" height="16" rx="3"/>` + T('TOF', 17, 14, 8),
  TP: `<rect x="3" y="3" width="28" height="16" rx="3"/>` + T('TP', 17, 14, 8),
  CTU: `<rect x="3" y="3" width="28" height="16" rx="3"/>` + T('CTU', 17, 14, 8),
  CMP: `<rect x="3" y="3" width="28" height="16" rx="3"/>` + T('≥', 17, 15, 11),
  LINK: P('M3 6H31M3 17H19M19 6V17'),
  ERASE: P('M12 5H28V17H12L5 11ZM17 8L23 14M23 8L17 14'),
};
export const toolIcon = id => `<svg class="ticon" viewBox="0 0 34 22" width="34" height="22">${ICONS[id] || ''}</svg>`;
