---
version: 1
slug: "src-components-screens-homedashboard-tsx"
primary_target: "src/components/screens/HomeDashboard.tsx"
related_targets: ["src/components/layout/AppShell.tsx","src/components/screens/WelcomeAuthScreen.tsx","src/components/ui/SkyHero.tsx"]
---

Scope: MindSpace app shell + Home (mobile-first), mode Operate. Welcome and all other screens inherit this world.
Audience/job: general public, phone in hand between things; capture in seconds, see today and progress at a glance.
Constraints: standard web controls; light + real dark mode; WCAG AA; owner's bar is Finch-level warmth (colour, depth, visuals, motion) without copying Finch; not childish; no sparkle icons.
Approved by owner 2026-11-20 ("Looks good") after replacing the earlier restrained Daily Outlook build, which the owner found plain.

## Direction contract
THESIS: A warm sanctuary for your day: a living sky that follows the time of day, holding your greeting and progress, refusing the flat white productivity dashboard.
OWN-WORLD: Warm ground #FAF6F1, plum ink #2B2340, action blue #3D63E8; life-area pairs tasks blue, health green, goals coral, mood lavender, learn yellow. Rounded 20-28px cards with soft shadows, chunky pressable buttons, Nunito 600-800, pill chips, rounded tab bar.
STORY: User sees the sky and greeting, captures in one card (with starter chips), reads coloured tiles and project bars, ticks focus tasks and feels them land.
FIRST VIEWPORT: Time-of-day sky card with date, greeting, items-left line and progress ring; capture card with starters, mic and Capture; tiles follow on mobile.
FORM: Owner-pinned reference (Finch-level warmth), evolved from Daily Outlook seed 6ad90318. Signature: SkyHero time-of-day scene; task tick fill + all-done celebration.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
