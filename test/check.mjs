// Every task must be solvable: its reference solution passes its own tests, and an empty program does not.
import { COURSE } from '../js/lessons.js';
import { runTests, lint, checkRules, emptyRung, lessonTests } from '../js/engine.js';

let bad = 0, n = 0;
const ids = new Set();
for (const ch of COURSE) for (const l of ch.lessons) {
  if (ids.has(l.id)) { console.log('DUPLICATE id', l.id); bad++; }
  ids.add(l.id);
  if (l.type === 'quiz') {
    if (!(l.answer >= 0 && l.answer < l.options.length)) { console.log('BAD quiz', l.id); bad++; }
    continue;
  }
  n++;
  const problems = [...lint(l.solution, l.vars), ...checkRules(l.solution, l)];
  const res = runTests(l.solution, l);
  const failed = res.filter(r => !r.ok);
  const empty = runTests([emptyRung()], l).every(r => r.ok);
  if (problems.length || failed.length || empty || !lessonTests(l).length) {
    bad++;
    console.log(`FAIL ${l.id}`);
    for (const p of problems) console.log('   lint:', p);
    for (const f of failed) console.log('   test:', f.name, JSON.stringify(f.log.at(-1)));
    if (empty) console.log('   an empty program passes the tests');
  } else console.log(`ok   ${l.id}  (${res.length} tests)`);
}
console.log(bad ? `\n${bad} problem(s)` : `\nall ${n} tasks solvable`);
process.exit(bad ? 1 : 0);
