// One dispatcher used by both the Netlify function and the local Express server.
import * as E from './engine.js';
import { db, DEF } from './store.js';
import { chat } from './agent.js';

export async function handle({ action, args = {}, state, today }) {
  db.data = state && Array.isArray(state.subjects) && Array.isArray(state.tasks) ? state : DEF();
  if (!db.data.settings) db.data.settings = DEF().settings;
  E.setToday(today);
  let extra = {};
  switch (action) {
    case 'state': break;
    case 'addSubject': E.addSubject(args); E.plan(); break;
    case 'deleteSubject': E.deleteSubject(args.id); E.plan(); break;
    case 'addScore': E.addScore(args.subject, args.topic || 'General', args.score); E.plan(); break;
    case 'settings': E.updateSettings(args); E.plan(); break;
    case 'plan': E.plan(); break;
    case 'task': E.setTask(args.id, args.status); break;
    case 'demo': E.demo(); break;
    case 'reset': E.reset(); break;
    case 'chat':
      if (!args.message) throw new Error('Message is required');
      extra = await chat(args.message, args.history);
      break;
    default: throw new Error('Unknown action');
  }
  return { raw: db.data, view: E.view(), ...extra };
}
