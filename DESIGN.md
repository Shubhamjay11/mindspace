---
name: MindSpace
description: A warm sanctuary for your day; say what's on your mind and see today at a glance.
colors:
  warm-ground: "#FAF6F1"
  surface: "#FFFFFF"
  oat-subtle: "#F4EEE7"
  oat-hairline: "#ECE3D9"
  plum-ink: "#2B2340"
  plum-ink-2: "#554C6B"
  plum-muted: "#736A86"
  action-blue: "#3D63E8"
  action-blue-hover: "#2F52D1"
  action-blue-soft: "#E7ECFF"
  action-blue-ink: "#2C47B3"
  area-tasks: "#3D63E8"
  area-tasks-soft: "#E7ECFF"
  area-tasks-ink: "#2C47B3"
  area-health: "#1F9D6C"
  area-health-soft: "#DDF5EA"
  area-health-ink: "#12704C"
  area-goals: "#E2583D"
  area-goals-soft: "#FFE7E0"
  area-goals-ink: "#A8361F"
  area-mood: "#7B5CE6"
  area-mood-soft: "#EEE8FF"
  area-mood-ink: "#5536B8"
  area-learn: "#C98A0E"
  area-learn-soft: "#FFF1D3"
  area-learn-ink: "#6E4A00"
  scale-cool: "#2FB380"
  scale-mild: "#F5B53D"
  scale-warm: "#E2583D"
  night-ground: "#16132A"
  night-surface: "#211D38"
typography:
  display:
    fontFamily: "Nunito Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "clamp(34px, 5vw, 48px)"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Nunito Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "clamp(28px, 4vw, 34px)"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Nunito Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "18px"
    fontWeight: 800
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  numeral:
    fontFamily: "Nunito Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "30px"
    fontWeight: 800
    lineHeight: 1
    fontFeature: "tnum"
  body:
    fontFamily: "Nunito Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.55
  body-sm:
    fontFamily: "Nunito Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.55
  label-lg:
    fontFamily: "Nunito Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 700
    lineHeight: 1.4
  label:
    fontFamily: "Nunito Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
  label-sm:
    fontFamily: "Nunito Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 800
    lineHeight: 1.3
rounded:
  control: "16px"
  tile: "20px"
  card: "24px"
  sky: "28px"
  pill: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  2xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.action-blue}"
    textColor: "{colors.surface}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 24px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.action-blue-hover}"
  chip-starter:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.plum-ink-2}"
    rounded: "{rounded.pill}"
    padding: "0 14px"
    height: "36px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "20px"
  tile-tasks:
    backgroundColor: "{colors.area-tasks-soft}"
    textColor: "{colors.area-tasks-ink}"
    rounded: "{rounded.tile}"
    padding: "16px"
  input-field:
    backgroundColor: "{colors.oat-subtle}"
    textColor: "{colors.plum-ink}"
    rounded: "{rounded.control}"
    padding: "12px 16px"
    height: "48px"
  nav-item-active:
    backgroundColor: "{colors.action-blue-soft}"
    textColor: "{colors.action-blue-ink}"
    rounded: "{rounded.control}"
    height: "42px"
---

# Design System: MindSpace

## Overview

**Creative North Star: "The Living Sky"**

MindSpace is a warm sanctuary for the day, not a productivity dashboard. Its signature is a sky card that follows the real time of day (peach morning, blue afternoon, lavender evening, indigo night) with a sun or crescent moon resting on layered hills; the greeting and today's progress sit inside it. Everything else lives on a warm oat ground in soft, deeply rounded white cards that float on plum-tinted shadows.

The world is friendly through colour, depth and motion rather than through decoration. Five life areas each own a strong/soft colour pair (tasks blue, health green, goals coral, mood lavender, learn yellow), and those pairs are the only source of colour beyond the single action blue. Type is one rounded humanist family, Nunito, set heavy (600 to 800) so the interface reads warm and confident at phone distance. Motion is small and earned: the sun rises once per session, a ticked task fills and slides away, and an all-done day gets one burst of area-coloured dots.

The bar is Finch-level warmth (from PRODUCT.md) without its mascot, art or layouts, and never childish. The restrained, flat, white "Daily Outlook" look this replaced was rejected by the owner as plain.

**Key Characteristics:**
- Time-of-day sky card as the first thing on Home and Welcome.
- Warm oat ground (never pure white or cool grey) under white cards with soft plum shadows.
- One action colour; five life-area colour pairs; no other hues.
- Nunito throughout, weights 600 to 800.
- Large radii (16 to 28px) and pills everywhere; no sharp corners.
- Light and real dark mode from the same tokens.

## Colors

A warm, saturated-but-soft palette: plum ink on oat paper, one friendly blue for action, and a five-colour family for the parts of a life.

### Primary
- **Action Blue** (action-blue): the one colour that means "do this": the Capture button, focus rings, caret, active nav. Hovers to **Action Blue Deep** (action-blue-hover). **Action Blue Soft** (action-blue-soft) is the active-nav and selected-option wash; **Action Blue Ink** (action-blue-ink) is text on that wash, text links, and the pressable edge under primary buttons.

### Secondary: Life-Area Pairs
Each area has three values: a strong colour for fills only (tick fill, celebration check and dots, active-mic fill, data marks), a soft tint for tile and chip grounds, and an ink for any text or icon on that tint.
- **Tasks Blue** (area-tasks / area-tasks-soft): tasks, "left today", project chips. Shares its value with Action Blue.
- **Health Green** (area-health / area-health-soft): done states, the tick fill, "picking up", the latest-activity strip.
- **Goals Coral** (area-goals / area-goals-soft): overdue, high priority, active microphone.
- **Mood Lavender** (area-mood / area-mood-soft): review inbox, voice button at rest, the "Worth a look" panel.
- **Learn Yellow** (area-learn / area-learn-soft): "slowing", the all-done celebration ground.

### Tertiary: Heat Scale
- **Cool / Mild / Warm** (scale-cool, scale-mild, scale-warm): activity intensity in data marks only (project outlook bars: one completion cool, two or more mild).

### Neutral
- **Warm Ground** (warm-ground): app canvas and sticky header ground.
- **Surface** (surface): cards, sidebar, tab bar, sheets.
- **Oat Subtle** (oat-subtle): input wells, inactive tiles, hover washes, empty bars.
- **Oat Hairline** (oat-hairline): dividers, chip outlines, sidebar and header rules.
- **Plum Ink / Ink 2 / Muted** (plum-ink, plum-ink-2, plum-muted): headings and body; secondary copy; meta and timestamps.
- **Night Ground / Night Surface** (night-ground, night-surface): dark-mode canvas and cards. Dark mode lifts every area colour to a lighter strong value and turns soft tints into 14-16% translucent washes (see sidecar).

The Tailwind zinc, orange, amber and emerald scales are re-tinted in `src/index.css` to plum, coral, yellow and green so legacy utilities land inside this palette; they are a compatibility layer, not new colours.

### Named Rules
**The One Action Rule.** Action Blue is the only colour that asks for a tap. Area colours describe what something is; they never style a primary call to action.

**The Five Lives Rule.** Any colour beyond ink, oat and action blue must be one of the five life-area pairs or the heat scale, used for the area it names. No new hues.

**The Legible Pair Rule.** Text and icons on an area soft tint use that area's ink (area-tasks-ink, area-health-ink, area-goals-ink, area-mood-ink, area-learn-ink), never the strong colour. The inks measure 5.3 to 7.1:1 on their tints in light mode, and dark mode has its own lighter inks. Strong area colours are for fills only.

## Typography

**Display Font:** Nunito Variable (with -apple-system, Segoe UI, sans-serif)
**Body Font:** Nunito Variable (same stack)

**Character:** One rounded humanist family carries everything; hierarchy comes from weight (600 body, 700 to 800 headings and numerals) and size, not from a second face. Headings get -0.01em tracking and balanced wrapping.

### Hierarchy
- **Display** (800, 34px to 48px, 1.05): the Welcome headline inside the sky; max 16ch.
- **Headline** (800, 28px to 34px, 1.1): the Home greeting inside the sky.
- **Title** (800, 18px): card and section titles ("What's on your mind?", "Today's focus").
- **Numeral** (800, 30px, 1, tabular): tile counts; the progress ring uses 22px.
- **Body** (600 to 700, 15 to 16px, ~1.55): task titles (700), capture text, sky sub-lines; Welcome lede at 17px, max 48ch.
- **Body small** (600, 15px): secondary copy, list rows, empty states.
- **Label** (600 to 800, 12 to 14px): text actions and tile labels (14px, 700), meta and helper text (13px, muted), chip and status-pill text (12px, 800).

### Named Rules
**The Heavy-Warm Rule.** Nothing interactive or titled drops below 600. Lighter weights read as the old, plain world.

**The Tabular Count Rule.** Every count, date range and timestamp uses tabular numerals.

## Layout

Mobile-first. Content sits in a centred column (max 1024px) with 16px side padding on phones and 32px from 768px. Vertical rhythm between Home blocks is 24px on phones and 32px on desktop; card padding is 20px (16px for the capture card on phones); tile grids use 12px gaps.

From 1024px, Home becomes a 12-column grid: the capture card, latest-activity strip, today's focus and "Worth a look" stack in columns 1 to 7; the tiles and project outlook stack in columns 8 to 12. On phones the order is sky, capture, tiles, then the rest. Welcome uses the same 7/5 split with the setup card on the right.

Shell: from 768px, a 240px white sidebar (collapsible to 72px) with a sticky 56px header on the warm ground; under 768px, a 52px header, a fixed rounded tab bar with five slots (Home, My Day, Goals, Tasks, More), and a floating capture button above it on every screen except Home and Capture. Main content reserves 112px bottom padding on phones for the tab bar.

## Elevation & Depth

Depth is real and soft: rounded surfaces lift off the warm ground on long, low-opacity shadows tinted with plum ink (pure black in dark mode). Shadows are ambient, not structural; borders are reserved for hairline dividers and outlined chips.

### Shadow Vocabulary
- **Card** (`--shadow-card`): every resting card.
- **Lift** (`--shadow-lift`): the sky card at rest, and tiles on pointer hover (with a 2px rise).
- **Tab bar** (upward plum shadow): separates the mobile tab bar from content.
- **Floating capture** (plum, 26% at 6px/16px): the phone capture button above the tab bar.
- **Pressable edge** (`0 3px 0 var(--accent-ink)`): the tonal lip under primary buttons that collapses on press.

### Named Rules
**The Plum Shadow Rule.** Light-mode shadows are tinted rgba(43,35,64,...), never neutral grey or navy, so depth stays warm.

**The Earned Lift Rule.** Hover lift is only for tappable tiles and only on fine pointers; touch devices get no hover state.

## Shapes

Everything is rounded and soft. Radii step up with the size of the object: 16px for controls, inputs, nav items and inner panels; 20px for tiles and More-sheet tiles; 24px for cards, the tab bar top and the "Worth a look" panel; 28px for the sky card. Chips, status pills, the voice button, the floating capture button, tick circles, progress-bar segments and the progress ring's cap are full pills or circles. The logo mark is a plum rounded square (radius 116 on 512) holding a half-sun over two rounded note lines.

## Components

### Buttons
Chunky, pressable, and friendly.
- **Shape:** gently rounded rectangle (16px), 48px tall (46px in the sidebar, 52px on Welcome).
- **Primary:** Action Blue fill, white 15 to 16px extra-bold text, 24px side padding, with the pressable edge beneath.
- **Hover / Active:** hover deepens to Action Blue Deep; on press the button drops 2px and the edge disappears (150ms). Disabled drops to 40% opacity.
- **Round icon button:** 48px circle on an area soft tint (voice: Mood Lavender soft, turning solid Goals Coral while listening).
- **Text action:** Action Blue Ink, bold, underline on hover ("All tasks", "Undo", "Start one").

### Chips
- **Starter chips:** 36px pills, hairline outline, Ink 2 text at 600; hover turns outline Action Blue and text Action Blue Ink.
- **Status pills:** 12px extra-bold area-ink text on the area soft tint ("Picking up" health, "Steady" tasks, "Slowing" learn, "High" goals; "Not enough data" on Oat Subtle with muted text).

### Cards / Containers
- **Corner Style:** 24px.
- **Background:** Surface; tinted panels ("Worth a look") use an area soft tint with 70% surface inner rows at 16px radius.
- **Shadow Strategy:** Card shadow at rest (see Elevation).
- **Border:** none.
- **Internal Padding:** 20px.

### Tiles
Four 2-up tiles (Left today, Done, Overdue, To review), each on its area soft tint at 20px radius and 16px padding: icon, 30px extra-bold count and 14px bold label all in the area ink (The Legible Pair Rule). They lift on hover.

- Dark mode: text on the action blue is deep plum #16132A (6.7:1), never white (2.7:1). Enforced globally for `.bg-accent.text-white` in index.css.

### Inputs / Fields
- **Style:** Oat Subtle well, no visible border, 16px radius, 48px minimum height, 16px text.
- **Focus:** a 2px Action Blue ring at 40% (capture) or the border turning Action Blue (Welcome fields); caret is Action Blue.
- **Error:** red helper text below the field with aria-describedby.

### Navigation
- **Sidebar:** 42px rows, 16px radius, 15px semibold Ink 2; active row Action Blue Soft with Action Blue Ink extra-bold text. Group headings 13px extra-bold muted.
- **Mobile tab bar:** white, 24px top corners, 66px tall; the active icon sits in a 32 by 56px Action Blue Soft pill with an extra-bold label.
- **More sheet:** a bottom sheet of 3-up 80px tiles on Oat Subtle at 20px radius; the active tile takes the Action Blue wash.

### Screen Header (every non-Home screen)
`src/components/ui/ScreenHeader.tsx`, rendered by the router above each screen. A 28px-radius band in the screen's life-area soft tint (Tasks and Planner: tasks; Projects: goals; Notes & Ideas: learn; Journal and Companion: mood; Capture and reviews: health; Search, Settings and App map: neutral), two soft circles in the strong area colour at 10-14% opacity, a white 48px icon tile with the area ink, an 800-weight 24-28px title, a 15px one-line purpose, and the date or week number in area ink where the screen is about a day or a week. The band carries the screen title, so screens do not repeat it and the top bar shows only the logo (mobile) and tools.

### Sky Hero (signature)
A 28px-radius card with the Lift shadow. A vertical sky gradient per time slot (morning 05:00 to 11:00, afternoon to 17:00, evening to 20:00, night otherwise), three layered hill paths across the bottom 46%, and a 56px orb on the horizon (a haloed sun by day; a mask-cut crescent and small stars at night). Morning, afternoon and evening set Plum Ink text; night sets white. The orb rises 26px over 900ms with the strong ease-out on the first Home visit of a session only. On Welcome it is pinned to morning with the sun in the top corner.

### Progress Ring
An 84px ring inside the sky: 8px stroke, round cap, track at 12% ink (22% white on dark skies), with the done count at 22px extra-bold over "of N". The arc animates over 500ms.

### Task Tick
A 26px circle with a 2.5px border that fills Health Green while the check scales from 0.6 to 1 (160ms); after 380ms the row fades to 45% and slides 4px right before it leaves. When the last focus task is done, a Learn Yellow panel pops in (400ms from 0.95 scale) with five area-coloured dots bursting outward from a yellow check. Reduced motion swaps every movement for a 300ms fade and removes the burst.

## Do's and Don'ts

### Do:
- **Do** open Home with the Sky Hero, and let it carry the greeting, the items-left line and the progress ring.
- **Do** put content in white cards (24px radius, Card shadow) on the warm ground.
- **Do** give each life area its own colour pair and use it for that area every time.
- **Do** keep primary buttons Action Blue with the pressable edge and the 2px press-down.
- **Do** use the strong ease-out (`cubic-bezier(0.23, 1, 0.32, 1)`) at 150 to 200ms for state changes, and give every animation a reduced-motion fallback.
- **Do** keep tap targets at 44px or larger and the 2px Action Blue focus ring.

### Don't:
- **Don't** go back to the flat white productivity dashboard: no borderless grey-on-white lists as a screen's main surface.
- **Don't** introduce a second action colour, or hues outside the life-area pairs and heat scale.
- **Don't** set text or icons in a strong area colour on its own soft tint; use the area ink.
- **Don't** use sharp or small (8px or less) corners on new surfaces.
- **Don't** add sparkle icons, a mascot, or game-like reward chrome; warmth comes from colour, the sky and small motion.
- **Don't** use neutral grey or navy shadows in light mode.
- **Don't** replay the sunrise on every visit; it plays once per session.
