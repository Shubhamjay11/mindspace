# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Mobile-first installable PWA; also used on desktop.

## Users

Today: one person (the owner) using it for their own life. First public audience: busy people whose thoughts are scattered across notes apps, messages to themselves, sticky notes and memory, and who gave up on productivity apps because of the setup. They capture on the go (phone, voice) and look back on phone or laptop.

Not for (for now): teams, Notion power users, people who enjoy building their own systems.

## Product Purpose

**Say it once. MindSpace sorts it and remembers it.**

The user types or speaks anything into one box. AI suggests what it is (task, reminder, note, idea, journal entry, goal, habit tick, or "mark this existing task done"). The user approves, edits, or asks the AI to rewrite; nothing is saved to their records without approval. Later the user can ask questions about their own past ("What did I do between 1 and 15 Nov?").

Every evening a Day Report tells the user what went well, what to improve and where they stand on their goals.

Success: the user stops deciding where things belong, never loses a thought, can answer "what did I do / what's left" in seconds, and knows each day where they stand.

## Positioning

Category: an AI notes and to-do app, "one inbox for everything on your mind". Not a "personal operating system" or "productivity OS".

Differentiators:
1. Updates what you already have: "I finished X" proposes completing the real task instead of creating a duplicate.
2. You stay in charge: AI suggests, you approve. Nothing changes silently.
3. It remembers: Ask answers time-range questions from your own records, showing the items it used.

## v1 Scope (decided 2026-11-21)

1. **Capture**: one box (Home + floating button), text and voice. Raw words saved first. AI turns them into suggestion cards with Approve, Edit, Rewrite (tell the AI what to change), Discard, and Approve all. Suggestion kinds: task, reminder, note, idea, journal entry, new goal, habit tick, and "complete this existing task" (from "I finished X"). Pending suggestions wait behind a Review badge on Home.
2. **Destinations**: Tasks (due date, priority, subtasks; List with Kanban/Calendar as a toggle), Reminders (must actually notify on the phone), Notes & Ideas (one screen), Journal (mood is a tag), Projects (simple task groups, optionally linked to a goal), Goals (name, optional target date, linked projects/habits, progress from linked tasks done and habit consistency), Habits (name, daily or N times a week, tick, streak). No calorie counts, workout details, habit reminders or goal scores.
3. **Home**: capture, Review badge, today (tasks, habits to tick, finished, timeline), and the **Day Report**. My Day and the Daily Planner fold into it. The Day Report is written once a day after the user's chosen time (default 21:00), or on next open if missed: one line on where you stand, 2–3 things done well, 2–3 to improve, and each goal as on track / behind / no activity. It uses only the user's own data, names the item behind every point, gives no scores and never nags. Past reports are kept and readable, and Ask can use them.
4. **Ask**: replaces Search, AI Companion and the weekly review screen. Keyword and meaning search, plus questions over a date range. Answers only from the user's data and shows its sources. Never changes data; any proposed action goes through the same approval cards.
5. **Basics (built)**: email + Google sign-in, Firestore sync, offline drafts, PWA install, light/dark, optional Google Sheets backup, AI limited to signed-in users.

Navigation: Home · Tasks · Notes · Journal · Ask, with Goals, Habits, Projects and Settings under More.

Removed for now: SWOT, meals/calories, workouts, mood tracker, Life Scorecard, Insights page, Goal Alignment page (the Day Report covers it), Daily Planner, daily review, weekly review screen, separate Search and Companion screens, "Coming soon" pages.

Later (v2, only if real use asks for it): share-to-MindSpace from other apps, habit reminders.

## Operating Context

- Quick captures in spare moments, often several unrelated thoughts at once.
- A batch of suggestions to approve in a few taps.
- Glances at Home to decide what to focus on.
- Questions about the past: standups, weekly reports, appraisals, "where was that note?".

## Capabilities and Constraints

Constraints: React 19 + Vite + Tailwind 4, Express server (server.ts) for Gemini calls, hosted on Vercel Hobby, Firestore free tier. Must stay compatible with Google AI Studio's applet layout. AI endpoints require Firebase sign-in.

## Brand Commitments

Current name "MindSpace". The name is generic and used by several meditation apps; the owner is open to a rename, to decide before any public launch. Sunrise-over-horizon logo (2026-11).

Visual bar (owner, 2026-11-20): Finch-level warmth and craft. More colour, depth, illustration, motion and delight than a plain minimal look. Match that friendliness without copying Finch's mascot, art or layouts. Warm and friendly, not childish or gamified for its own sake.

## Evidence on Hand

No real users, testimonials, metrics or press exist. Do not fabricate any, and make no outcome claims (e.g. "saves 2 hours a day"). Sample/demo data in `createSeedDatabase()` is illustrative only.

## Product Principles

1. Telling beats filing: the user says it; the app suggests where it goes.
2. You decide: AI proposes, the user approves, edits or asks for a rewrite. Nothing changes silently.
3. Fewer places to go: one capture box, a few clear destinations, one place to ask.
4. Approving must be faster than filing by hand: batch cards, Approve all, sensible defaults.
5. Answers show their evidence: Ask cites the items and dates it used, or says it found nothing.
6. Never shame: missed tasks are information, not failure.

## Accessibility & Inclusion

General public audience: WCAG 2.2 AA contrast and touch targets, full keyboard use, screen-reader labels, respects reduced motion, works one-handed on phones.
