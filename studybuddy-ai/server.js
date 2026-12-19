// Local dev server (same API as the Netlify function). Run: npm start
import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from './src/api.js';

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.post('/api', async (req, res) => {
  try { res.json(await handle(req.body)); }
  catch (e) { res.status(400).json({ error: e.message }); }
});
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`StudyBuddy AI running at http://localhost:${port}`));
