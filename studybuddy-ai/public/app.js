const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const parse = (s) => new Date(s + 'T00:00:00');
const TABS = [['dash', 'Dashboard'], ['subj', 'Subjects'], ['sched', 'Schedule'], ['prog', 'Progress'], ['coach', '🤖 AI Agent']];
let D = null, tab = 'dash', history = [], busy = false;

const KEY = 'studybuddy.state.v1';
let RAW = null; try { RAW = JSON.parse(localStorage.getItem(KEY)); } catch { /* none yet */ }
const localISO = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

// Stateless backend: send our saved state with each call, store the updated state it returns.
async function api(action, args) {
  const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, state: RAW, today: localISO() }) });
  const j = await r.json().catch(() => ({ error: 'Server error (' + r.status + ')' }));
  if (!r.ok) throw new Error(j.error || 'Request failed');
  RAW = j.raw; try { localStorage.setItem(KEY, JSON.stringify(RAW)); } catch { /* storage full or blocked */ }
  D = j.view; return j;
}
async function act(action, args) { try { await api(action, args); render(); } catch (e) { alert(e.message); } }

$('#nav').innerHTML = TABS.map(([k, l]) => `<button data-tab="${k}">${l}</button>`).join('');
$('#nav').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; render(); } };

function render() {
  if (!D) return;
  $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  TABS.forEach(([k]) => $('#v-' + k).classList.toggle('hide', k !== tab));
  ({ dash: rDash, subj: rSubj, sched: rSched, prog: rProg, coach() {} })[tab]();
}

function rDash() {
  const st = D.stats, up = D.subjects.filter((s) => s.daysLeft > 0);
  $('#stats').innerHTML = [[`${st.todayDone}/${st.today}`, 'sessions today'], [st.weekPct + '%', 'week completion'], [st.missed, 'missed (7 days)'], [up.length, 'upcoming exams']]
    .map(([a, b]) => `<div class="card stat"><b>${a}</b><span>${b}</span></div>`).join('');
  const p = up.slice().sort((a, b) => b.priority - a.priority), mx = p[0]?.priority || 1;
  $('#prio').innerHTML = p.length ? p.map((s) => `<div class="row"><div class="grow"><b>${esc(s.name)}</b> <span class="mut">exam in ${s.daysLeft}d · diff ${s.diff} · imp ${s.imp} · ${s.cov}% covered</span><div class="bar"><i style="width:${Math.round(100 * s.priority / mx)}%"></i></div></div><span class="tag">${s.priority.toFixed(1)}</span></div>`).join('') : '<p class="mut">No upcoming subjects yet.</p>';
  $('#recs').innerHTML = D.recs.map((r) => `<div class="rec">${esc(r)}</div>`).join('');
}

function rSubj() {
  const s = D.settings;
  if (document.activeElement?.closest('#v-subj .card') == null || true) { $('#pHours').value = s.hours; $('#pSes').value = s.session; $('#pBrk').value = s.brk; $('#pPref').value = s.pref; }
  const cur = $('#tSub').value;
  $('#tSub').innerHTML = D.subjects.map((x) => `<option>${esc(x.name)}</option>`).join(''); if (cur) $('#tSub').value = cur;
  $('#sublist').innerHTML = D.subjects.length ? D.subjects.map((x) => `<div class="row"><div class="grow"><b>${esc(x.name)}</b> <span class="mut">exam ${esc(x.exam)} (${x.daysLeft}d) · avg score ${x.avg == null ? '–' : Math.round(x.avg) + '%'}</span><div class="mut">${x.topics.map((t) => esc(t.name) + (t.score != null ? ` (${t.score}%)` : '')).join(' · ') || 'no topics'}</div></div><button class="sm" data-del="${esc(x.id)}">Delete</button></div>`).join('') : '<p class="mut">No subjects yet.</p>';
}

function rSched() {
  const t = D.today, days = [...new Set(D.tasks.map((x) => x.date))].filter((d) => d >= t || D.tasks.some((x) => x.date === d && x.status === 'missed'));
  $('#sched').innerHTML = days.length ? days.map((d) => `<h3 style="margin-top:12px">${d === t ? 'Today' : esc(d)} <span class="mut">${parse(d).toLocaleDateString(undefined, { weekday: 'long' })}</span></h3>` + D.tasks.filter((x) => x.date === d).map((x) => `<div class="row"><span class="mut">${esc(x.timeLabel)}</span><div class="grow ${x.status === 'done' ? 'done' : ''}"><b>${esc(x.subject)}</b> · ${esc(x.topic)} <span class="mut">${x.min} min + ${D.settings.brk} min break</span> ${x.status === 'missed' ? '<span class="missed">missed</span>' : x.status === 'skipped' ? '<span class="mut">skipped</span>' : ''}</div>${x.status === 'pending' || x.status === 'missed' ? `<button class="sm" data-st="done" data-id="${esc(x.id)}">✓ Done</button><button class="sm" data-st="skipped" data-id="${esc(x.id)}">Skip</button>` : ''}</div>`).join('')).join('') : '<p class="mut">No sessions yet. Add subjects, then generate a plan.</p>';
}

function rProg() {
  const days = D.stats.day, mx = Math.max(60, ...days.map((x) => x.p));
  $('#chart').innerHTML = days.map((x) => `<div class="col"><div class="pair"><i class="p" style="height:${100 * x.p / mx}%"></i><i class="d" style="height:${100 * x.k / mx}%"></i></div>${parse(x.d).toLocaleDateString(undefined, { weekday: 'short' })}</div>`).join('');
  $('#perf').innerHTML = D.subjects.length ? D.subjects.map((s) => `<div class="row"><div class="grow"><b>${esc(s.name)}</b><div class="bar"><i style="width:${s.avg ?? 0}%;background:${s.avg == null ? 'var(--line)' : s.avg < 60 ? 'var(--bad)' : s.avg < 75 ? 'var(--warn)' : 'var(--ok)'}"></i></div></div><span class="tag">${s.avg == null ? 'no data' : Math.round(s.avg) + '%'}</span></div>`).join('') : '<p class="mut">No data.</p>';
  $('#weak').innerHTML = D.weak.length ? D.weak.map((x) => `<div class="row"><div class="grow">${esc(x.t)} <span class="mut">${esc(x.s)}</span></div><span class="tag" style="color:var(--bad)">${x.score}%</span></div>`).join('') : '<p class="mut">No weak topics detected. Log test scores to see analysis.</p>';
}

/* events */
$('#addSub').onclick = async () => {
  await act('addSubject', { name: $('#sName').value, exam: $('#sExam').value, diff: $('#sDiff').value, imp: $('#sImp').value, cov: $('#sCov').value, topics: $('#sTop').value.split(',') });
  $('#sName').value = ''; $('#sTop').value = '';
};
$('#addScore').onclick = async () => { await act('addScore', { subject: $('#tSub').value, topic: $('#tTop').value, score: $('#tScore').value }); $('#tScore').value = ''; };
['pHours', 'pSes', 'pBrk', 'pPref'].forEach((i) => ($('#' + i).onchange = () => act('settings', { hours: $('#pHours').value, session: $('#pSes').value, brk: $('#pBrk').value, pref: $('#pPref').value })));
$('#sublist').onclick = (e) => { const b = e.target.closest('[data-del]'); if (b) act('deleteSubject', { id: b.dataset.del }); };
$('#sched').onclick = (e) => { const b = e.target.closest('[data-st]'); if (b) act('task', { id: b.dataset.id, status: b.dataset.st }); };
$('#gen').onclick = () => act('plan');
$('#demo').onclick = () => act('demo');
$('#reset').onclick = () => { if (confirm('Delete all data?')) { history = []; $('#msgs').innerHTML = ''; act('reset'); } };
$('#aiRec').onclick = () => { tab = 'coach'; render(); ask('Do a full review of my study situation and recommend improvements. Replan if needed.'); };

/* AI agent chat */
function bubble(cls, text) { const d = document.createElement('div'); d.className = 'm ' + cls; d.textContent = text; $('#msgs').append(d); $('#msgs').scrollTop = 1e9; return d; }
async function ask(q) {
  if (busy) return; busy = true;
  if (tab !== 'coach') { tab = 'coach'; render(); }
  bubble('u', q); const b = bubble('a', 'Thinking…');
  try {
    const r = await api('chat', { message: q, history });
    b.textContent = r.reply; history.push({ role: 'user', content: q }, { role: 'assistant', content: r.reply });
    if (r.actions.length) { const a = document.createElement('div'); a.className = 'acts'; a.textContent = '⚙ Actions: ' + r.actions.join(', '); b.append(a); }
  } catch (e) { b.textContent = 'Sorry, the agent hit a problem: ' + e.message; }
  busy = false; $('#msgs').scrollTop = 1e9;
}
$('#send').onclick = () => { const v = $('#q').value.trim(); if (v) { $('#q').value = ''; ask(v); } };
$('#q').onkeydown = (e) => { if (e.key === 'Enter') $('#send').click(); };
$('#v-coach').onclick = (e) => { const b = e.target.closest('[data-q]'); if (b) ask(b.dataset.q); };

act('state');
