# 📚 StudyBuddy AI – AI-Powered Study Planner

A smart study planner with an **autonomous AI agent** (Claude + tool use). The agent reads your data, decides what to change, and updates your timetable by itself.

## Features (project objectives)
1. **Personalized scheduling** – timetable from subjects, exam dates, daily hours, session/break length and preferred study time.
2. **Smart prioritization** – priority score from difficulty, importance, syllabus coverage, test scores and exam proximity.
3. **Performance analysis** – per-subject scores and a "needs attention" list of weak topics.
4. **Adaptive planning** – replanning keeps finished work, flags missed sessions and boosts neglected subjects.
5. **Time management** – study sessions with built-in breaks spread across subjects.
6. **Progress tracking** – dashboard stats and a weekly planned-vs-completed chart.
7. **AI recommendations** – rule-based tips plus a Claude-powered agent for reviews and advice.

## The AI agent
`src/agent.js` runs a tool-use loop (observe → decide → act → respond). Tools: `get_overview`, `get_schedule`, `add_subject`, `record_score`, `update_settings`, `mark_session`, `replan`.
Try: *"I scored 45 on Optics in Physics"* or *"I only have 2 hours a day this week"* and watch the plan change.

## Project structure
```
studybuddy-ai/
├── server.js          # local dev server
├── netlify/functions/api.mjs   # serverless API for Netlify
├── netlify.toml
├── src/
│   ├── engine.js      # prioritisation, scheduler, analytics
│   ├── agent.js       # Claude agent with tools
│   ├── api.js         # action dispatcher (shared by Netlify + local)
│   └── store.js       # in-memory state per request
├── public/            # frontend (index.html, style.css, app.js)
├── .env.example
└── package.json
```

## Setup
Requires **Node.js 18+** and an Anthropic API key ([console.anthropic.com](https://console.anthropic.com/)).

```bash
git clone <your-repo-url>
cd studybuddy-ai
npm install
cp .env.example .env        # Windows: copy .env.example .env
# edit .env and set ANTHROPIC_API_KEY
npm start
```
Open http://localhost:3000, click **Load demo data**, then open the **AI Agent** tab.

## Build it from scratch (what was run)
```bash
mkdir studybuddy-ai && cd studybuddy-ai
npm init -y
npm install express @anthropic-ai/sdk dotenv
mkdir src public data
```

## Deploy to Netlify
1. Push this repo to GitHub.
2. Netlify > **Add new project** > **Import an existing project** > pick the repo. Settings are read from `netlify.toml` (publish `public`, functions `netlify/functions`), so leave the build command empty.
3. **Project configuration > Environment variables**: add `ANTHROPIC_API_KEY` (optional `ANTHROPIC_MODEL`).
4. Deploy. If you added the variable after the first deploy, trigger a new deploy.

CLI alternative: `npx netlify-cli login`, `npx netlify-cli init`, `npx netlify-cli deploy --prod`.
Test Netlify locally with `npx netlify-cli dev`.

## Notes
- Each browser keeps its own data (localStorage) and sends it with every request, so there is no database and no login. Clearing site data erases your plan.
- Never commit `.env` (it is in `.gitignore`).
- Without an API key everything works except the AI agent tab.
