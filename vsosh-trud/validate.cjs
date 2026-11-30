const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname);
const sandbox = { window: {} };
vm.createContext(sandbox);
['data/core.js', 'data/tech.js', 'data/home.js', 'data/theory-extra.js', 'data/tasks-extra.js', 'data/trial-figures.js', 'data/trial.js'].forEach(f => {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sandbox, { filename: f });
});

const MODULES = sandbox.window.MODULES;
const CHEATSHEET = sandbox.window.CHEATSHEET;
const THEORY_EXTRA = sandbox.window.THEORY_EXTRA || {};
const TASKS_EXTRA = sandbox.window.TASKS_EXTRA || {};
const TRIAL_POOL = sandbox.window.TRIAL_POOL || [];
MODULES.forEach(m => {
  if (Array.isArray(THEORY_EXTRA[m.id])) m.theory = (m.theory || []).concat(THEORY_EXTRA[m.id]);
  if (Array.isArray(TASKS_EXTRA[m.id])) m.tasks = (m.tasks || []).concat(TASKS_EXTRA[m.id]);
});
const errors = [];
const ids = new Set();
let tasks = 0;

const groups = { core: 0, tech: 0, home: 0 };

MODULES.forEach((m, mi) => {
  groups[m.group] = (groups[m.group] || 0) + 1;
  if (!m.id || !m.title || !m.summary) errors.push(`module ${mi}: missing fields`);
  if (!Array.isArray(m.theory) || m.theory.length < 3) errors.push(`${m.id}: theory too short`);
  if (!Array.isArray(m.tasks) || m.tasks.length < 4) errors.push(`${m.id}: tasks too few`);
  m.theory.forEach((b, bi) => {
    if (!b || !b.t) errors.push(`${m.id} theory[${bi}]: no type`);
    if (b && b.t === 'table' && (!b.rows || !b.rows.length)) errors.push(`${m.id} theory[${bi}]: empty table`);
  });
  (m.tasks || []).forEach(t => {
    tasks++;
    if (ids.has(t.id)) errors.push(`duplicate task id ${t.id}`);
    ids.add(t.id);
    if (!t.explain) errors.push(`${t.id}: no explanation`);
    if (!t.q) errors.push(`${t.id}: no question`);
    if (t.type === 'single') {
      if (!Array.isArray(t.options)) errors.push(`${t.id}: no options`);
      else if (typeof t.answer !== 'number' || t.answer < 0 || t.answer >= t.options.length) errors.push(`${t.id}: bad answer index`);
      else if (new Set(t.options).size !== t.options.length) errors.push(`${t.id}: duplicate options`);
    } else if (t.type === 'multi') {
      if (!Array.isArray(t.options) || !Array.isArray(t.answer)) errors.push(`${t.id}: bad multi`);
      else if (t.answer.some(a => a < 0 || a >= t.options.length)) errors.push(`${t.id}: bad multi index`);
      else if (!t.answer.length) errors.push(`${t.id}: empty multi answer`);
    } else if (t.type === 'truefalse') {
      if (!Array.isArray(t.statements) || !t.statements.length) errors.push(`${t.id}: no statements`);
      else if (t.statements.some(s => typeof s.v !== 'boolean')) errors.push(`${t.id}: bad statement value`);
    } else if (t.type === 'match') {
      if (!Array.isArray(t.left) || !Array.isArray(t.right)) errors.push(`${t.id}: bad match`);
      else if (t.answer.length !== t.left.length) errors.push(`${t.id}: match length mismatch`);
      else if (t.answer.some(a => a < 0 || a >= t.right.length)) errors.push(`${t.id}: bad match index`);
    } else if (t.type === 'order') {
      if (!Array.isArray(t.items) || !Array.isArray(t.answer)) errors.push(`${t.id}: bad order`);
      else if (t.answer.length !== t.items.length) errors.push(`${t.id}: order length mismatch`);
      else if (new Set(t.answer).size !== t.answer.length) errors.push(`${t.id}: order not permutation`);
      else if (t.answer.some(a => a < 0 || a >= t.items.length)) errors.push(`${t.id}: order index out of range`);
    } else if (t.type === 'classify') {
      if (!Array.isArray(t.bins) || !Array.isArray(t.items)) errors.push(`${t.id}: bad classify`);
      else if (t.items.some(it => it.b < 0 || it.b >= t.bins.length)) errors.push(`${t.id}: bad bin index`);
    } else if (t.type === 'number') {
      if (typeof t.answer !== 'number') errors.push(`${t.id}: bad numeric answer`);
    } else if (t.type === 'short') {
      if (typeof t.answer !== 'string' || !t.answer.trim()) errors.push(`${t.id}: bad short answer (string required)`);
      else if (Array.isArray(t.variants) && t.variants.some(v => typeof v !== 'string')) errors.push(`${t.id}: bad short variant`);
    } else {
      errors.push(`${t.id}: unknown type ${t.type}`);
    }
  });
});

if (!Array.isArray(CHEATSHEET) || CHEATSHEET.length < 5) errors.push('cheatsheet missing');

/* Пул пробного тура: отдельный набор, не входит в MODULES */
if (!Array.isArray(TRIAL_POOL) || TRIAL_POOL.length < 10) errors.push('trial pool too small');
TRIAL_POOL.forEach(t => {
  if (!t.id) { errors.push('trial task missing id'); return; }
  if (!t.part || !['common', 'special', 'creative'].includes(t.part)) errors.push(`${t.id}: bad trial part`);
  if (typeof t.weight !== 'number' || t.weight <= 0) errors.push(`${t.id}: bad trial weight`);
  if (ids.has(t.id)) errors.push(`duplicate task id ${t.id}`);
  ids.add(t.id);
  if (!t.explain) errors.push(`${t.id}: no explanation`);
  if (!t.q) errors.push(`${t.id}: no question`);
  if (t.type === 'creative') {
    if (!Array.isArray(t.criteria) || !t.criteria.length) errors.push(`${t.id}: no creative criteria`);
    return;
  }
  if (t.type === 'single') {
    if (!Array.isArray(t.options)) errors.push(`${t.id}: no options`);
    else if (typeof t.answer !== 'number' || t.answer < 0 || t.answer >= t.options.length) errors.push(`${t.id}: bad answer index`);
  } else if (t.type === 'multi') {
    if (!Array.isArray(t.options) || !Array.isArray(t.answer)) errors.push(`${t.id}: bad multi`);
    else if (t.answer.some(a => a < 0 || a >= t.options.length)) errors.push(`${t.id}: bad multi index`);
    else if (!t.answer.length) errors.push(`${t.id}: empty multi answer`);
  } else if (t.type === 'truefalse') {
    if (!Array.isArray(t.statements) || !t.statements.length) errors.push(`${t.id}: no statements`);
    else if (t.statements.some(s => typeof s.v !== 'boolean')) errors.push(`${t.id}: bad statement value`);
  } else if (t.type === 'match' || t.type === 'order' || t.type === 'classify') {
    var struct = t.type === 'match' ? (t.left && t.right) : (t.type === 'order' ? t.items : t.bins);
    if (!Array.isArray(struct)) errors.push(`${t.id}: bad trial structure`);
    if (!Array.isArray(t.answer) || !t.answer.length) errors.push(`${t.id}: bad trial answer`);
  } else if (t.type === 'number') {
    if (typeof t.answer !== 'number') errors.push(`${t.id}: bad numeric answer`);
  } else if (t.type === 'short') {
    if (typeof t.answer !== 'string' || !t.answer.trim()) errors.push(`${t.id}: bad short answer`);
  } else {
    errors.push(`${t.id}: unknown trial type ${t.type}`);
  }
});

console.log(JSON.stringify({
  modules: MODULES.length,
  groups,
  tasks,
  cheatsheet: CHEATSHEET.length,
  trial: TRIAL_POOL.length,
  errors
}, null, 2));
