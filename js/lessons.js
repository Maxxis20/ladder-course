// Course content. Pure data (plus two small helpers), so node can load it for test/check.mjs.
import { rung } from './engine.js';

const I = (name, desc, ui = 'button', x = {}) => ({ name, kind: 'in', desc, ui, ...x });
const Q = (name, desc, ui = 'lamp', color = 'green') => ({ name, kind: 'out', desc, ui, color });
const M = (name, desc) => ({ name, kind: 'mem', desc });

// tool sets, unlocked as the course goes on
const T_BASIC = ['NO', 'COIL'];
const T_NC = ['NO', 'NC', 'COIL'];
const T_LOGIC = ['NO', 'NC', 'COIL', 'LINK'];
const T_LATCH = ['NO', 'NC', 'COIL', 'SET', 'RST', 'LINK'];
const T_EDGE = ['NO', 'NC', 'P', 'N', 'COIL', 'SET', 'RST', 'LINK'];
const T_TON = [...T_EDGE, 'TON'];
const T_TOF = [...T_TON, 'TOF'];
const T_TIME = [...T_TOF, 'TP'];
const T_CNT = [...T_TIME, 'CTU'];
const T_ALL = [...T_CNT, 'CMP'];

// timing diagram: rows of [name, [[from, to], ...], cssClass]
function timing(rows, T = 10) {
  const W = 470, LX = 62, rh = 34, sx = t => +(LX + (t / T) * (W - LX - 10)).toFixed(1);
  let s = `<svg class="timing" viewBox="0 0 ${W} ${rows.length * rh + 24}">`;
  for (let t = 0; t <= T; t++) s += `<line x1="${sx(t)}" y1="6" x2="${sx(t)}" y2="${rows.length * rh + 6}" class="tg"/><text x="${sx(t)}" y="${rows.length * rh + 20}" class="tt">${t}s</text>`;
  rows.forEach(([name, segs, cls = ''], i) => {
    const y0 = i * rh + 32, y1 = y0 - 18;
    let d = `M${sx(0)} ${y0}`;
    for (const [a, b] of segs) d += `L${sx(a)} ${y0}L${sx(a)} ${y1}L${sx(b)} ${y1}L${sx(b)} ${y0}`;
    s += `<text x="4" y="${y0 - 4}" class="tn">${name}</text><path d="${d}L${sx(T)} ${y0}" class="tw ${cls}"/>`;
  });
  return s + '</svg>';
}

// A little water tank that reacts to the PUMP output and drives the two level switches.
const tankScene = {
  drives: ['LOW_LVL', 'HIGH_LVL'],
  mount(el) {
    el.innerHTML = `<div class="tank">
      <svg viewBox="0 0 230 150" width="230" height="150">
        <rect x="80" y="18" width="100" height="114" rx="6" class="tk-body"/>
        <rect x="82" y="75" width="96" height="55" class="tk-water"/>
        <line x1="180" y1="43.6" x2="196" y2="43.6" class="tk-mark"/><text x="200" y="47" class="tk-t">HIGH</text>
        <line x1="180" y1="104" x2="196" y2="104" class="tk-mark"/><text x="200" y="108" class="tk-t">LOW</text>
        <path d="M30 118H80" class="tk-pipe"/><circle cx="30" cy="118" r="15" class="tk-pump"/>
        <path d="M30 106L38 122H22Z" class="tk-rotor"/><text x="30" y="146" class="tk-t mid">PUMP</text>
        <text x="130" y="12" class="tk-t mid tk-lvl">50%</text>
      </svg>
      <div class="tank-btns"><button data-k="tap" class="on">Tap open</button><button data-k="leak">Leak</button><small>The tank drives LOW_LVL and HIGH_LVL for you.</small></div></div>`;
    const st = { level: 50, tap: true, leak: false, el };
    el.onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; st[b.dataset.k] = !st[b.dataset.k]; b.classList.toggle('on', st[b.dataset.k]); };
    return st;
  },
  tick(st, mem, dt) {
    const flow = (mem.PUMP ? 14 : 0) - (st.tap ? 5 : 0) - (st.leak ? 12 : 0);
    st.level = Math.max(0, Math.min(100, st.level + flow * dt / 1000));
    mem.LOW_LVL = st.level > 25;
    mem.HIGH_LVL = st.level >= 80;
    const w = st.el.querySelector('.tk-water'), h = st.level * 1.1;
    w.setAttribute('y', 130 - h); w.setAttribute('height', h);
    st.el.querySelector('.tk-lvl').textContent = Math.round(st.level) + '%';
    st.el.querySelector('.tank').classList.toggle('pumping', !!mem.PUMP);
  },
};

export const COURSE = [
  // ------------------------------------------------------------------ 1
  {
    id: 'ch1', title: 'First rungs', blurb: 'What a PLC is, how a rung carries power, and your first two programs.',
    lessons: [
      {
        id: 'what-is-a-plc', title: 'What is a PLC?', type: 'quiz', xp: 10,
        body: `
<p>A <b>PLC</b> (programmable logic controller) is a tough little computer that runs machines: conveyors, pumps, elevators, car washes, ventilation, whole factories.</p>
<p>It does one job, over and over, many times a second:</p>
<div class="flowbox"><div><b>Inputs</b><small>buttons, switches, sensors</small></div><i>→</i><div class="hot"><b>Program</b><small>your logic</small></div><i>→</i><div><b>Outputs</b><small>motors, lamps, valves</small></div></div>
<h3>Why does the program look like a ladder?</h3>
<p>Before PLCs, machines were controlled by cabinets full of <b>relays</b>, wired together by electricians. Changing the logic meant rewiring the cabinet. In 1968 the first PLC replaced that wiring with software, and to make the switch painless the software was drawn exactly like the wiring diagrams electricians already knew.</p>
<p>That drawing style is <b>ladder logic</b> (ladder diagram, LD): two vertical power rails with horizontal <b>rungs</b> between them. It is still one of the five standard PLC languages (IEC 61131-3), and still the most common one on the factory floor.</p>
<div data-ex="hello"></div>
<p>This one is live. Click <code>BUTTON</code> and watch power (green) run from the left rail, through the contact, into the coil.</p>
<div class="note"><b>How this course works.</b> Short theory on the left, an example you can poke, then a task on the right. Your program runs all the time in a simulated PLC, and <b>Submit</b> grades it with automatic tests. Progress is saved in your browser.</div>`,
        examples: { hello: { rungs: [rung('BUTTON = LAMP')], caption: 'A complete ladder program: one rung.' } },
        question: 'Why was ladder logic designed to look like an electrical drawing?',
        options: [
          'Because early screens could only draw straight lines',
          'So electricians could read and change it without learning a programming language',
          'Because it runs faster than text-based code',
          'Because relays are still doing the work inside every PLC',
        ],
        answer: 1,
        explain: 'Exactly. PLCs replaced relay cabinets, and ladder logic let the people who maintained those cabinets keep reading the same kind of diagram.',
      },
      {
        id: 'first-rung', title: 'Your first rung', type: 'task', xp: 20, tools: T_BASIC, fresh: ['NO', 'COIL'],
        body: `
<p>Read a rung like a sentence, <b>left to right</b>: <i>if</i> the conditions on the left are true, <i>then</i> switch on the thing on the right.</p>
<table class="sym">
<tr><td><code>─┤ ├─</code></td><td><b>Contact</b> (normally open, NO)</td><td>A condition. Lets power through while its variable is <b>ON</b>.</td></tr>
<tr><td><code>─( )─</code></td><td><b>Coil</b></td><td>An action. Its variable is ON while power reaches it, OFF otherwise.</td></tr>
</table>
<p>The left rail is always live. Think of power trying to get from the left rail to the right rail; every contact is a gate in its way.</p>
<div data-ex="a"></div>
<h3>Using the editor</h3>
<ol>
<li>Pick the <b>Contact</b> tool in the toolbar (or press <kbd>1</kbd>).</li>
<li>Click the first cell of rung 1, then choose a variable.</li>
<li>Pick the <b>Coil</b> tool (<kbd>2</kbd>) and click anywhere on the rung. Coils always snap to the right-hand end.</li>
<li>In the <b>Simulator</b> below the editor, hold the button and watch the power flow.</li>
</ol>
<p>Empty cells along the rung are wire, so you never have to draw the line yourself. You can also drag a tool straight onto the rung, and drag an element to move it.</p>`,
        examples: { a: { rungs: [rung('SWITCH = LAMP')], caption: 'Click SWITCH to toggle it.' } },
        task: `<p>Wire up a doorbell: while the button is pressed, the chime sounds.</p>`,
        vars: [I('DOORBELL', 'Button at the front door'), Q('CHIME', 'The bell inside', 'buzzer', 'yellow')],
        truth: { ins: ['DOORBELL'], fn: v => ({ CHIME: v.DOORBELL }) },
        hints: ['One contact reading <code>DOORBELL</code>, one coil writing <code>CHIME</code>, on the same rung.'],
        solution: [rung('DOORBELL = CHIME')],
      },
      {
        id: 'normally-closed', title: 'The normally closed contact', type: 'task', xp: 20, tools: T_NC, fresh: ['NC'],
        body: `
<p>Sometimes you want something to happen when a signal is <b>off</b>. That is the job of the <b>normally closed</b> (NC) contact:</p>
<table class="sym">
<tr><td><code>─┤ ├─</code></td><td>NO contact</td><td>passes power while the variable is <b>ON</b></td></tr>
<tr><td><code>─┤/├─</code></td><td>NC contact</td><td>passes power while the variable is <b>OFF</b></td></tr>
</table>
<p>An NC contact is the ladder way of saying <b>NOT</b>.</p>
<div data-ex="a"></div>
<p>With <code>MUTE</code> off the horn sounds; switch <code>MUTE</code> on and the NC contact opens.</p>
<div class="note">"Normally" means <i>at rest</i>: the state of the contact when its variable is OFF. Normally open = no power at rest. Normally closed = power at rest.</div>`,
        examples: { a: { rungs: [rung('/MUTE = HORN')], caption: 'An NC contact: power flows until MUTE turns on.' } },
        task: `<p>A fridge has a switch that the closed door presses down. Turn the light on whenever the door is <b>open</b>.</p>`,
        vars: [I('DOOR_CLOSED', 'ON while the door is shut', 'switch'), Q('LIGHT', 'Fridge light', 'lamp', 'yellow')],
        truth: { ins: ['DOOR_CLOSED'], fn: v => ({ LIGHT: !v.DOOR_CLOSED }) },
        hints: ['The light must be on when <code>DOOR_CLOSED</code> is OFF. Which contact passes power while its variable is OFF?'],
        solution: [rung('/DOOR_CLOSED = LIGHT')],
      },
      {
        id: 'scan-cycle', title: 'The scan cycle', type: 'quiz', xp: 10,
        body: `
<p>A PLC does not react to things the moment they happen. It runs in a loop called the <b>scan cycle</b>:</p>
<div class="scan"><div><b>1</b> Read all inputs<small>take a snapshot</small></div><div><b>2</b> Run the program<small>rung 1, rung 2, … top to bottom</small></div><div><b>3</b> Write all outputs<small>update the real world</small></div><div class="back">↻ repeat</div></div>
<p>One trip around the loop is a <b>scan</b>. Real PLCs take somewhere between 1 and 50 ms per scan. The simulator here scans every <b>100 ms</b>, slow enough to watch.</p>
<h3>Three things follow from this</h3>
<ul>
<li><b>Inputs are a snapshot.</b> During a scan, an input has the value it had at step 1, even if the real button changed since.</li>
<li><b>Order matters.</b> Rungs run top to bottom. A rung sees what the rungs above it did in this scan, and what the rungs below it did in the <i>previous</i> scan.</li>
<li><b>Nothing waits.</b> No rung ever pauses. Things that take time (delays, sequences) are built from logic that is checked again every scan.</li>
</ul>`,
        question: 'A PLC scans every 20 ms. A sensor turns on for 2 ms while the PLC is busy running the program (step 2), then turns off again. What happens?',
        options: [
          'The PLC interrupts the scan and handles the sensor at once',
          'The pulse is stored and handled in the next scan',
          'The program may never see it: inputs are only sampled at the start of a scan',
          'The PLC stops with a fault',
        ],
        answer: 2,
        explain: 'Right. Anything shorter than a scan can be missed. For very short signals real PLCs have special fast inputs; ordinary logic only sees the snapshot.',
      },
    ],
  },
  // ------------------------------------------------------------------ 2
  {
    id: 'ch2', title: 'Logic', blurb: 'AND, OR and NOT, built from contacts in series and in parallel.',
    lessons: [
      {
        id: 'and', title: 'AND: contacts in series', type: 'task', xp: 25, tools: T_NC,
        body: `
<p>Put two contacts one after the other and power has to get through <b>both</b>. That is <b>AND</b>.</p>
<div data-ex="a"></div>
<table class="truth"><tr><th>A</th><th>B</th><th>Y</th></tr><tr><td>off</td><td>off</td><td>off</td></tr><tr><td>off</td><td>on</td><td>off</td></tr><tr><td>on</td><td>off</td><td>off</td></tr><tr><td>on</td><td>on</td><td class="on">on</td></tr></table>
<p>You can chain as many as you like, and mix NO and NC contacts: <code>A</code> and not <code>B</code> and <code>C</code> …</p>`,
        examples: { a: { rungs: [rung('A B = Y')], caption: 'Series = AND. Y needs both.' } },
        task: `<p>A stamping press must only run while the operator has <b>both hands</b> on the buttons, safely away from the tool.</p>`,
        vars: [I('LEFT_BTN', 'Left hand button'), I('RIGHT_BTN', 'Right hand button'), Q('PRESS', 'Press motor', 'motor')],
        truth: { ins: ['LEFT_BTN', 'RIGHT_BTN'], fn: v => ({ PRESS: v.LEFT_BTN && v.RIGHT_BTN }) },
        hints: ['Two contacts next to each other on one rung, then the coil.'],
        solution: [rung('LEFT_BTN RIGHT_BTN = PRESS')],
      },
      {
        id: 'or', title: 'OR: contacts in parallel', type: 'task', xp: 25, tools: T_LOGIC, fresh: ['LINK'],
        body: `
<p>Give power <b>two paths</b> and either one will do. That is <b>OR</b>, and in ladder it is drawn as a branch:</p>
<div data-ex="a"></div>
<table class="truth"><tr><th>A</th><th>B</th><th>Y</th></tr><tr><td>off</td><td>off</td><td>off</td></tr><tr><td>off</td><td>on</td><td class="on">on</td></tr><tr><td>on</td><td>off</td><td class="on">on</td></tr><tr><td>on</td><td>on</td><td class="on">on</td></tr></table>
<h3>Drawing a branch</h3>
<ol>
<li>Place the first contact on the top row as usual.</li>
<li>Place the second contact in the row <b>below</b> it. It hangs off the left rail with a loose end (red dot).</li>
<li>Pick the <b>Branch</b> tool (<kbd>B</kbd>) and click the <b>top</b> contact. A vertical wire appears on its right edge and joins the two rows.</li>
</ol>
<p>The Branch tool always draws from the right edge of the cell you click, down to the row below. Click again to remove it.</p>`,
        examples: { a: { rungs: [rung('A| = Y', 'B')], caption: 'Parallel = OR. Either path lights Y.' } },
        task: `<p>A house has a bell button at the front door and another at the back door. Either one rings the same bell.</p>`,
        vars: [I('FRONT_BTN', 'Front door button'), I('BACK_BTN', 'Back door button'), Q('BELL', 'The bell', 'buzzer', 'yellow')],
        truth: { ins: ['FRONT_BTN', 'BACK_BTN'], fn: v => ({ BELL: v.FRONT_BTN || v.BACK_BTN }) },
        hints: ['Put <code>FRONT_BTN</code> on row 1 and <code>BACK_BTN</code> directly under it on row 2.', 'Now choose Branch and click the <code>FRONT_BTN</code> cell to close the loop.'],
        solution: [rung('FRONT_BTN| = BELL', 'BACK_BTN')],
      },
      {
        id: 'combine', title: 'Combining AND, OR and NOT', type: 'task', xp: 25, tools: T_LOGIC,
        body: `
<p>Real conditions mix all three. The trick is to say the rule out loud first, then draw it piece by piece:</p>
<p class="say">"The heater runs if the room is <b>cold OR</b> someone pressed <b>boost</b>, <b>AND</b> the window is <b>NOT</b> open."</p>
<div data-ex="a"></div>
<p>The branch is the OR part. Everything after the point where the branch rejoins is in series with <i>both</i> paths, so the NC contact guards the whole thing.</p>
<div class="note">Where the branch closes matters. Close it <b>before</b> the NC contact and the rule is (cold OR boost) AND NOT window. Close it <b>after</b> and the rule becomes (cold AND NOT window) OR boost. Try both in your head.</div>`,
        examples: { a: { rungs: [rung('COLD| /WINDOW = HEATER', 'BOOST')], caption: '(COLD or BOOST) and not WINDOW.' } },
        task: `<p>A workshop extraction fan runs if it is switched to <b>manual</b> OR the <b>dust sensor</b> trips, but never while the motor's <b>overload</b> relay has tripped.</p>`,
        vars: [I('MANUAL', 'Manual run switch', 'switch'), I('DUST', 'Dust sensor', 'switch'), I('OVERLOAD', 'Overload tripped', 'switch'), Q('FAN', 'Extraction fan', 'motor')],
        truth: { ins: ['MANUAL', 'DUST', 'OVERLOAD'], fn: v => ({ FAN: (v.MANUAL || v.DUST) && !v.OVERLOAD }) },
        hints: ['Start with the OR: <code>MANUAL</code> on top, <code>DUST</code> below, joined with a branch.', 'Then one NC contact for <code>OVERLOAD</code>, to the right of where the branch closes.'],
        solution: [rung('MANUAL| /OVERLOAD = FAN', 'DUST')],
      },
      {
        id: 'xor', title: 'Two switches, one light', type: 'task', xp: 25, tools: T_LOGIC,
        body: `
<p>A staircase light has a switch at the bottom and another at the top. Flipping <b>either</b> switch changes the light. So the light is on when the two switches <b>disagree</b>.</p>
<p>That is called <b>exclusive OR</b> (XOR): one or the other, but not both.</p>
<table class="truth"><tr><th>A</th><th>B</th><th>Y</th></tr><tr><td>off</td><td>off</td><td>off</td></tr><tr><td>off</td><td>on</td><td class="on">on</td></tr><tr><td>on</td><td>off</td><td class="on">on</td></tr><tr><td>on</td><td>on</td><td>off</td></tr></table>
<p>Ladder has no XOR contact. You build it from what you know: look at the two rows of the table where Y is on, write each as an AND, and OR them together.</p>
<p class="say">(A <b>and not</b> B) <b>or</b> (<b>not</b> A <b>and</b> B)</p>
<p>Each AND is a row with two contacts. The OR is a branch that closes after the second contact.</p>`,
        task: `<p>Build the staircase light. Each row of your rung should hold two contacts.</p>`,
        vars: [I('SW_DOWN', 'Switch downstairs', 'switch'), I('SW_UP', 'Switch upstairs', 'switch'), Q('LIGHT', 'Stair light', 'lamp', 'yellow')],
        truth: { ins: ['SW_DOWN', 'SW_UP'], fn: v => ({ LIGHT: v.SW_DOWN !== v.SW_UP }) },
        hints: ['Top row: NO <code>SW_DOWN</code>, then NC <code>SW_UP</code>. Bottom row: NC <code>SW_DOWN</code>, then NO <code>SW_UP</code>.', 'Close the branch by clicking the <b>second</b> cell of the top row with the Branch tool.'],
        solution: [rung('SW_DOWN /SW_UP| = LIGHT', '/SW_DOWN SW_UP')],
      },
      {
        id: 'read-a-rung', title: 'Reading a rung', type: 'quiz', xp: 10,
        body: `
<p>Reading other people's ladder is most of the job. A method that always works:</p>
<ol>
<li>Start at the left rail. Power is there.</li>
<li>At each contact ask: is it closed <i>right now</i>? NO contacts are closed when their variable is ON, NC contacts when it is OFF.</li>
<li>At a branch, power gets past if <b>any</b> path is closed.</li>
<li>If power reaches the coil, the coil's variable is ON.</li>
</ol>
<p>Trace the rung on the right with your finger before you answer.</p>`,
        examples: { q: { rungs: [rung('A| /C = Y', 'B')], static: true } },
        question: '<div data-ex="q"></div>The inputs are <code>A</code> = OFF, <code>B</code> = ON, <code>C</code> = ON. What is <code>Y</code>?',
        options: ['ON, because B is on and the branch lets power past A', 'OFF, because the NC contact C is open', 'ON, because C is on', 'It flickers on and off every scan'],
        answer: 1,
        explain: 'Power gets through the lower path (B), but then meets the NC contact for C. C is ON, so that contact is open, and nothing reaches the coil.',
      },
    ],
  },
  // ------------------------------------------------------------------ 3
  {
    id: 'ch3', title: 'Memory', blurb: 'Make outputs remember: seal-in circuits, set and reset, interlocks.',
    lessons: [
      {
        id: 'seal-in', title: 'The seal-in circuit', type: 'task', xp: 30, tools: T_LOGIC,
        body: `
<p>Machines are started with <b>pushbuttons</b>, and a pushbutton is only on while your finger is on it. So how does a motor keep running after you let go?</p>
<p>The oldest trick in the book: let the output <b>hold itself on</b>. Put a contact of the output in parallel with the start button.</p>
<div data-ex="a"></div>
<p>Try it: tap <code>START</code>, then tap <code>STOP</code>.</p>
<ol>
<li>Press START: power reaches the coil, <code>MOTOR</code> turns on.</li>
<li>Next scan, the <code>MOTOR</code> contact on the lower row is closed. Now there are two paths.</li>
<li>Release START: the lower path still carries power. The motor has <b>sealed itself in</b>.</li>
<li>Press STOP: the NC contact opens, the coil drops, and the seal is broken.</li>
</ol>
<p>This is also called a latching or holding circuit. Notice that STOP sits in series with <i>both</i> paths, so if both buttons are pressed at once, <b>stop wins</b>.</p>`,
        examples: { a: { rungs: [rung('START| /STOP = MOTOR', 'MOTOR')], momentary: ['START', 'STOP'], caption: 'Start / stop with a seal-in contact.' } },
        task: `<p>Give a conveyor a start and a stop button. It must keep running after START is released, and stop must win if both are pressed.</p>`,
        vars: [I('START_PB', 'Green start button'), I('STOP_PB', 'Red stop button'), Q('CONVEYOR', 'Conveyor motor', 'motor')],
        tests: [
          { name: 'Starts when START is pressed', steps: ['START_PB=1 | CONVEYOR=1'] },
          { name: 'Keeps running after START is released', steps: ['START_PB=1 | CONVEYOR=1', 'START_PB=0 | CONVEYOR=1'] },
          { name: 'STOP stops it, and it stays stopped', steps: ['START_PB=1', 'START_PB=0 | CONVEYOR=1', 'STOP_PB=1 | CONVEYOR=0', 'STOP_PB=0 | CONVEYOR=0'] },
          { name: 'STOP wins when both are pressed', steps: ['START_PB=1 STOP_PB=1 | CONVEYOR=0', 'STOP_PB=0 START_PB=0 | CONVEYOR=0'] },
        ],
        hints: ['Top row: <code>START_PB</code>, then NC <code>STOP_PB</code>, then the coil.', 'Under <code>START_PB</code>, add a NO contact of <code>CONVEYOR</code> itself and join it with a branch.'],
        solution: [rung('START_PB| /STOP_PB = CONVEYOR', 'CONVEYOR')],
      },
      {
        id: 'fail-safe-stop', title: 'Stop buttons are wired backwards', type: 'task', xp: 30, tools: T_LOGIC,
        body: `
<p>In the last lesson the stop button sent a signal when pressed. Real machines do the opposite, on purpose.</p>
<p>A real stop button is wired through its <b>normally closed</b> terminals. The PLC input is <b>ON all the time</b> and goes OFF when someone presses the button.</p>
<h3>Why?</h3>
<p>Think about a broken wire. If stop were "ON when pressed", a cut cable would look exactly like "nobody is pressing stop", and the machine could never be stopped. Wired the fail-safe way, a cut cable looks like "stop is pressed", and the machine stops by itself.</p>
<div data-ex="a"></div>
<p>Here <code>STOP_OK</code> starts out ON. Click it off to "press" the button (or cut the wire).</p>
<div class="note"><b>The classic beginner trap.</b> The contact in your program is not the contact in the button. Because the input is already ON at rest, the program uses a plain <b>NO</b> contact for it. Ask "when is this <i>input</i> ON?", not "what kind of button is it?".</div>`,
        examples: { a: { rungs: [rung('START| STOP_OK = PUMP', 'PUMP')], init: { STOP_OK: true }, momentary: ['START'], caption: 'Fail-safe stop: the input is ON while everything is healthy.' } },
        task: `<p>Start/stop control for a pump, with a properly wired stop button. If the stop circuit is open, the pump must not run, and must not start.</p>`,
        vars: [I('START', 'Start button'), I('STOP_OK', 'Stop circuit: ON normally, OFF while pressed', 'button', { inv: true, init: true }), Q('PUMP', 'Pump motor', 'motor')],
        tests: [
          { name: 'Starts and seals in', steps: ['START=1 | PUMP=1', 'START=0 | PUMP=1'] },
          { name: 'Pressing stop (input goes OFF) stops the pump', steps: ['START=1', 'START=0 | PUMP=1', 'STOP_OK=0 | PUMP=0', 'STOP_OK=1 | PUMP=0'] },
          { name: 'Cannot start while the stop circuit is open', steps: ['STOP_OK=0 START=1 | PUMP=0', 'START=0 STOP_OK=1 | PUMP=0'] },
        ],
        hints: ['Same shape as the seal-in circuit.', 'The only change: <code>STOP_OK</code> is ON when all is well, so it needs a <b>NO</b> contact.'],
        solution: [rung('START| STOP_OK = PUMP', 'PUMP')],
      },
      {
        id: 'set-reset', title: 'Set and reset coils', type: 'task', xp: 30, tools: T_LATCH, fresh: ['SET', 'RST'],
        body: `
<p>A normal coil writes its variable <b>every scan</b>: ON with power, OFF without. Two special coils only ever write in one direction:</p>
<table class="sym">
<tr><td><code>─(S)─</code></td><td><b>Set</b></td><td>With power: turn the variable ON. Without power: do nothing.</td></tr>
<tr><td><code>─(R)─</code></td><td><b>Reset</b></td><td>With power: turn the variable OFF. Without power: do nothing.</td></tr>
</table>
<div data-ex="a"></div>
<p>The variable remembers on its own, with no seal-in contact. One rung turns it on, a different rung turns it off, and they can sit far apart in the program.</p>
<div class="note"><b>Seal-in or set/reset?</b> Both are memory. A seal-in keeps all the conditions on one rung, which is easy to read and drops out by itself when a condition goes away. Set/reset is handy when the "on" and "off" events come from different places. Either way, decide what happens when both arrive at once. More on that next.</div>`,
        examples: { a: { rungs: [rung('ON_BTN = S:LAMP'), rung('OFF_BTN = R:LAMP')], momentary: ['ON_BTN', 'OFF_BTN'], caption: 'Tap ON_BTN, then OFF_BTN.' } },
        task: `<p>A smoke alarm: once the detector trips, the siren must keep sounding <b>even after the smoke clears</b>, until someone presses acknowledge.</p>`,
        vars: [I('SMOKE', 'Smoke detector', 'switch'), I('ACK', 'Acknowledge button'), Q('SIREN', 'Alarm siren', 'buzzer', 'red')],
        require: [{ t: ['SET'], msg: 'Use a Set coil for this one, so you get to try it.' }, { t: ['RST'], msg: 'Use a Reset coil to switch the siren off again.' }],
        tests: [
          { name: 'Quiet to begin with', steps: ['| SIREN=0'] },
          { name: 'Smoke starts the siren', steps: ['SMOKE=1 | SIREN=1'] },
          { name: 'Siren stays on after the smoke clears', steps: ['SMOKE=1', 'SMOKE=0 | SIREN=1'] },
          { name: 'ACK silences it', steps: ['SMOKE=1', 'SMOKE=0', 'ACK=1 | SIREN=0', 'ACK=0 | SIREN=0'] },
        ],
        hints: ['Two rungs. Use <b>+ Add rung</b> under the first one.', 'Rung 1: <code>SMOKE</code> sets <code>SIREN</code>. Rung 2: <code>ACK</code> resets it.'],
        solution: [rung('SMOKE = S:SIREN'), rung('ACK = R:SIREN')],
      },
      {
        id: 'last-rung-wins', title: 'The last rung wins', type: 'quiz', xp: 10,
        body: `
<p>Rungs run top to bottom, and each coil writes its variable the moment its rung is evaluated. So if two rungs write the same variable, the <b>lower one has the final word</b>. Outputs are only sent to the real world at the end of the scan, and by then only the last value is left.</p>
<h3>Set and reset</h3>
<p>If a Set and a Reset for the same variable both have power in the same scan, whichever is <b>lower in the program</b> wins. Put the reset last for "reset has priority" (the safe choice for most machines).</p>
<h3>The double-coil bug</h3>
<p>A classic mistake is to use the same ordinary coil on two rungs, hoping either one can switch the output on:</p>
<div data-ex="bug"></div>
<p>Remember that an ordinary coil writes every scan, OFF as well as ON. Think about what rung 2 does when <code>B</code> is off, then answer the question.</p>`,
        examples: { bug: { rungs: [rung('A = Y'), rung('B = Y')], static: true, caption: 'Two rungs driving the same coil.' } },
        question: 'In the two-rung program on the left, <code>A</code> is ON and <code>B</code> is OFF. What does the real output <code>Y</code> do?',
        options: [
          'ON, because rung 1 turns it on',
          'OFF, because rung 2 runs last and writes OFF',
          'It flickers: ON after rung 1, OFF after rung 2',
          'The PLC reports an error',
        ],
        answer: 1,
        explain: 'Rung 1 writes ON, then rung 2 immediately writes OFF, and only that final value reaches the output. A has no effect at all. The fix is one rung with A and B in parallel. Rule of thumb: one ordinary coil per variable.',
      },
      {
        id: 'interlock', title: 'Interlocks', type: 'task', xp: 30, tools: T_LATCH,
        body: `
<p>Some outputs must <b>never</b> be on together: forward and reverse on a motor, "open" and "close" on a gate. Switch both on and something breaks.</p>
<p>An <b>interlock</b> makes that impossible. Each output gets an NC contact of the <i>other</i> output in its rung:</p>
<div data-ex="a"></div>
<p>While <code>UP</code> is on, its NC contact in the second rung is open, so <code>DOWN</code> cannot turn on, whatever the buttons do. And the other way round.</p>
<p>Combine an interlock with a seal-in and you have the standard forward/reverse starter: to change direction you must press stop first.</p>`,
        examples: { a: { rungs: [rung('UP_BTN /DOWN = UP'), rung('DOWN_BTN /UP = DOWN')], caption: 'Hold both: only the first one wins.' } },
        task: `<p>A motor with three buttons: forward, reverse, stop. Each direction seals in. While one direction is running, the other button does nothing until STOP has been pressed.</p>`,
        vars: [I('FWD_PB', 'Forward button'), I('REV_PB', 'Reverse button'), I('STOP_PB', 'Stop button'), Q('FWD', 'Forward contactor', 'motor'), Q('REV', 'Reverse contactor', 'motor', 'blue')],
        tests: [
          { name: 'Forward starts and seals in', steps: ['FWD_PB=1 | FWD=1 REV=0', 'FWD_PB=0 | FWD=1 REV=0'] },
          { name: 'Reverse starts and seals in', steps: ['REV_PB=1 | REV=1 FWD=0', 'REV_PB=0 | REV=1 FWD=0'] },
          { name: 'Reverse button is ignored while running forward', steps: ['FWD_PB=1', 'FWD_PB=0', 'REV_PB=1 | FWD=1 REV=0', 'REV_PB=0 | FWD=1 REV=0'] },
          { name: 'Forward button is ignored while running in reverse', steps: ['REV_PB=1', 'REV_PB=0', 'FWD_PB=1 | REV=1 FWD=0', 'FWD_PB=0 | REV=1 FWD=0'] },
          { name: 'Stop, then the other direction works', steps: ['FWD_PB=1', 'FWD_PB=0', 'STOP_PB=1 | FWD=0 REV=0', 'STOP_PB=0', 'REV_PB=1 | REV=1 FWD=0'] },
        ],
        hints: ['Two rungs, each one a seal-in circuit: button, branch with its own output, NC stop.', 'Add one more NC contact to each rung: the <b>other</b> output.'],
        solution: [rung('FWD_PB| /STOP_PB /REV = FWD', 'FWD'), rung('REV_PB| /STOP_PB /FWD = REV', 'REV')],
      },
    ],
  },
  // ------------------------------------------------------------------ 4
  {
    id: 'ch4', title: 'Edges', blurb: 'React to the moment something changes, not to the state it is in.',
    lessons: [
      {
        id: 'rising-edge', title: 'Rising and falling edges', type: 'task', xp: 30, tools: T_EDGE, fresh: ['P', 'N'],
        body: `
<p>A button held for one second is ON for ten scans in a row. Usually that is fine. But for "count this" or "toggle that" you want to act <b>once per press</b>, not once per scan.</p>
<p>Edge contacts look at the <b>change</b> instead of the state:</p>
<table class="sym">
<tr><td><code>─┤P├─</code></td><td><b>Rising edge</b></td><td>passes power for <b>one scan</b>, when the variable goes OFF → ON</td></tr>
<tr><td><code>─┤N├─</code></td><td><b>Falling edge</b></td><td>passes power for <b>one scan</b>, when the variable goes ON → OFF</td></tr>
</table>
${timing([['BTN', [[1, 4], [6, 8]], 'in'], ['P', [[1, 1.25], [6, 6.25]]], ['N', [[4, 4.25], [8, 8.25]]]])}
<p>The one-scan blip an edge contact produces is called a <b>one-shot</b>. It is too short to drive a lamp, but perfect for a Set coil, a counter, or any "do this once" logic.</p>
<div data-ex="a"></div>
<p>Hold <code>BTN</code> down: <code>PRESSED</code> is set at the moment you press, <code>RELEASED</code> at the moment you let go.</p>`,
        examples: { a: { rungs: [rung('P:BTN = S:PRESSED'), rung('N:BTN = S:RELEASED'), rung('CLEAR = R:PRESSED'), rung('CLEAR = R:RELEASED')], momentary: ['BTN', 'CLEAR'], caption: 'Edges catch the moment of change.' } },
        task: `<p>A coin drops past a sensor in a vending machine. Produce a <b>one-scan pulse</b> for each coin, no matter how long the coin blocks the sensor.</p>`,
        vars: [I('COIN', 'Coin sensor'), M('PULSE', 'ON for one scan per coin')],
        tests: [
          { name: 'Pulse is ON in the scan the coin arrives', steps: ['COIN=1 #1 | PULSE=1'] },
          { name: 'Pulse is gone one scan later, coin still there', steps: ['COIN=1 #1 | PULSE=1', '#1 | PULSE=0', '~1s | PULSE=0'] },
          { name: 'Nothing happens when the coin leaves', steps: ['COIN=1 #3', 'COIN=0 #1 | PULSE=0'] },
          { name: 'The next coin pulses again', steps: ['COIN=1 #3', 'COIN=0 #3', 'COIN=1 #1 | PULSE=1', '#1 | PULSE=0'] },
        ],
        hints: ['One rung: a rising-edge contact on <code>COIN</code>, and an ordinary coil for <code>PULSE</code>.'],
        solution: [rung('P:COIN = PULSE')],
      },
      {
        id: 'toggle', title: 'Push on, push off', type: 'task', xp: 30, tools: T_EDGE,
        body: `
<p>One button, one lamp: press to switch on, press again to switch off. It sounds trivial and it trips up nearly every beginner, because of the scan cycle.</p>
<h3>Why the obvious idea fails</h3>
<p>"If the button is pressed and the lamp is off, turn it on. If the button is pressed and the lamp is on, turn it off." Hold the button for half a second and that logic runs five times: on, off, on, off, on. The result is luck.</p>
<p>So step one is an edge: act <b>once per press</b>. Make a one-scan <code>PULSE</code> from the button.</p>
<h3>Step two: flip</h3>
<p>The new lamp state is the staircase-light rule from chapter 2, between <code>PULSE</code> and the lamp itself:</p>
<p class="say">LAMP = (PULSE <b>and not</b> LAMP) <b>or</b> (<b>not</b> PULSE <b>and</b> LAMP)</p>
<p>Read it as: "on a pulse, flip; otherwise, stay as you are." The second half is a seal-in that the pulse breaks.</p>
<div class="note"><b>Tempting, but wrong:</b> two rungs, "PULSE and not LAMP → Set LAMP" followed by "PULSE and LAMP → Reset LAMP". In the scan where the first rung sets the lamp, the second rung already sees it ON and resets it again. Order of rungs, same scan.</div>`,
        task: `<p>Make the lamp toggle on every press of the button. Holding the button must not make it flicker.</p>`,
        vars: [I('BTN', 'The one button'), Q('LAMP', 'Desk lamp', 'lamp', 'yellow'), M('PULSE', 'One-scan pulse per press')],
        tests: [
          { name: 'First press switches on', steps: ['BTN=1 | LAMP=1', 'BTN=0 | LAMP=1'] },
          { name: 'Second press switches off', steps: ['BTN=1', 'BTN=0 | LAMP=1', 'BTN=1 | LAMP=0', 'BTN=0 | LAMP=0'] },
          { name: 'Holding the button does not flicker', steps: ['BTN=1 #1 | LAMP=1', '#1 | LAMP=1', '~1s | LAMP=1', 'BTN=0 | LAMP=1'] },
          { name: 'Third press switches on again', steps: ['BTN=1', 'BTN=0', 'BTN=1', 'BTN=0 | LAMP=0', 'BTN=1 | LAMP=1'] },
        ],
        hints: ['Rung 1: rising edge of <code>BTN</code> into the coil <code>PULSE</code>.', 'Rung 2, top row: <code>PULSE</code>, NC <code>LAMP</code>. Bottom row: NC <code>PULSE</code>, <code>LAMP</code>. Branch closed after the second column, then the coil <code>LAMP</code>.'],
        solution: [rung('P:BTN = PULSE'), rung('PULSE /LAMP| = LAMP', '/PULSE LAMP')],
      },
    ],
  },
  // ------------------------------------------------------------------ 5
  {
    id: 'ch5', title: 'Timers', blurb: 'Delays, run-on, fixed pulses and a blinking light.',
    lessons: [
      {
        id: 'ton', title: 'TON: the on-delay timer', type: 'task', xp: 35, tools: T_TON, fresh: ['TON'],
        body: `
<p>Nothing in a ladder program ever waits. To make something happen <i>later</i>, you use a <b>timer block</b>, which keeps track of time across scans.</p>
<p>The most used one is <b>TON</b>, "timer on-delay". Its output turns on only after its input has been on, without a break, for the preset time.</p>
<table class="sym">
<tr><td><b>IN</b></td><td>the power coming in from the left</td></tr>
<tr><td><b>PT</b></td><td>preset time, how long to wait</td></tr>
<tr><td><b>ET</b></td><td>elapsed time, counts up while IN is on</td></tr>
<tr><td><b>Q</b></td><td>the power going out to the right: ON once ET reaches PT</td></tr>
</table>
${timing([['IN', [[1, 2.5], [4, 9]], 'in'], ['Q', [[7, 9]]]])}
<p class="cap">TON with PT = 3 s. The first press is too short, so Q never comes on. When IN drops, ET goes straight back to zero.</p>
<div data-ex="a"></div>
<p>In the editor a timer sits in the rung like a contact: power in on the left, Q out on the right. Every timer needs its own name (<code>T1</code>, <code>T2</code> …) because each one keeps its own elapsed time.</p>`,
        examples: { a: { rungs: [rung('SWITCH TON:T1:2s = LAMP')], caption: 'Switch on and wait two seconds.' } },
        task: `<p>A big mixer must not start the instant someone flips the switch. Start the motor only after RUN has been on for <b>3 seconds</b>. Switching RUN off stops it at once, and a new start waits the full 3 seconds again.</p>`,
        vars: [I('RUN', 'Run switch', 'switch'), Q('MOTOR', 'Mixer motor', 'motor')],
        require: [{ t: ['TON'], msg: 'This one needs a TON timer.' }],
        tests: [
          { name: 'Still off after 2 seconds', steps: ['RUN=1 ~2s | MOTOR=0'] },
          { name: 'Running after 3.5 seconds', steps: ['RUN=1 ~3.5s | MOTOR=1'] },
          { name: 'Stops at once when RUN goes off', steps: ['RUN=1 ~3.5s | MOTOR=1', 'RUN=0 | MOTOR=0'] },
          { name: 'An interrupted start begins again from zero', steps: ['RUN=1 ~2s | MOTOR=0', 'RUN=0 ~0.5s', 'RUN=1 ~2s | MOTOR=0', '~1.5s | MOTOR=1'] },
        ],
        hints: ['<code>RUN</code> contact, then a TON with PT = 3s, then the coil.'],
        solution: [rung('RUN TON:T1:3s = MOTOR')],
      },
      {
        id: 'tof', title: 'TOF: the off-delay timer', type: 'task', xp: 35, tools: T_TOF, fresh: ['TOF'],
        body: `
<p><b>TOF</b>, "timer off-delay", is the mirror image. Its output comes on <b>at once</b> with the input, and stays on for the preset time <b>after the input goes off</b>.</p>
${timing([['IN', [[1, 3], [6.5, 7]], 'in'], ['Q', [[1, 6], [6.5, 10]]]])}
<p class="cap">TOF with PT = 3 s. Q outlasts IN by three seconds. If IN comes back in the meantime, the countdown starts over.</p>
<p>Use it for anything that should <b>run on</b>: a cooling fan after the heater stops, stair lights after the button is released, a lubrication pump after the machine halts.</p>
<div data-ex="a"></div>`,
        examples: { a: { rungs: [rung('SWITCH TOF:T1:2s = LAMP')], caption: 'On immediately, off two seconds after the switch.' } },
        task: `<p>A bathroom fan comes on with the light switch and keeps running for <b>5 seconds</b> after the light is switched off. (Real ones run for minutes. You have better things to wait for.)</p>`,
        vars: [I('LIGHT_SW', 'Light switch', 'switch'), Q('FAN', 'Extractor fan', 'motor')],
        require: [{ t: ['TOF'], msg: 'This one needs a TOF timer.' }],
        tests: [
          { name: 'Fan starts with the switch', steps: ['LIGHT_SW=1 | FAN=1'] },
          { name: 'Still running 4 seconds after switch-off', steps: ['LIGHT_SW=1 ~1s', 'LIGHT_SW=0 ~4s | FAN=1'] },
          { name: 'Stopped after 5.5 seconds', steps: ['LIGHT_SW=1 ~1s', 'LIGHT_SW=0 ~5.5s | FAN=0'] },
          { name: 'Switching on again restarts the run-on', steps: ['LIGHT_SW=1 ~1s', 'LIGHT_SW=0 ~4s | FAN=1', 'LIGHT_SW=1 ~0.5s', 'LIGHT_SW=0 ~4s | FAN=1', '~1.5s | FAN=0'] },
        ],
        hints: ['Same shape as the last lesson, with a TOF set to 5s.'],
        solution: [rung('LIGHT_SW TOF:T1:5s = FAN')],
      },
      {
        id: 'tp', title: 'TP: the pulse timer', type: 'task', xp: 35, tools: T_TIME, fresh: ['TP'],
        body: `
<p><b>TP</b>, "timer pulse", turns a trigger of any length into a pulse of <b>exactly</b> the preset time.</p>
${timing([['IN', [[1, 1.4], [5, 9.5]], 'in'], ['Q', [[1, 4], [5, 8]]]])}
<p class="cap">TP with PT = 3 s. A quick tap and a long hold both give the same three-second pulse.</p>
<p>The pulse starts on the rising edge of the input and then ignores the input until it has finished. Use it when the output needs a fixed dose: a door strike, a squirt of glue, a horn blast.</p>
<div data-ex="a"></div>
<h3>The three timers side by side</h3>
<table class="sym">
<tr><td><b>TON</b></td><td>delay before switching <b>on</b></td></tr>
<tr><td><b>TOF</b></td><td>delay before switching <b>off</b></td></tr>
<tr><td><b>TP</b></td><td>fixed-length <b>pulse</b></td></tr>
</table>`,
        examples: { a: { rungs: [rung('BTN TP:T1:2s = LAMP')], momentary: ['BTN'], caption: 'Tap it or hold it: always two seconds.' } },
        task: `<p>A badge reader at a door. Each badge swipe releases the door strike for <b>exactly 3 seconds</b>, whether the reader signals for an instant or the visitor keeps the badge held against it.</p>`,
        vars: [I('BADGE', 'Badge reader signal'), Q('STRIKE', 'Door strike (unlocks)', 'lamp', 'blue')],
        require: [{ t: ['TP'], msg: 'This one needs a TP timer.' }],
        tests: [
          { name: 'A short swipe unlocks', steps: ['BADGE=1 | STRIKE=1', 'BADGE=0 ~2s | STRIKE=1'] },
          { name: 'Locks again after 3 seconds', steps: ['BADGE=1', 'BADGE=0 ~3.5s | STRIKE=0'] },
          { name: 'Holding the badge does not keep the door open', steps: ['BADGE=1 ~2s | STRIKE=1', '~1.5s | STRIKE=0', '~2s | STRIKE=0'] },
        ],
        hints: ['<code>BADGE</code>, then a TP with PT = 3s, then the coil.'],
        solution: [rung('BADGE TP:T1:3s = STRIKE')],
      },
      {
        id: 'blinker', title: 'A blinking light', type: 'task', xp: 35, tools: T_TIME,
        body: `
<p>Timers get interesting when they feed each other. A timer's output can be read anywhere in the program with a contact named <code>T1.Q</code> ("T1's Q").</p>
<h3>A timer that restarts itself</h3>
<div data-ex="self"></div>
<p>The NC contact of its own output feeds the timer. When the time is up, <code>T1.Q</code> turns on, which opens the contact, which resets the timer, which closes the contact again. You get a one-scan tick every two seconds, forever.</p>
<h3>A proper blinker</h3>
<p>For a light you want equal on and off times. Use two timers that take turns:</p>
<ol>
<li><code>T1</code> times the <b>off</b> part. It runs while <code>T2</code> has not finished.</li>
<li><code>T2</code> times the <b>on</b> part. It runs while <code>T1.Q</code> is on.</li>
<li>When <code>T2</code> finishes, <code>T2.Q</code> resets <code>T1</code>, which resets <code>T2</code>, and it all starts again.</li>
<li>The lamp is simply <code>T1.Q</code>.</li>
</ol>
<p>A rung does not have to end in a coil. A rung that only runs a timer is fine.</p>`,
        examples: { self: { rungs: [rung('/T1.Q TON:T1:2s = TICK')], caption: 'A self-resetting timer.' } },
        task: `<p>While <code>ENABLE</code> is on, flash the warning beacon: <b>1 second off, 1 second on</b>, repeating. With <code>ENABLE</code> off the beacon is dark.</p><p>After you place a timer, its <code>.Q</code> output shows up in the contact picker.</p>`,
        vars: [I('ENABLE', 'Warning on', 'switch'), Q('BEACON', 'Warning beacon', 'lamp', 'yellow')],
        tests: [
          { name: 'Dark while disabled', steps: ['~2s | BEACON=0'] },
          { name: 'Off for the first second', steps: ['ENABLE=1 ~0.5s | BEACON=0'] },
          { name: 'Then on, off, on', steps: ['ENABLE=1 ~1.5s | BEACON=1', '~1s | BEACON=0', '~1.1s | BEACON=1'] },
          { name: 'Dark again when disabled', steps: ['ENABLE=1 ~1.5s | BEACON=1', 'ENABLE=0 ~0.3s | BEACON=0'] },
        ],
        hints: ['Rung 1: <code>ENABLE</code>, NC <code>T2.Q</code>, TON <code>T1</code> 1s. (Place the T2 timer first if T2.Q is not in the picker yet.)', 'Rung 2: <code>T1.Q</code>, TON <code>T2</code> 1s. Rung 3: <code>T1.Q</code> drives the coil <code>BEACON</code>.'],
        solution: [rung('ENABLE /T2.Q TON:T1:1s'), rung('T1.Q TON:T2:1s'), rung('T1.Q = BEACON')],
      },
    ],
  },
  // ------------------------------------------------------------------ 6
  {
    id: 'ch6', title: 'Counting', blurb: 'Count events and compare numbers.',
    lessons: [
      {
        id: 'ctu', title: 'CTU: the up counter', type: 'task', xp: 40, tools: T_CNT, fresh: ['CTU'],
        body: `
<p>A <b>counter</b> block counts events. <b>CTU</b> ("count up") adds one each time its input goes from OFF to ON. The edge detection is built in, so holding the input counts only once.</p>
<table class="sym">
<tr><td><b>CU</b></td><td>the power coming in: each rising edge counts</td></tr>
<tr><td><b>PV</b></td><td>preset value, the target</td></tr>
<tr><td><b>CV</b></td><td>current value, the count so far</td></tr>
<tr><td><b>Q</b></td><td>the power going out: ON while CV ≥ PV</td></tr>
</table>
<div data-ex="a"></div>
<p>Tap <code>PART</code> three times. The count is shown inside the block.</p>
<p>A counter never goes back to zero by itself. Clear it with a <b>Reset</b> coil pointed at the counter's name, as in the second rung above.</p>
<div class="note">On a real IEC counter the reset is an extra pin (R) on the block. Here it is a separate Reset coil, which is also how Allen-Bradley PLCs do it. Same idea.</div>`,
        examples: { a: { rungs: [rung('PART CTU:C1:3 = DONE'), rung('CLEAR = R:C1')], momentary: ['PART', 'CLEAR'], caption: 'Count to three, then clear.' } },
        task: `<p>Boxes pass a sensor on their way onto a pallet. When <b>5 boxes</b> have gone by, light the FULL lamp. The operator swaps the pallet and presses reset to start a new count.</p>`,
        vars: [I('BOX', 'Box sensor'), I('RESET_PB', 'New pallet button'), Q('FULL', 'Pallet full lamp', 'lamp', 'red')],
        require: [{ t: ['CTU'], msg: 'This one needs a CTU counter.' }],
        tests: [
          { name: 'Four boxes: not full yet', steps: ['BOX=1', 'BOX=0', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0 | FULL=0'] },
          { name: 'Fifth box: full', steps: ['BOX=1', 'BOX=0', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0', 'BOX=1 | FULL=1', 'BOX=0 | FULL=1'] },
          { name: 'A box stuck in front of the sensor counts once', steps: ['BOX=1 ~3s | FULL=0'] },
          { name: 'Reset starts a new pallet', steps: ['BOX=1', 'BOX=0', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0 | FULL=1', 'RESET_PB=1 | FULL=0', 'RESET_PB=0', 'BOX=1', 'BOX=0 | FULL=0'] },
        ],
        hints: ['Rung 1: <code>BOX</code>, CTU with PV = 5, coil <code>FULL</code>.', 'Rung 2: <code>RESET_PB</code> into a Reset coil. In the picker, choose the counter (<code>C1</code>) under "Counters".'],
        solution: [rung('BOX CTU:C1:5 = FULL'), rung('RESET_PB = R:C1')],
      },
      {
        id: 'compare', title: 'Comparing numbers', type: 'task', xp: 40, tools: T_ALL, fresh: ['CMP'],
        body: `
<p>A counter's <code>Q</code> only tells you "target reached". Often you want more: "nearly full", "between 3 and 5", "less than 10 seconds gone".</p>
<p>A <b>compare</b> block works like a contact that does arithmetic. It passes power while its comparison is true.</p>
<div data-ex="a"></div>
<p>Tap <code>PART</code> a few times and watch each compare open and close.</p>
<p>You can compare a counter's current value (<code>C1.CV</code>) or a timer's elapsed time (<code>T1.ET</code>) with a number. Times can be written like <code>4s</code> or <code>500ms</code>.</p>
<h3>Ranges</h3>
<p>Two compares in series make a range, because series is AND:</p>
<p class="say"><code>C1.CV ≥ 3</code> <b>and</b> <code>C1.CV &lt; 5</code> &nbsp;→&nbsp; true for 3 and 4</p>`,
        examples: { a: { rungs: [rung('PART CTU:C1:99'), rung('CMP:C1.CV>=2 = TWO_PLUS'), rung('CMP:C1.CV=4 = EXACTLY_4'), rung('CLEAR = R:C1')], momentary: ['PART', 'CLEAR'], caption: 'Compare blocks reading a counter.' } },
        task: `<p>A small car park has 5 spaces and a sign with three lamps. A sensor at the entrance counts cars in.</p>
<ul><li><b>GREEN</b>: fewer than 3 cars inside</li><li><b>YELLOW</b>: 3 or 4 cars inside</li><li><b>RED</b>: 5 or more, car park full</li></ul>
<p>The attendant's button clears the count at night.</p>`,
        vars: [I('CAR_IN', 'Entrance sensor'), I('CLEAR', 'Attendant reset'), Q('GREEN', 'Plenty of space', 'lamp', 'green'), Q('YELLOW', 'Nearly full', 'lamp', 'yellow'), Q('RED', 'Full', 'lamp', 'red')],
        require: [{ t: ['CMP'], msg: 'Use at least one compare block.' }],
        tests: [
          { name: 'Empty: green', steps: ['| GREEN=1 YELLOW=0 RED=0'] },
          { name: 'Two cars: still green', steps: ['CAR_IN=1', 'CAR_IN=0', 'CAR_IN=1', 'CAR_IN=0 | GREEN=1 YELLOW=0 RED=0'] },
          { name: 'Three cars: yellow', steps: ['CAR_IN=1', 'CAR_IN=0', 'CAR_IN=1', 'CAR_IN=0', 'CAR_IN=1', 'CAR_IN=0 | GREEN=0 YELLOW=1 RED=0'] },
          { name: 'Four cars: yellow', steps: ['CAR_IN=1', 'CAR_IN=0', 'CAR_IN=1', 'CAR_IN=0', 'CAR_IN=1', 'CAR_IN=0', 'CAR_IN=1', 'CAR_IN=0 | GREEN=0 YELLOW=1 RED=0'] },
          { name: 'Five cars: red', steps: ['CAR_IN=1', 'CAR_IN=0', 'CAR_IN=1', 'CAR_IN=0', 'CAR_IN=1', 'CAR_IN=0', 'CAR_IN=1', 'CAR_IN=0', 'CAR_IN=1', 'CAR_IN=0 | GREEN=0 YELLOW=0 RED=1'] },
          { name: 'Clear: green again', steps: ['CAR_IN=1', 'CAR_IN=0', 'CAR_IN=1', 'CAR_IN=0', 'CAR_IN=1', 'CAR_IN=0 | YELLOW=1', 'CLEAR=1', 'CLEAR=0 | GREEN=1 YELLOW=0 RED=0'] },
        ],
        hints: ['Rung 1: <code>CAR_IN</code> into a CTU with PV = 5, coil <code>RED</code>.', 'One rung per remaining lamp. GREEN: <code>C1.CV &lt; 3</code>. YELLOW: <code>C1.CV ≥ 3</code> and <code>C1.CV &lt; 5</code> in series.', 'Last rung: <code>CLEAR</code> resets <code>C1</code>.'],
        solution: [rung('CAR_IN CTU:C1:5 = RED'), rung('CMP:C1.CV<3 = GREEN'), rung('CMP:C1.CV>=3 CMP:C1.CV<5 = YELLOW'), rung('CLEAR = R:C1')],
      },
    ],
  },
  // ------------------------------------------------------------------ 7
  {
    id: 'ch7', title: 'Projects', blurb: 'Three small machines that use everything you have learned.',
    lessons: [
      {
        id: 'traffic-light', title: 'Project: traffic light', type: 'task', xp: 60, tools: T_ALL,
        body: `
<p>Most machines move through <b>steps</b>: fill, heat, mix, drain. A traffic light is the friendliest example of a sequence.</p>
<h3>One clock, three windows</h3>
<p>There are many ways to build a sequence. A neat one for a fixed cycle: run <b>one self-resetting timer</b> for the whole cycle, and give each lamp a <b>time window</b> with compare blocks on the timer's elapsed time.</p>
${timing([['GREEN', [[0, 4]]], ['YELLOW', [[4, 6]], 'y'], ['RED', [[6, 10]], 'r']])}
<p class="cap">One 10-second cycle. Then it repeats.</p>
<p>You know every piece:</p>
<ul>
<li>the self-resetting timer from the blinker lesson: NC <code>T1.Q</code> feeding TON <code>T1</code>,</li>
<li>compare blocks reading <code>T1.ET</code>, with times written like <code>4s</code>,</li>
<li>two compares in series for a range.</li>
</ul>`,
        task: `<p>While <code>ENABLE</code> is on, cycle forever:</p>
<ul><li><b>GREEN</b> from 0 to 4 s</li><li><b>YELLOW</b> from 4 to 6 s</li><li><b>RED</b> from 6 to 10 s</li></ul>
<p>Exactly one lamp is lit at a time. With <code>ENABLE</code> off, all three are dark.</p>`,
        vars: [I('ENABLE', 'Signal on', 'switch'), Q('GREEN', 'Go', 'lamp', 'green'), Q('YELLOW', 'Get ready to stop', 'lamp', 'yellow'), Q('RED', 'Stop', 'lamp', 'red')],
        tests: [
          { name: 'All dark while disabled', steps: ['~1s | GREEN=0 YELLOW=0 RED=0'] },
          { name: 'Green at 2 s', steps: ['ENABLE=1 ~2s | GREEN=1 YELLOW=0 RED=0'] },
          { name: 'Yellow at 5 s', steps: ['ENABLE=1 ~5s | GREEN=0 YELLOW=1 RED=0'] },
          { name: 'Red at 8 s', steps: ['ENABLE=1 ~8s | GREEN=0 YELLOW=0 RED=1'] },
          { name: 'Green again at 12 s (second cycle)', steps: ['ENABLE=1 ~12s | GREEN=1 YELLOW=0 RED=0'] },
          { name: 'Dark when switched off mid-cycle', steps: ['ENABLE=1 ~5s | YELLOW=1', 'ENABLE=0 | GREEN=0 YELLOW=0 RED=0'] },
        ],
        hints: ['Rung 1, the clock: <code>ENABLE</code>, NC <code>T1.Q</code>, TON <code>T1</code> with PT = 10s.', 'Rung 2: <code>ENABLE</code>, compare <code>T1.ET &lt; 4s</code>, coil <code>GREEN</code>.', 'YELLOW needs two compares in series (≥ 4s and &lt; 6s). RED is ≥ 6s. Start each of those rungs with <code>ENABLE</code> too.'],
        solution: [rung('ENABLE /T1.Q TON:T1:10s'), rung('ENABLE CMP:T1.ET<4s = GREEN'), rung('ENABLE CMP:T1.ET>=4s CMP:T1.ET<6s = YELLOW'), rung('ENABLE CMP:T1.ET>=6s = RED')],
      },
      {
        id: 'tank', title: 'Project: water tank', type: 'task', xp: 60, tools: T_ALL, scene: tankScene,
        body: `
<p>A pump fills a tank from which water is drawn all day. Two float switches report the level.</p>
<h3>Hysteresis</h3>
<p>If the pump simply ran whenever the level was below one switch, it would start and stop every few seconds as the water rippled around that point. Motors hate that.</p>
<p>The fix is to use <b>two</b> levels with a gap between them: start when the water drops below the <b>low</b> switch, and keep going until it reaches the <b>high</b> switch. "Keep going" is memory, and you already know a circuit for that.</p>
<table class="sym">
<tr><td><b>Start condition</b></td><td>level below LOW</td></tr>
<tr><td><b>Seal-in</b></td><td>the pump's own contact</td></tr>
<tr><td><b>Stop condition</b></td><td>level reaches HIGH</td></tr>
</table>
<h3>Watching for trouble</h3>
<p>Filling normally takes about 6 seconds. If the pump has been running for 10, something is wrong: a burst pipe, a dry well. A good program notices, stops the pump and raises an alarm that stays until a person has looked at it.</p>
<div class="note">This task has a live tank in the simulator. It works the two level switches for you. Open the <b>Leak</b> to test your alarm.</div>`,
        task: `<ul>
<li>With <code>AUTO</code> on, start the pump when the level falls below the low switch (<code>LOW_LVL</code> goes OFF).</li>
<li>Keep pumping until the high switch (<code>HIGH_LVL</code>) comes ON.</li>
<li>If the pump runs for <b>10 s</b> without a break, latch <code>ALARM</code>. While the alarm is on, the pump must stay off.</li>
<li><code>RESET</code> clears the alarm.</li>
<li>With <code>AUTO</code> off, the pump is off.</li>
</ul>`,
        vars: [
          I('AUTO', 'Automatic mode', 'switch', { init: true }), I('LOW_LVL', 'ON while water is above the low mark', 'switch', { init: true }), I('HIGH_LVL', 'ON when water reaches the high mark', 'switch'),
          I('RESET', 'Alarm reset'), Q('PUMP', 'Fill pump', 'motor'), Q('ALARM', 'Pump ran too long', 'buzzer', 'red'),
        ],
        tests: [
          { name: 'Level in the middle: pump stays off', steps: ['AUTO=1 LOW_LVL=1 HIGH_LVL=0 | PUMP=0'] },
          { name: 'Level drops below low: pump starts', steps: ['AUTO=1 LOW_LVL=1 HIGH_LVL=0', 'LOW_LVL=0 | PUMP=1'] },
          { name: 'Keeps pumping between low and high', steps: ['AUTO=1 LOW_LVL=0 HIGH_LVL=0 | PUMP=1', 'LOW_LVL=1 ~2s | PUMP=1'] },
          { name: 'Stops at high, and stays off as the level falls', steps: ['AUTO=1 LOW_LVL=0 HIGH_LVL=0', 'LOW_LVL=1', 'HIGH_LVL=1 | PUMP=0', 'HIGH_LVL=0 ~2s | PUMP=0'] },
          { name: 'AUTO off: no pumping', steps: ['AUTO=0 LOW_LVL=0 HIGH_LVL=0 | PUMP=0'] },
          { name: 'No alarm after 9 s of pumping', steps: ['AUTO=1 LOW_LVL=0 HIGH_LVL=0 ~9s | PUMP=1 ALARM=0'] },
          { name: 'Alarm after 10 s, and the pump stops', steps: ['AUTO=1 LOW_LVL=0 HIGH_LVL=0 ~11s | ALARM=1 PUMP=0', '~3s | ALARM=1 PUMP=0'] },
          { name: 'RESET clears the alarm and pumping resumes', steps: ['AUTO=1 LOW_LVL=0 HIGH_LVL=0 ~11s | ALARM=1', 'RESET=1 | ALARM=0', 'RESET=0 | ALARM=0 PUMP=1'] },
        ],
        hints: ['Rung 1 is a seal-in: NC <code>LOW_LVL</code> starts it, <code>PUMP</code> holds it, NC <code>HIGH_LVL</code> breaks it. Add <code>AUTO</code> and NC <code>ALARM</code> in series.', 'Rung 2: <code>PUMP</code> into a TON of 10s into a <b>Set</b> coil for <code>ALARM</code>.', 'Rung 3: <code>RESET</code> into a Reset coil for <code>ALARM</code>.'],
        solution: [rung('/LOW_LVL| /HIGH_LVL AUTO /ALARM = PUMP', 'PUMP'), rung('PUMP TON:T1:10s = S:ALARM'), rung('RESET = R:ALARM')],
      },
      {
        id: 'batch-conveyor', title: 'Final project: batch conveyor', type: 'task', xp: 80, tools: T_ALL,
        body: `
<p>Last one. No new theory, only a machine to build. It uses a fail-safe stop, a seal-in, a counter, a pulse timer, and one thing to think hard about: <b>the order of your rungs</b>.</p>
<h3>The machine</h3>
<p>A conveyor carries boxes past a sensor to a packing station. The packer wants them in batches of three.</p>
<h3>Plan before you place</h3>
<ol>
<li><b>Run latch.</b> START seals the conveyor in. What breaks the seal? The stop circuit, and the batch being complete.</li>
<li><b>Count.</b> Only boxes that pass while the conveyor is running count.</li>
<li><b>Announce.</b> When the count is reached, sound the buzzer for a fixed time.</li>
<li><b>Start over.</b> The counter has to be cleared before the next batch. <i>When</i> you clear it is the tricky bit.</li>
</ol>
<div class="note"><b>Think in scans.</b> If you clear the counter in the very scan it reaches 3, will the rung that is supposed to stop the conveyor ever see "count reached"? One clean answer: clear the counter when the operator presses START for the next batch, and put that rung <b>first</b>.</div>`,
        task: `<ul>
<li><code>START</code> starts the conveyor; it seals in.</li>
<li><code>STOP_OK</code> is a fail-safe stop circuit: ON normally, OFF means stop.</li>
<li>Count boxes at <code>BOX</code>, but only while the conveyor is running.</li>
<li>After the <b>3rd box</b> the conveyor stops by itself and <code>BUZZER</code> sounds for <b>2 s</b>.</li>
<li>Pressing <code>START</code> again runs the next batch of three.</li>
</ul>`,
        vars: [
          I('START', 'Start button'), I('STOP_OK', 'Stop circuit: ON normally, OFF while pressed', 'button', { inv: true, init: true }), I('BOX', 'Box sensor'),
          Q('CONVEYOR', 'Conveyor motor', 'motor'), Q('BUZZER', 'Batch complete', 'buzzer', 'yellow'),
        ],
        tests: [
          { name: 'Start and stop', steps: ['START=1 | CONVEYOR=1', 'START=0 | CONVEYOR=1', 'STOP_OK=0 | CONVEYOR=0', 'STOP_OK=1 | CONVEYOR=0'] },
          { name: 'Two boxes: still running, no buzzer', steps: ['START=1', 'START=0', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0 | CONVEYOR=1 BUZZER=0'] },
          { name: 'Third box: conveyor stops, buzzer for 2 s', steps: ['START=1', 'START=0', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0', 'BOX=1 #3 | CONVEYOR=0 BUZZER=1', 'BOX=0 ~1s | CONVEYOR=0 BUZZER=1', '~1.5s | BUZZER=0 CONVEYOR=0'] },
          { name: 'Next START runs a fresh batch of three', steps: ['START=1', 'START=0', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0 ~3s | CONVEYOR=0', 'START=1 | CONVEYOR=1', 'START=0 | CONVEYOR=1', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0 | CONVEYOR=1', 'BOX=1 #3 | CONVEYOR=0'] },
          { name: 'Boxes passing a stopped conveyor are not counted', steps: ['BOX=1', 'BOX=0', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0', 'START=1 | CONVEYOR=1', 'START=0', 'BOX=1', 'BOX=0', 'BOX=1', 'BOX=0 | CONVEYOR=1'] },
        ],
        hints: ['Rung 1: <code>START</code> resets the counter <code>C1</code>. (Place the counter first so it appears in the picker.)', 'Rung 2, the latch: <code>START</code> with <code>CONVEYOR</code> under it, then <code>STOP_OK</code> (NO!), then NC <code>C1.Q</code>, coil <code>CONVEYOR</code>.', 'Rung 3: <code>BOX</code>, <code>CONVEYOR</code>, CTU <code>C1</code> PV 3. Rung 4: <code>C1.Q</code>, TP 2s, coil <code>BUZZER</code>.'],
        solution: [rung('START = R:C1'), rung('START| STOP_OK /C1.Q = CONVEYOR', 'CONVEYOR'), rung('BOX CONVEYOR CTU:C1:3'), rung('C1.Q TP:T1:2s = BUZZER')],
      },
    ],
  },
];

export const HERO_EXAMPLE = { rungs: [rung('START| /STOP = MOTOR', 'MOTOR')], momentary: ['START', 'STOP'], caption: 'Tap START, then STOP. This is a real, running rung.' };
