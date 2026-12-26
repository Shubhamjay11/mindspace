<div align="center">

<img src="public/icon.svg" width="88" height="88" alt="MindSpace logo: a sunrise over the horizon">

# MindSpace

**Say it once. MindSpace sorts it and remembers it.**

One box for everything on your mind. AI suggests where each thought belongs, and nothing is filed until you approve it.

![React 19](https://img.shields.io/badge/React-19-149eca)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-f5820d)
![PWA](https://img.shields.io/badge/PWA-installable-5a0fc8)

[Features](#features) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Self-hosting](#self-hosting) · [Contributing](#contributing)

</div>

![MindSpace home screen with the capture box, today's progress and habits](docs/screenshots/home.png)

## Why MindSpace

Thoughts end up scattered across notes apps, messages to yourself and sticky notes. Most productivity apps ask you to build a system before they help.

MindSpace works the other way round. You type or say something like:

> Finished the login page. Remind me to call the bank tomorrow. Idea: a weekly email digest.

It suggests three things: complete the existing login task, add a reminder for tomorrow, and save an idea. You approve, edit, discard, or tell the AI what to change.

**What makes it different**

- **It updates what you already have.** "I finished X" suggests completing the real task instead of making a duplicate.
- **You stay in charge.** The AI suggests and you decide.
- **It remembers.** Ask "What did I do between 1 and 15 November?" and get an answer from your own records, with the items it used.

## Features

| Area | What you can do |
|---|---|
| **Capture** | Type or speak several thoughts at once. Your original words are saved before any AI runs. |
| **Tasks** | Due dates, priorities, subtasks and reminders, in list, Kanban or calendar view. |
| **Work log** | Log work by day with `#tags`, steps and blockers. Switch between list, board and week views, and copy a ready-made standup. |
| **Notes and ideas** | Keep notes, and expand an idea into questions and starter tasks. |
| **Diary** | Add quick lines through the day, and let AI turn them into a diary page. |
| **Goals and habits** | Link projects and habits to a goal and see whether it is on track. |
| **Projects** | Group tasks, notes, ideas, links and milestones. |
| **Day Report** | An end-of-day summary: what went well, what to improve and where each goal stands. |
| **Ask** | Ask questions about your own records, including date ranges. It is read-only. |

It also installs on phone and desktop, syncs across devices, works in light and dark mode, and can back up to Google Sheets.

<table>
  <tr>
    <td width="70%"><img src="docs/screenshots/work.png" alt="Work log with today's tasks, a blocked item and tags"></td>
    <td width="30%" rowspan="2"><img src="docs/screenshots/home-mobile.png" alt="MindSpace home screen on a phone"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/goals.png" alt="Goals with progress bars and linked projects and habits"></td>
  </tr>
</table>

<sub>Screenshots use the built-in example data.</sub>

## Quick start

You need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
git clone https://github.com/Shubhamjay11/mindspace.git
cd mindspace
npm install
npm run dev
```

Open http://localhost:3000 and choose **Look around first, without an account**. You get example data stored only in your browser, with no keys needed.

AI features and sync need a signed-in, verified account. To use those in your own copy, follow [Self-hosting](#self-hosting).

## How it works

```mermaid
flowchart LR
  A[You type or speak] --> B[Original words saved]
  B --> C[Express API checks your sign-in]
  C --> D[AI suggests items]
  D --> E{You review}
  E -->|Approve or edit| F[(Your records)]
  E -->|Ask for a rewrite| C
  E -->|Discard| G[Nothing filed]
  F --> H[Day Report and Ask]
```

| Part | Built with |
|---|---|
| App | React 19, TypeScript, Vite, Tailwind CSS 4, Motion |
| API | Express, as a normal server or a Vercel function |
| AI | Google Gemini, with an optional backup provider when Gemini fails |
| Sign-in and data | Firebase Authentication and Cloud Firestore with offline storage |

<details>
<summary><strong>Project layout</strong></summary>

```text
server.ts                Express server and all AI endpoints
api/index.ts             Vercel entry that reuses server.ts
firestore.rules          Database security rules
src/
  components/screens/    One file per screen
  context/AppContext.tsx App state and actions
  services/              AI calls, sign-in, sync and storage
  hooks/                 Voice, reminders, install and online status
  utils/                 Dates, goal progress and work log logic
  sw.ts                  Service worker for offline use
scripts/                 Small runnable checks
```

[PRODUCT.md](PRODUCT.md) covers product decisions, and [DESIGN.md](DESIGN.md) covers the visual system.

</details>

## Self-hosting

### 1. Create your Firebase project

The committed `firebase-applet-config.json` points to the maintainer's project, so use your own:

1. Create a project in the [Firebase console](https://console.firebase.google.com) and add a web app.
2. Turn on **Email/Password** and **Google** under Authentication.
3. Create a Firestore database.
4. Put your web app's values in `firebase-applet-config.json`.
5. Publish the security rules:

```bash
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules --project YOUR_PROJECT_ID
```

### 2. Add your keys

Copy `.env.example` to `.env` and fill in what you need. Never commit `.env`.

| Variable | Needed? | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | For AI features | Key from [Google AI Studio](https://aistudio.google.com/apikey) |
| `ALLOWED_EMAILS` | Strongly recommended | Comma-separated emails allowed to use the API. If empty, any verified account can use your AI quota. |
| `EXPLABS_API_KEY` | Optional | Backup AI provider, used when Gemini fails |
| `EXPLABS_MODEL` | Optional | Backup model name |
| `APP_URL` | Optional | Set automatically by Google AI Studio |

### 3. Deploy to Vercel

Import the repository in Vercel and add the same variables under **Environment Variables**. The included `vercel.json` handles the build and routes. Then add your Vercel domain under **Authentication → Settings → Authorized domains** in Firebase.

## Privacy and security

- Firestore rules deny access by default, and each verified user can reach only their own records.
- AI keys stay on the server. Every AI endpoint requires a verified sign-in.
- When you use an AI feature, the text and related records it needs go to Google Gemini, or to the backup provider if you set one up.
- The Firebase web key in this repository identifies the project and is [not a secret](https://firebase.google.com/docs/projects/api-keys). Access is controlled by sign-in and the security rules.

Found a security problem? Please don't post the details in a public issue. Open one asking for a private contact instead.

## Development

| Command | What it does |
|---|---|
| `npm run dev` | Start the app and API on port 3000 |
| `npm run build` | Build for production |
| `npm run lint` | Check types |
| `npx tsx scripts/check-cloud-store.ts` | Check sync logic |
| `npx tsx scripts/check-insights.ts` | Check goal and habit progress |
| `npx tsx scripts/work.check.ts` | Check the work log and standup |
| `npx tsx firestore.rules.test.ts` | Check that the core collections have security rules |

## Project status

MindSpace is early and actively developed. Known limits:

- Reminders only fire while the app is open or in the background, not when it is fully closed.
- There is no per-user limit on AI use yet, so set `ALLOWED_EMAILS` on your own deployment.
- Voice input depends on your browser's speech recognition support.

Ideas for later: push reminders, sharing to MindSpace from other apps, and habit reminders.

## Contributing

Bug reports, ideas and pull requests are welcome.

1. [Open an issue](https://github.com/Shubhamjay11/mindspace/issues) first for anything larger than a small fix.
2. Fork the repository and create a branch.
3. Run `npm run lint` and the checks above.
4. Open a pull request that explains what changed and why.

Please keep to the core idea: capture, sort, ask, with the user approving every AI suggestion.

## License

[MIT](LICENSE)
