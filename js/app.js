// App shell: routing, progress, the lesson page, simulator panel, grading UI.
import { COURSE, HERO_EXAMPLE } from './lessons.js';
import { Machine, SCAN_MS, COILS, TIMERS, emptyRung, clone, lint, checkRules, runTests, lessonTests } from './engine.js';
import { rungSVG, esc } from './render.js';
import { Editor } from './editor.js';

const $ = (s, r = document) => r.querySelector(s);
const view = $('#view'), topbar = $('#top');

const ALL = COURSE.flatMap((ch, ci) => ch.lessons.map((l, li) => Object.assign(l, { ch, ci, li })));
ALL.forEach((l, i) => (l.idx = i));
const byId = Object.fromEntries(ALL.map(l => [l.id, l]));
const TOTAL_XP = ALL.reduce((a, l) => a + l.xp, 0);

// ---------- saved progress ----------
const KEY = 'rungs.v1';
const fresh = () => ({ done: {}, peek: {}, miss: {}, prog: {}, xp: 0, streak: { last: '', n: 0 }, split: 42 });
let S = fresh();
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* start clean */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode */ } };

const LEVELS = ['Apprentice', 'Wire Puller', 'Panel Builder', 'Technician', 'Programmer', 'Controls Engineer', 'Automation Wizard'];
const PER = 120;
function levelOf(xp) {
  const i = Math.min(LEVELS.length - 1, Math.floor(xp / PER));
  return { i, name: LEVELS[i], pct: i === LEVELS.length - 1 ? 100 : ((xp - i * PER) / PER) * 100 };
}
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function streakNow() {
  const y = new Date(); y.setDate(y.getDate() - 1);
  return S.streak.last === day() || S.streak.last === day(y) ? S.streak.n : 0;
}

function complete(l) {
  if (S.done[l.id]) return 0;
  const xp = Math.round(l.xp * (S.peek[l.id] || S.miss[l.id] ? 0.5 : 1));
  const before = levelOf(S.xp).i;
  S.done[l.id] = { xp, at: Date.now() };
  S.xp += xp;
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (S.streak.last !== day()) S.streak = { last: day(), n: S.streak.last === day(y) ? S.streak.n + 1 : 1 };
  save();
  renderTop(l);
  confetti();
  const lv = levelOf(S.xp);
  toast(lv.i > before ? `Level up! You are now a ${lv.name}.  +${xp} XP` : `Lesson complete  +${xp} XP`, 'good');
  return xp;
}

// ---------- small UI helpers ----------
function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  $('#toasts').append(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3100);
}

function modal(html) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="sheet">${html}</div>`;
  const close = () => { m.remove(); document.removeEventListener('keydown', esc_); };
  const esc_ = e => { if (e.key === 'Escape') close(); };
  m.addEventListener('pointerdown', e => { if (e.target === m) close(); });
  document.addEventListener('keydown', esc_);
  document.body.append(m);
  return { el: m, close };
}

function confetti() {
  const c = document.createElement('canvas');
  c.className = 'confetti';
  c.width = innerWidth; c.height = innerHeight;
  document.body.append(c);
  const g = c.getContext('2d'), cols = ['#3ddc84', '#f5b83d', '#5aa9ff', '#ff5d6c', '#a78bfa', '#ffffff'];
  const ps = Array.from({ length: 130 }, () => ({
    x: innerWidth * (0.35 + Math.random() * 0.3), y: innerHeight * 0.42, vx: (Math.random() - 0.5) * 18, vy: -Math.random() * 15 - 4,
    s: Math.random() * 7 + 4, c: cols[(Math.random() * cols.length) | 0], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4,
  }));
  let n = 0;
  (function frame() {
    g.clearRect(0, 0, c.width, c.height);
    for (const p of ps) {
      p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.globalAlpha = Math.max(0, 1 - n / 150);
      g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
    }
    if (++n < 150) requestAnimationFrame(frame); else c.remove();
  })();
}

// ---------- top bar ----------
const LOGO = `<svg viewBox="0 0 28 28" width="28" height="28"><rect width="28" height="28" rx="7" fill="#3ddc84"/><path d="M8 5V23M20 5V23M8 10H20M8 18H20" stroke="#0b0f1a" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg>`;

function renderTop(l) {
  const lv = levelOf(S.xp), doneN = ALL.filter(x => S.done[x.id]).length;
  const prev = l && ALL[l.idx - 1], next = l && ALL[l.idx + 1];
  topbar.innerHTML = `
    <a class="logo" href="#/">${LOGO}<span>Rungs</span></a>
    ${l ? `<nav class="lnav">
      <a class="nb${prev ? '' : ' off'}" ${prev ? `href="#/l/${prev.id}"` : ''} title="Previous lesson">‹</a>
      <a class="where" href="#/" title="Back to the course map"><small>Chapter ${l.ci + 1} · ${esc(l.ch.title)}</small><b>${esc(l.title)}</b></a>
      <a class="nb${next ? '' : ' off'}" ${next ? `href="#/l/${next.id}"` : ''} title="Next lesson">›</a></nav>` : '<span class="grow"></span>'}
    <div class="hud">
      <span class="pill" title="Day streak"><i class="fl">🔥</i>${streakNow()}</span>
      <span class="pill" title="Experience points"><i class="fl">⚡</i>${S.xp} XP</span>
      <span class="lvl" title="${Math.round(lv.pct)}% to the next level"><b>Lv ${lv.i + 1}</b><span>${lv.name}</span><i style="width:${lv.pct}%"></i></span>
    </div>
    <div class="cbar" title="${doneN} of ${ALL.length} lessons done"><i style="width:${(doneN / ALL.length) * 100}%"></i></div>`;
}

// ---------- live examples ----------
let live = [];   // things ticked every scan
let cur = null;  // the current lesson's controller

function mountExample(el, ex) {
  if (!ex) return;
  const fig = document.createElement('figure');
  fig.className = 'ex' + (ex.static ? ' static' : '');
  const cap = ex.caption ? `<figcaption>${ex.caption}</figcaption>` : '';
  if (ex.static) {
    fig.innerHTML = `<div class="ex-r">${ex.rungs.map(R => rungSVG(R, { compact: true })).join('')}</div>${cap}`;
    el.replaceWith(fig);
    return;
  }
  const outs = [], seen = [];
  for (const R of ex.rungs) for (const k in R.cells) {
    const c = R.cells[k];
    if (COILS.includes(c.t)) { if (!outs.includes(c.v)) outs.push(c.v); }
    else if (!TIMERS.includes(c.t) && c.t !== 'CTU' && c.t !== 'CMP' && c.v && !c.v.includes('.') && !seen.includes(c.v)) seen.push(c.v);
  }
  const ins = seen.filter(v => !outs.includes(v));
  const m = new Machine(ex.rungs, ins.map(name => ({ name, init: !!ex.init?.[name] })));
  const lamps = outs.filter(v => !m.inst[v]);
  const mom = ex.momentary || [];
  fig.innerHTML = `<div class="ex-r">${ex.rungs.map(() => '<div></div>').join('')}</div>
    <div class="ex-io">${ins.map(v => `<button class="xin${mom.includes(v) ? ' mom' : ''}" data-v="${v}"><i></i>${v}</button>`).join('')}
      <span class="grow"></span>${lamps.map(v => `<span class="xout" data-v="${v}"><i></i>${v}</span>`).join('')}</div>${cap}`;
  el.replaceWith(fig);
  for (const b of fig.querySelectorAll('.xin')) {
    const v = b.dataset.v;
    if (mom.includes(v)) {
      b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); m.mem[v] = true; });
      for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => (m.mem[v] = false));
    } else b.addEventListener('click', () => (m.mem[v] = !m.mem[v]));
  }
  const slots = [...fig.querySelectorAll('.ex-r > div')], cache = [];
  const w = {
    tick() {
      if (!fig.isConnected) return;
      const flows = m.scan();
      ex.rungs.forEach((R, i) => {
        const h = rungSVG(R, { flow: flows[i], inst: m.inst, compact: true });
        if (h !== cache[i]) { slots[i].innerHTML = h; cache[i] = h; }
      });
      for (const b of fig.querySelectorAll('.xin')) b.classList.toggle('on', !!m.mem[b.dataset.v]);
      for (const b of fig.querySelectorAll('.xout')) b.classList.toggle('on', !!m.mem[b.dataset.v]);
    },
  };
  w.tick();
  live.push(w);
}
const mountExamples = (root, exs = {}) => { for (const el of root.querySelectorAll('[data-ex]')) mountExample(el, exs[el.dataset.ex]); };

// ---------- home ----------
function showHome() {
  const next = ALL.find(l => !S.done[l.id]);
  const doneN = ALL.filter(l => S.done[l.id]).length;
  const allDone = doneN === ALL.length;
  view.innerHTML = `<div class="home">
    <section class="hero">
      <div class="hero-t">
        <span class="tag">Beginner course · ${ALL.length} lessons · no sign-up</span>
        <h1>Learn <em>ladder logic</em> by building real rungs.</h1>
        <p>Ladder is the language that runs factories, pumps and conveyors. Here you learn it the hands-on way: a little theory, a live example, then you build it yourself in a simulated PLC that grades your work.</p>
        <div class="cta">
          <a class="btn primary big" href="#/l/${(next || ALL[0]).id}">${allDone ? 'Review the course' : doneN ? 'Continue' : 'Start learning'} →</a>
          <span class="sub">${allDone ? 'Every lesson done. Nicely wired.' : doneN ? `Next up: ${esc(next.title)}` : 'Progress is saved in this browser.'}</span>
        </div>
        <div class="stats">
          <div><b>${doneN}<small>/${ALL.length}</small></b><span>lessons</span></div>
          <div><b>${S.xp}<small>/${TOTAL_XP}</small></b><span>XP</span></div>
          <div><b>${streakNow()}</b><span>day streak</span></div>
          <div><b>${levelOf(S.xp).name}</b><span>rank</span></div>
        </div>
      </div>
      <div class="hero-a"><div data-ex="hero"></div></div>
    </section>
    ${allDone ? `<section class="cert"><b>Course complete.</b> You can read a rung, build memory, time things, count things and sequence a machine. That is the core of every ladder program you will ever meet.</section>` : ''}
    <section class="chapters">${COURSE.map((ch, ci) => {
      const d = ch.lessons.filter(l => S.done[l.id]).length;
      return `<article class="chap${d === ch.lessons.length ? ' full' : ''}">
        <header><span class="num">${ci + 1}</span><div><h2>${esc(ch.title)}</h2><p>${esc(ch.blurb)}</p></div><span class="cp">${d}/${ch.lessons.length}</span></header>
        <div class="cpb"><i style="width:${(d / ch.lessons.length) * 100}%"></i></div>
        <ol>${ch.lessons.map(l => `<li class="${S.done[l.id] ? 'done' : ''}${next === l ? ' next' : ''}"><a href="#/l/${l.id}">
          <span class="st">${S.done[l.id] ? '✓' : ''}</span><span class="lt">${esc(l.title)}</span>
          <span class="ty t-${l.type}">${l.type === 'quiz' ? 'Quiz' : 'Build'}</span><span class="lx">${S.done[l.id] ? '+' + S.done[l.id].xp : l.xp} XP</span></a></li>`).join('')}</ol>
      </article>`;
    }).join('')}</section>
    <footer>Rungs runs entirely on this computer. <button class="linkish" id="wipe">Reset my progress</button></footer>
  </div>`;
  mountExamples(view, { hero: HERO_EXAMPLE });
  $('#wipe').onclick = () => {
    const m = modal(`<h2>Reset all progress?</h2><p>This clears your XP, completed lessons and saved programs on this computer.</p>
      <div class="mrow"><button class="btn" data-x>Keep it</button><button class="btn danger" data-y>Reset everything</button></div>`);
    m.el.querySelector('[data-x]').onclick = m.close;
    m.el.querySelector('[data-y]').onclick = () => { S = fresh(); save(); m.close(); route(); };
  };
}

// ---------- lesson page ----------
const KIND = { in: 'Input', out: 'Output', mem: 'Memory' };

const stacked = matchMedia('(max-width: 979px)');
// phone: lesson text and workspace are two tabs, one visible at a time
const showPane = p => {
  const box = $('.lesson', view);
  if (!box) return;
  box.dataset.show = p;
  for (const b of box.querySelectorAll('.ptabs button')) b.classList.toggle('on', b.dataset.pane === p);
};

function showLesson(l) {
  const work = l.type === 'task' ? 'Build' : 'Quiz';
  view.innerHTML = `<div class="lesson" data-show="left" style="--split:${S.split}%${S.splitv ? `;--splitv:${S.splitv}%` : ''}">
    <nav class="ptabs"><button data-pane="left" class="on">Lesson</button><button data-pane="right">${work}</button></nav>
    <section class="pane left"><article class="doc"></article></section>
    <div class="splitter" title="Drag to resize"></div>
    <section class="pane right"></section></div>`;
  const doc = $('.doc', view), right = $('.right', view);
  const ioTable = l.vars ? `<table class="io-t">${l.vars.map(v => `<tr><td><code>${v.name}</code></td><td><span class="k ${v.kind}">${KIND[v.kind]}</span></td><td>${esc(v.desc)}</td></tr>`).join('')}</table>` : '';
  doc.innerHTML = `
    <div class="crumbs"><a href="#/">Course</a> / Chapter ${l.ci + 1}: ${esc(l.ch.title)}<span>Lesson ${l.li + 1} of ${l.ch.lessons.length}</span></div>
    <h1>${esc(l.title)}</h1>${l.body}
    ${l.type === 'task' ? `<section class="assign"><h3>Your task</h3>${l.task}${ioTable}</section><div class="hints"></div>` : ''}
    <button class="btn primary big gobuild">${l.type === 'task' ? 'Build it' : 'Answer the quiz'} →</button>`;
  $('.ptabs', view).onclick = e => { const b = e.target.closest('[data-pane]'); if (b) showPane(b.dataset.pane); };
  $('.gobuild', doc).onclick = () => showPane('right');
  mountExamples(doc, l.examples);
  cur = l.type === 'task' ? mountTask(l, right, doc) : mountQuiz(l, right);

  // resizable split
  const sp = $('.splitter', view), box = $('.lesson', view);
  sp.addEventListener('pointerdown', e => {
    sp.setPointerCapture(e.pointerId);
    const move = ev => {
      if (stacked.matches) {      // narrow screen: theory on top, workspace below
        const b = box.getBoundingClientRect();
        S.splitv = Math.max(15, Math.min(70, ((ev.clientY - b.top) / b.height) * 100));
        box.style.setProperty('--splitv', S.splitv + '%');
      } else {
        S.split = Math.max(26, Math.min(62, (ev.clientX / innerWidth) * 100));
        box.style.setProperty('--split', S.split + '%');
      }
    };
    sp.addEventListener('pointermove', move);
    const end = () => { sp.removeEventListener('pointermove', move); save(); };
    sp.addEventListener('pointerup', end, { once: true });
    sp.addEventListener('pointercancel', end, { once: true });
  });
}

const nextLink = l => {
  const n = ALL[l.idx + 1];
  return n ? `<a class="btn primary" href="#/l/${n.id}">Next lesson →</a>` : `<a class="btn primary" href="#/">Finish course →</a>`;
};

// ---------- quiz ----------
function mountQuiz(l, el) {
  let pick = null, solved = !!S.done[l.id];
  el.innerHTML = `<div class="quiz"><div class="q-card">
      <span class="tag">Check your understanding</span>
      <div class="q-text">${l.question}</div>
      <div class="opts">${l.options.map((o, i) => `<button class="opt" data-i="${i}"><kbd>${'ABCD'[i]}</kbd><span>${o}</span></button>`).join('')}</div>
      <div class="q-explain" hidden></div>
    </div></div><div class="actions"></div>`;
  mountExamples(el, l.examples);
  const acts = $('.actions', el), ex = $('.q-explain', el);
  const draw = () => {
    acts.innerHTML = `<span class="status">${solved ? `<b class="okc">✓ Complete</b>` : 'Pick an answer, then check it.'}</span><span class="grow"></span>`
      + (solved ? nextLink(l) : `<button class="btn primary" data-a="check"${pick == null ? ' disabled' : ''}>Check answer</button>`);
  };
  const reveal = () => {
    for (const b of el.querySelectorAll('.opt')) { b.classList.toggle('right', +b.dataset.i === l.answer); b.disabled = true; }
    ex.hidden = false; ex.innerHTML = `<b>Correct.</b> ${l.explain}`;
  };
  if (solved) reveal();
  draw();
  el.addEventListener('click', e => {
    const o = e.target.closest('.opt');
    if (o && !solved) {
      pick = +o.dataset.i;
      for (const b of el.querySelectorAll('.opt')) { b.classList.toggle('sel', b === o); b.classList.remove('wrong'); }
      draw();
    }
    if (e.target.closest('[data-a="check"]')) check();
  });
  function check() {
    if (pick == null || solved) return;
    if (pick === l.answer) { solved = true; reveal(); complete(l); draw(); }
    else {
      S.miss[l.id] = true; save();
      const b = el.querySelector(`.opt[data-i="${pick}"]`);
      b.classList.remove('sel'); b.classList.add('wrong');
      pick = null; draw();
      $('.status', acts).innerHTML = `<b class="badc">Not quite.</b> Read the lesson again and have another go.`;
    }
  }
  return { submit: check, key(e) { const i = 'abcd'.indexOf(e.key.toLowerCase()); if (i >= 0 && i < l.options.length) el.querySelector(`.opt[data-i="${i}"]`).click(); } };
}

// ---------- task ----------
const ICON = {
  motor: `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="ring"/><g class="rotor"><path d="M20 20L20 6A7 7 0 0 1 27 13Z M20 20L32.1 27A7 7 0 0 1 22.5 29.6Z M20 20L7.9 27A7 7 0 0 1 10.5 17.4Z"/></g><circle cx="20" cy="20" r="3" class="hub"/></svg>`,
  lamp: `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="ring"/><circle cx="20" cy="20" r="11" class="glow"/></svg>`,
  buzzer: `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="ring"/><path d="M11 16H16L22 11V29L16 24H11Z" class="spk"/><path d="M26 15Q30 20 26 25M29 12Q35 20 29 28" class="wave"/></svg>`,
};

function mountTask(l, el, doc) {
  const program = S.prog[l.id] ? clone(S.prog[l.id]) : [emptyRung()];
  const drives = l.scene?.drives || [];
  const ins = l.vars.filter(v => v.kind === 'in'), outs = l.vars.filter(v => v.kind === 'out'), mems = l.vars.filter(v => v.kind === 'mem');
  const tests = lessonTests(l);

  const inW = v => drives.includes(v.name)
    ? `<div class="inw sensor" data-v="${v.name}"><span class="cap"></span><span class="t"><b>${v.name}</b><small>${esc(v.desc)}</small></span></div>`
    : `<button class="inw ${v.ui}${v.inv ? ' inv' : ''}" data-v="${v.name}"><span class="cap"></span><span class="t"><b>${v.name}</b><small>${esc(v.desc)}</small></span></button>`;
  const outW = v => `<div class="outw c-${v.color} ${v.ui}" data-v="${v.name}"><span class="ic">${ICON[v.ui] || ICON.lamp}</span><span class="t"><b>${v.name}</b><small>${esc(v.desc)}</small></span></div>`;

  el.innerHTML = `
    <div class="toolbar"></div>
    <div class="ed-scroll"><div class="ed"></div></div>
    <div class="dock">
      <div class="tabs">
        <button data-tab="sim" class="on">Simulator</button><button data-tab="trace">Timing chart</button><button data-tab="tests">Tests<i class="tb"></i></button>
        <span class="grow"></span><span class="livedot"><i></i>PLC running · ${SCAN_MS} ms scan</span>
        <button class="restart" title="Power-cycle the simulated PLC: clears timers, counters and memory">↺ Restart</button>
      </div>
      <div class="tabp" data-p="sim"><div class="io">
        <div class="io-c"><h4>Inputs <small>hold buttons, click switches</small></h4><div class="io-w">${ins.map(inW).join('')}</div></div>
        <div class="io-c"><h4>Outputs</h4><div class="io-w">${outs.map(outW).join('')}${mems.map(v => `<div class="memw" data-v="${v.name}"><i></i><span class="t"><b>${v.name}</b><small>${esc(v.desc)}</small></span></div>`).join('')}</div></div>
        ${l.scene ? '<div class="io-c scene"></div>' : ''}
      </div></div>
      <div class="tabp" data-p="trace" hidden><canvas class="trace"></canvas><p class="tnote">The last 15 seconds. Inputs in blue, outputs in green.</p></div>
      <div class="tabp" data-p="tests" hidden></div>
    </div>
    <div class="actions"></div>`;

  const acts = $('.actions', el), testsP = $('[data-p="tests"]', el), cv = $('.trace', el);
  let m, tab = 'sim', hintN = 0;
  const sigs = l.vars.slice(0, 9), buf = [];
  const sceneState = l.scene ? l.scene.mount($('.scene', el)) : null;

  const ed = new Editor($('.ed', el), $('.toolbar', el), {
    program, vars: l.vars, tools: l.tools, fresh: l.fresh, toast,
    onChange(p) { S.prog[l.id] = clone(p); save(); boot(true); pending(); },
  });

  function boot(keepInputs) {
    const old = m;
    m = new Machine(ed.program, l.vars);
    if (keepInputs && old) for (const v of ins) m.mem[v.name] = old.mem[v.name];
  }
  boot(false);

  // inputs
  for (const b of el.querySelectorAll('button.inw')) {
    const v = l.vars.find(x => x.name === b.dataset.v);
    if (v.ui === 'switch') b.addEventListener('click', () => (m.mem[v.name] = !m.mem[v.name]));
    else {
      b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); m.mem[v.name] = !v.inv; b.classList.add('held'); });
      for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => { m.mem[v.name] = !!v.inv; b.classList.remove('held'); });
    }
  }
  const lit = [...el.querySelectorAll('.io [data-v]')];

  // tabs
  const setTab = t => {
    tab = t;
    for (const b of el.querySelectorAll('.tabs [data-tab]')) b.classList.toggle('on', b.dataset.tab === t);
    for (const p of el.querySelectorAll('.tabp')) p.hidden = p.dataset.p !== t;
  };
  $('.tabs', el).addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (b) setTab(b.dataset.tab);
    if (e.target.closest('.restart')) { boot(false); buf.length = 0; toast('PLC restarted'); }
  });

  // tests panel
  const onoff = b => (b ? 'ON' : 'OFF');
  const badge = (txt, cls) => { const b = $('.tb', el); b.textContent = txt; b.className = 'tb ' + cls; };
  function pending() {
    testsP.innerHTML = `<div class="tsum">Submit to run ${tests.length} test${tests.length > 1 ? 's' : ''}.</div>`
      + tests.map(t => `<div class="t"><span class="ti">○</span><div><b>${esc(t.name)}</b></div></div>`).join('');
    badge('', '');
  }
  pending();

  function submit() {
    const problems = lint(ed.program, l.vars);
    if (!problems.length) problems.push(...checkRules(ed.program, l));
    setTab('tests');
    if (problems.length) {
      testsP.innerHTML = `<div class="tsum bad">Not ready to test yet</div>` + problems.map(p => `<div class="t bad"><span class="ti">!</span><div>${esc(p)}</div></div>`).join('');
      badge('!', 'bad');
      return;
    }
    const res = runTests(ed.program, l), pass = res.filter(r => r.ok).length, ok = pass === res.length;
    testsP.innerHTML = `<div class="tsum ${ok ? 'ok' : 'bad'}">${ok ? 'All' : pass + ' of'} ${res.length} tests passed${ok ? '' : '. The first failing step is shown below.'}</div>`
      + res.map(t => `<div class="t ${t.ok ? 'ok' : 'bad'}"><span class="ti">${t.ok ? '✓' : '✗'}</span><div><b>${esc(t.name)}</b>${t.ok ? '' : `<ol class="steps">${t.log.map(s =>
        `<li class="${s.ok ? 'ok' : 'bad'}"><span>${esc(s.action)}</span>${s.checks.map(c => `<em class="${c.want === c.got ? 'ok' : 'bad'}">${c.name} should be ${onoff(c.want)}${c.want === c.got ? '' : `, but it is ${onoff(c.got)}`}</em>`).join('')}</li>`).join('')}</ol>`}</div></div>`).join('');
    badge(`${pass}/${res.length}`, ok ? 'ok' : 'bad');
    if (ok) { complete(l); drawActs(); }
  }

  function drawActs() {
    const done = S.done[l.id];
    acts.innerHTML = `
      <button class="btn" data-a="hint"${l.hints?.length ? '' : ' hidden'}>Hint${hintN ? ` ${hintN}/${l.hints.length}` : ''}</button>
      <button class="btn" data-a="solution">Solution</button>
      <button class="btn" data-a="clear">Clear</button>
      <span class="grow"></span>
      <span class="status">${done ? `<b class="okc">✓ Complete · +${done.xp} XP</b>` : `<b class="xpc">${S.peek[l.id] ? Math.round(l.xp / 2) : l.xp} XP</b>`}</span>
      <button class="btn ${done ? '' : 'primary'}" data-a="submit">Submit <kbd>⌘↵</kbd></button>${done ? nextLink(l) : ''}`;
  }
  drawActs();

  acts.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'submit') submit();
    else if (a === 'clear') { ed.load([emptyRung()]); toast('Cleared. Undo brings it back.'); }
    else if (a === 'hint') {
      if (hintN < l.hints.length) hintN++;
      const box = $('.hints', doc);
      box.innerHTML = l.hints.slice(0, hintN).map((h, i) => `<div class="hint"><b>Hint ${i + 1}</b>${h}</div>`).join('');
      showPane('left');     // hints live under the task text
      box.lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      drawActs();
    } else if (a === 'solution') solution();
  });

  function solution() {
    const show = () => {
      const m2 = modal(`<h2>One way to solve it</h2><div class="sol">${l.solution.map((R, i) => `<div class="solr"><b>${i + 1}</b>${rungSVG(R, { compact: true })}</div>`).join('')}</div>
        <p class="dim">There is usually more than one correct program. Building it yourself is what makes it stick.</p>
        <div class="mrow"><button class="btn" data-y>Load into the editor</button><button class="btn primary" data-x>Close</button></div>`);
      m2.el.querySelector('[data-x]').onclick = m2.close;
      m2.el.querySelector('[data-y]').onclick = () => { ed.load(l.solution); m2.close(); };
    };
    if (S.done[l.id] || S.peek[l.id]) return show();
    const m1 = modal(`<h2>Peek at the solution?</h2><p>Looking now halves the XP for this lesson (${l.xp} → ${Math.round(l.xp / 2)}). Hints are free.</p>
      <div class="mrow"><button class="btn primary" data-x>Keep trying</button><button class="btn" data-y>Show me</button></div>`);
    m1.el.querySelector('[data-x]').onclick = m1.close;
    m1.el.querySelector('[data-y]').onclick = () => { S.peek[l.id] = true; save(); m1.close(); drawActs(); show(); };
  }

  function drawTrace() {
    const w = cv.clientWidth;
    if (!w) return;
    const dpr = devicePixelRatio || 1, rh = 21, h = sigs.length * rh + 8, N = 150, LX = 104, dx = (w - LX - 8) / N;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = h + 'px'; }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    g.textBaseline = 'middle';
    g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1;
    for (let i = 0; i <= N; i += 10) { const x = LX + i * dx; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    const off = N - buf.length;
    sigs.forEach((s, i) => {
      const y0 = i * rh + rh - 2, y1 = y0 - 13;
      g.fillStyle = '#8b93ad'; g.fillText(s.name, 6, y0 - 6);
      g.strokeStyle = s.kind === 'in' ? '#5aa9ff' : s.kind === 'out' ? '#3ddc84' : '#a78bfa'; g.lineWidth = 1.7;
      g.beginPath();
      buf.forEach((row, j) => { const x = LX + (off + j) * dx, y = row[i] ? y1 : y0; if (j) g.lineTo(x, y); else g.moveTo(x, y); g.lineTo(x + dx, y); });
      g.stroke();
    });
  }

  return {
    submit,
    tick() {
      if (sceneState) l.scene.tick(sceneState, m.mem, SCAN_MS);
      const flows = m.scan();
      ed.paint(flows, m.inst);
      for (const w of lit) w.classList.toggle('on', !!m.mem[w.dataset.v]);
      buf.push(sigs.map(s => !!m.mem[s.name]));
      if (buf.length > 150) buf.shift();
      if (tab === 'trace') drawTrace();
    },
    destroy() { ed.destroy(); },
  };
}

// ---------- routing ----------
function route() {
  cur?.destroy?.();
  cur = null; live = [];
  for (const x of document.querySelectorAll('.modal, .pop')) x.remove();
  const m = /^#\/l\/([\w-]+)/.exec(location.hash);
  const l = m && byId[m[1]];
  renderTop(l);
  document.title = l ? `${l.title} · Rungs` : 'Rungs · learn ladder logic';
  if (l) showLesson(l); else showHome();
  scrollTo(0, 0);
}
addEventListener('hashchange', route);
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); cur?.submit?.(); }
  else if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest('input')) cur?.key?.(e);
});
setInterval(() => { for (const w of live) w.tick(); cur?.tick?.(); }, SCAN_MS);
route();

// offline: keep a copy of the course on the device (needs https or localhost)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
