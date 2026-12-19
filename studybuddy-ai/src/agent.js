// The AI agent: Claude + tools, run in a loop until it finishes (observe -> decide -> act -> respond).
import Anthropic from '@anthropic-ai/sdk';
import * as E from './engine.js';

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
let client;

const SYS = () => `You are StudyPilot, an autonomous study-planning agent inside a study planner app. Today is ${E.T()}.
You have tools to read the student's data and change their plan. Always call get_overview first.
Act instead of only advising: if sessions were missed, scores are reported, available time changes or subjects are added, use the tools (and replan).
Base advice on priority, days left, scores and syllabus coverage. Be concise (under 170 words), warm and concrete (minutes, topics, order). Use short bullets.
End with one line on what you changed, if anything. Never invent data.`;

const obj = (properties = {}, required = []) => ({ type: 'object', properties, required });
const TOOLS = [
  { name: 'get_overview', description: 'Subjects (priority, days left, scores), settings, today\'s sessions and progress stats. Call first.', input_schema: obj() },
  { name: 'get_schedule', description: 'Upcoming sessions for the next N days.', input_schema: obj({ days: { type: 'number' } }) },
  { name: 'add_subject', description: 'Add a subject and replan.', input_schema: obj({ name: { type: 'string' }, examDate: { type: 'string', description: 'YYYY-MM-DD' }, difficulty: { type: 'number' }, importance: { type: 'number' }, coveredPct: { type: 'number' }, topics: { type: 'array', items: { type: 'string' } } }, ['name', 'examDate']) },
  { name: 'record_score', description: 'Record a test score (0-100) for a topic of a subject, then replan.', input_schema: obj({ subject: { type: 'string' }, topic: { type: 'string' }, score: { type: 'number' } }, ['subject', 'topic', 'score']) },
  { name: 'update_settings', description: 'Change hours per day, session minutes, break minutes or preferred time (morning|afternoon|evening), then replan.', input_schema: obj({ hours: { type: 'number' }, session: { type: 'number' }, breakMin: { type: 'number' }, preferred: { type: 'string' } }) },
  { name: 'mark_session', description: 'Mark a session done, skipped or pending by id.', input_schema: obj({ id: { type: 'string' }, status: { type: 'string', enum: ['done', 'skipped', 'pending'] } }, ['id', 'status']) },
  { name: 'replan', description: 'Regenerate the timetable from today. Keeps finished sessions and boosts subjects with missed sessions.', input_schema: obj() },
];

const RUN = {
  get_overview: () => E.overview(),
  get_schedule: (a) => E.schedule(a.days),
  add_subject: (a) => { E.addSubject({ name: a.name, exam: a.examDate, diff: a.difficulty, imp: a.importance, cov: a.coveredPct, topics: a.topics }); return { ok: true, sessions: E.plan() }; },
  record_score: (a) => { E.addScore(a.subject, a.topic, a.score); return { ok: true, sessions: E.plan() }; },
  update_settings: (a) => { const s = E.updateSettings({ hours: a.hours, session: a.session, brk: a.breakMin, pref: a.preferred }); E.plan(); return s; },
  mark_session: (a) => { E.setTask(a.id, a.status); return { ok: true }; },
  replan: () => ({ sessionsScheduled: E.plan() }),
};
const READ = new Set(['get_overview', 'get_schedule']);

export async function chat(message, history = []) {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY is missing. Copy .env.example to .env and add your key.');
  client ??= new Anthropic();
  const past = history.slice(-10).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: String(m.content) }));
  while (past.length && past[0].role !== 'user') past.shift();
  const messages = [...past, { role: 'user', content: String(message) }];
  const actions = [];

  for (let step = 0; step < 8; step++) {
    const res = await client.messages.create({ model: MODEL, max_tokens: 1024, system: SYS(), tools: TOOLS, messages });
    messages.push({ role: 'assistant', content: res.content });
    if (res.stop_reason !== 'tool_use') {
      return { reply: res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n'), actions: [...new Set(actions)] };
    }
    const results = [];
    for (const b of res.content.filter((c) => c.type === 'tool_use')) {
      let out, isError = false;
      try { out = RUN[b.name](b.input || {}); if (!READ.has(b.name)) actions.push(b.name); }
      catch (e) { out = e.message; isError = true; }
      results.push({ type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(out), is_error: isError });
    }
    messages.push({ role: 'user', content: results });
  }
  return { reply: 'I reached my step limit. Please try again.', actions };
}
