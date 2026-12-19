// In-memory state for one request. The browser keeps the real copy (localStorage)
// and sends it with every call, so the app works on serverless hosting like Netlify.
export const DEF = () => ({ subjects: [], tasks: [], settings: { hours: 4, session: 50, brk: 10, pref: 'morning' } });
export const db = { data: DEF() };
export const save = () => {};
