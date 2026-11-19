# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Mobile-first installable PWA; also used on desktop.

## Users

Currently one person (the owner) using it for their own life. Intended to grow into a product for the general public: anyone who wants to manage daily life, work, health, learning and personal goals in one place, without being a productivity-system enthusiast. Users capture on the go (phone, voice) and review on phone or laptop.

## Product Purpose

An AI-powered personal operating system. Users tell MindSpace, in plain words or voice, what happened, what they plan, what they want and what they finished. AI understands each capture, updates existing records (completes tasks, logs habits), organises new information, links activity to goals, and shows whether daily behaviour is moving the user towards what they actually want.

Success: the user stops deciding where information belongs, and can answer five questions at a glance: What am I doing? What do I want to achieve? Am I progressing? What is holding me back? What should I change next?

## Positioning

Capture once, understand continuously. One input replaces many module screens; AI does the filing, status updates and linking. Goal Alignment compares stated goals against recorded behaviour with visible evidence, rather than counting completed tasks.

## Operating Context

- Quick captures in spare moments (text, voice, links, images), often several unrelated thoughts at once.
- Glances at My Day / Home to decide what to focus on.
- Weekly and monthly reviews of goals; occasional SWOT self-assessment.
- Conversational questions to the AI Companion about the user's own records.

## Capabilities and Constraints

Existing (keep working): tasks with subtasks, projects with milestones, notes & ideas, journal, daily planner, daily and weekly reviews, global search (keyword + AI semantic), AI Companion, voice capture, offline drafts, light/dark theme, email + Google sign-in, Firestore cloud sync, optional Google Sheets backup, PWA install.

Planned (product spec, in slices): universal capture replacing Brain Dump / Journal modes; AI action engine (create, complete, progress, reschedule, cancel, link goal); Smart Auto-Complete with toast + Undo, and Approval Mode; one consolidated AI Review Inbox; habits, fitness, nutrition; Goals & Direction with Goal Alignment; Personal SWOT; Life Intelligence insights and scorecard; My Day; customisable Home; primary nav of Home, My Day, Goals, Tasks, Life Intelligence, AI Companion, with the rest under More.

Constraints: React 19 + Vite + Tailwind 4, Express server (server.ts) for Gemini calls, hosted on Vercel Hobby, Firestore free tier. Must stay compatible with Google AI Studio's applet layout. AI endpoints require Firebase sign-in.

## Brand Commitments

Current name "MindSpace"; the owner is open to a rename. Sunrise-over-horizon logo (2026-11).

Visual bar (owner, 2026-11-20): Finch-level warmth and craft. The owner found a restrained minimal look "plain" and asked for more colour, depth and richness, visuals and illustration, and motion and delight. Match that level of friendliness without copying Finch's mascot, art or layouts. Warm and friendly is wanted; childish or gamified-for-its-own-sake is still not.

## Evidence on Hand

No real users, testimonials, metrics or press exist. Do not fabricate any. Sample/demo data in `createSeedDatabase()` is illustrative only.

## Product Principles

1. Telling beats filing: the user says what happened; the app decides where it goes.
2. Fewer places to go: one capture, a few clear destinations; everything else one tap away under More.
3. Evidence over encouragement: every insight, score or alignment claim shows its data and time period, or says "Not enough data".
4. Quiet automation, always reversible: automatic changes are announced softly and can be undone.
5. Never shame: changing goals or missing habits is information, not failure.

## Accessibility & Inclusion

General public audience: WCAG 2.2 AA contrast and touch targets, full keyboard use, screen-reader labels, respects reduced motion, works one-handed on phones.
