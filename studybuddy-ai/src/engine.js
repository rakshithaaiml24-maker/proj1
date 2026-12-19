// Planning engine: prioritisation, scheduling, adaptive replanning, analytics.
import { db, save, DEF } from './store.js';

const S = () => db.data;
const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => { const z = new Date(d); return `${z.getFullYear()}-${pad(z.getMonth() + 1)}-${pad(z.getDate())}`; };
const parse = (s) => new Date(s + 'T00:00:00');
export const add = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
let _today = null; // the client's local date, so "today" is right in any time zone
export const setToday = (d) => { _today = /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : null; };
export const T = () => _today || iso(new Date());
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, +v || 0));
const hm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const sub = (id) => S().subjects.find((s) => s.id === id);
export const findSub = (n) => {
  const q = String(n).toLowerCase();
  return S().subjects.find((s) => s.name.toLowerCase() === q) || S().subjects.find((s) => s.name.toLowerCase().includes(q));
};

/* ---- analysis ---- */
export const avg = (s) => {
  const a = s.topics.filter((t) => t.score != null);
  return a.length ? a.reduce((x, t) => x + t.score, 0) / a.length : null;
};

// Priority = (difficulty + importance + uncovered syllabus + weak performance) x exam urgency
export function prio(s, on = T()) {
  if (s.exam <= on) return 0;
  const d = Math.max(0, diff(on, s.exam));
  const urgency = 1 + Math.min(3, 14 / (d + 1));
  return (s.diff * 1.2 + s.imp * 1.2 + (100 - s.cov) / 25 + (100 - (avg(s) ?? 50)) / 25) * urgency;
}

export const sweep = () => S().tasks.forEach((t) => { if (t.status === 'pending' && t.date < T()) t.status = 'missed'; });

export const weakTopics = () =>
  S().subjects.flatMap((s) => s.topics.filter((t) => t.score != null && t.score < 60).map((t) => ({ s: s.name, t: t.name, score: t.score })))
    .sort((a, b) => a.score - b.score);

export function stats() {
  const t = T();
  const wk = [...Array(7)].map((_, i) => add(t, i - 6));
  const day = wk.map((d) => {
    const a = S().tasks.filter((x) => x.date === d);
    return {
      d,
      p: a.filter((x) => x.status !== 'skipped').reduce((s, x) => s + x.min, 0),
      k: a.filter((x) => x.status === 'done').reduce((s, x) => s + x.min, 0),
    };
  });
  const today = S().tasks.filter((x) => x.date === t);
  const P = day.reduce((s, x) => s + x.p, 0), D = day.reduce((s, x) => s + x.k, 0);
  return {
    day, today: today.length, todayDone: today.filter((x) => x.status === 'done').length,
    weekPct: P ? Math.round((100 * D) / P) : 0, P, D,
    missed: S().tasks.filter((x) => x.status === 'missed' && diff(x.date, t) <= 7).length,
  };
}

export function recs() {
  const r = [], t = T(), st = stats();
  if (!S().subjects.length) return ['Add your subjects and exam dates to get started, or load the demo data.'];
  const up = S().subjects.filter((s) => s.exam > t).sort((a, b) => (a.exam < b.exam ? -1 : 1));
  if (up[0]) r.push(`Nearest exam: ${up[0].name} in ${diff(t, up[0].exam)} day(s). Give it your best time slots.`);
  const w = weakTopics()[0];
  if (w) r.push(`Weakest topic: ${w.t} (${w.s}, ${w.score}%). Use active recall and past questions on it.`);
  if (st.missed) r.push(`You missed ${st.missed} session(s) recently. Replan and consider shorter sessions.`);
  const lc = up.filter((s) => s.cov < 40).sort((a, b) => a.cov - b.cov)[0];
  if (lc) r.push(`${lc.name} is only ${lc.cov}% covered. Finish the syllabus before heavy revision.`);
  if (st.weekPct && st.weekPct < 60) r.push(`Only ${st.weekPct}% of this week's plan is done. Reduce daily hours to something sustainable.`);
  if (!S().tasks.some((x) => x.date >= t && x.status === 'pending')) r.push('No upcoming sessions. Generate a plan.');
  return r.length ? r : ['You are on track. Keep logging test scores so priorities stay accurate.'];
}

/* ---- mutations ---- */
export function addSubject(o) {
  const s = {
    id: uid(), name: String(o.name || '').trim().slice(0, 60), exam: o.exam,
    diff: clamp(o.diff || 3, 1, 5), imp: clamp(o.imp || 3, 1, 5), cov: clamp(o.cov || 0, 0, 100),
    topics: (o.topics || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 30).map((name) => ({ name, score: null })),
  };
  if (!s.name || !/^\d{4}-\d{2}-\d{2}$/.test(s.exam || '')) throw new Error('A subject name and an exam date (YYYY-MM-DD) are required');
  S().subjects.push(s); save(); return s;
}

export function addScore(subject, topic, score) {
  const s = findSub(subject);
  if (!s) throw new Error(`Subject "${subject}" not found`);
  let t = s.topics.find((x) => x.name.toLowerCase() === String(topic).toLowerCase());
  if (!t) { t = { name: String(topic).trim().slice(0, 60) || 'General', score: null }; s.topics.push(t); }
  t.score = clamp(score, 0, 100); save();
}

export function updateSettings(a) {
  const s = S().settings;
  S().settings = {
    hours: a.hours ? clamp(a.hours, 1, 14) : s.hours,
    session: a.session ? clamp(a.session, 15, 120) : s.session,
    brk: a.brk != null ? clamp(a.brk, 0, 30) : s.brk,
    pref: ['morning', 'afternoon', 'evening'].includes(a.pref) ? a.pref : s.pref,
  };
  save(); return S().settings;
}

export function deleteSubject(id) {
  S().subjects = S().subjects.filter((s) => s.id !== id);
  S().tasks = S().tasks.filter((x) => x.sid !== id); save();
}

export function setTask(id, status) {
  const x = S().tasks.find((t) => t.id === id);
  if (!x) throw new Error('No such session');
  if (!['done', 'skipped', 'pending'].includes(status)) throw new Error('Bad status');
  x.status = status; save();
}

/* ---- scheduler / adaptive replanning ---- */
export function plan() {
  const t = T(); sweep();
  const miss = {};
  S().tasks.filter((x) => x.status === 'missed' && diff(x.date, t) <= 7).forEach((x) => { miss[x.sid] = (miss[x.sid] || 0) + 1; });
  S().tasks = S().tasks.filter((x) => x.date < t || x.status === 'done'); // keep history + finished work
  const subs = S().subjects.filter((s) => s.exam > t);
  if (!subs.length) { save(); return 0; }
  const horizon = add(t, 13), maxExam = subs.reduce((m, s) => (s.exam > m ? s.exam : m), t);
  const last = horizon < maxExam ? horizon : maxExam; // ISO date strings compare correctly
  const used = {};
  S().tasks.filter((x) => x.status === 'done').forEach((x) => { const k = x.sid + '|' + x.topic; used[k] = (used[k] || 0) + 1; });
  const { hours, session, brk, pref } = S().settings;
  const per = session + brk, start = { morning: 480, afternoon: 840, evening: 1080 }[pref] || 480;
  let n = 0;
  for (let d = t; d <= last; d = add(d, 1)) {
    const act = subs.filter((s) => s.exam > d);
    if (!act.length) continue;
    const have = S().tasks.filter((x) => x.date === d);
    const slots = Math.floor((hours * 60 - have.reduce((a, x) => a + x.min, 0) + brk) / per);
    const w = {}, c = {};
    act.forEach((s) => { w[s.id] = prio(s, d) * (1 + 0.15 * (miss[s.id] || 0)); c[s.id] = 0; });
    for (let i = 0; i < slots; i++) {
      // weighted round-robin: the subject with the largest remaining "deficit" goes next
      const s = act.reduce((b, x) => (w[x.id] / (c[x.id] + 1) > w[b.id] / (c[b.id] + 1) ? x : b));
      c[s.id]++;
      const cost = (x) => (x.score ?? 50) + 10 * (used[s.id + '|' + x.name] || 0);
      const topic = s.topics.length ? s.topics.reduce((b, x) => (cost(x) < cost(b) ? x : b)).name : 'General revision';
      used[s.id + '|' + topic] = (used[s.id + '|' + topic] || 0) + 1;
      S().tasks.push({ id: uid(), date: d, time: start + (have.length + i) * per, sid: s.id, topic, min: session, status: 'pending' });
      n++;
    }
  }
  S().tasks.sort((a, b) => (a.date === b.date ? a.time - b.time : a.date < b.date ? -1 : 1));
  save(); return n;
}

export function demo() {
  db.data = DEF(); const t = T();
  [['Mathematics', 18, 5, 5, 35, ['Calculus', 'Algebra', 'Probability']], ['Physics', 12, 4, 4, 50, ['Optics', 'Mechanics', 'Thermodynamics']],
   ['Chemistry', 25, 3, 4, 20, ['Organic', 'Equilibrium', 'Bonding']], ['History', 30, 2, 3, 60, ['World Wars', 'Cold War']]]
    .forEach(([name, d, df, im, cv, topics]) => addSubject({ name, exam: add(t, d), diff: df, imp: im, cov: cv, topics }));
  addScore('Physics', 'Optics', 42); addScore('Mathematics', 'Calculus', 55); addScore('Chemistry', 'Organic', 48); addScore('History', 'Cold War', 82);
  plan(); const first = S().tasks.find((x) => x.date === t); if (first) first.status = 'done'; save();
}
export function reset() { db.data = DEF(); save(); }

/* ---- views ---- */
export function view() {
  sweep(); const t = T();
  return {
    today: t, settings: S().settings,
    subjects: S().subjects.map((s) => ({ ...s, avg: avg(s), priority: prio(s), daysLeft: diff(t, s.exam) })),
    tasks: S().tasks.map((x) => ({ ...x, subject: sub(x.sid)?.name, timeLabel: hm(x.time) })),
    stats: stats(), recs: recs(), weak: weakTopics(),
  };
}
export const overview = () => {
  const v = view(), t = v.today;
  return {
    today: t, settings: v.settings,
    subjects: v.subjects.map((s) => ({ name: s.name, examDate: s.exam, daysLeft: s.daysLeft, difficulty: s.diff, importance: s.imp, syllabusCoveredPct: s.cov, avgScore: s.avg == null ? null : Math.round(s.avg), priority: +s.priority.toFixed(1), topics: s.topics })),
    todaySessions: v.tasks.filter((x) => x.date === t).map((x) => ({ id: x.id, subject: x.subject, topic: x.topic, time: x.timeLabel, min: x.min, status: x.status })),
    missedLast7Days: v.stats.missed, weekCompletionPct: v.stats.weekPct,
  };
};
export const schedule = (days = 3) =>
  view().tasks.filter((x) => x.date >= T() && x.date < add(T(), clamp(days, 1, 14))).map((x) => ({ id: x.id, date: x.date, time: x.timeLabel, subject: x.subject, topic: x.topic, min: x.min, status: x.status }));
