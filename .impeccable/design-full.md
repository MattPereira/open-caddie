---
name: Open Caddie
description: A golf score keeper for clubs, matches and tournaments, built for a phone on the course.
colors:
  fairway-green: "oklch(0.508 0.118 165.612)"
  fairway-green-ink: "oklch(0.979 0.021 166.113)"
  fairway-green-bright: "oklch(0.596 0.145 163.225)"
  fairway-green-night: "oklch(0.432 0.095 166.913)"
  greenie-green: "oklch(0.627 0.194 149.214)"
  greenie-green-night: "oklch(0.792 0.209 151.711)"
  scorecard-white: "oklch(1 0 0)"
  clubhouse-ink: "oklch(0.147 0.004 49.3)"
  caddie-bag-taupe: "oklch(0.96 0.002 17.2)"
  pencil-taupe: "oklch(0.547 0.021 43.1)"
  card-line-taupe: "oklch(0.922 0.005 34.3)"
  focus-taupe: "oklch(0.714 0.014 41.2)"
  sidebar-linen: "oklch(0.986 0.002 67.8)"
  hazard-red: "oklch(0.577 0.245 27.325)"
  bunker-amber-bg: "oklch(0.987 0.022 95.277)"
  bunker-amber-ink: "oklch(0.414 0.112 45.904)"
  bunker-amber-night-bg: "oklch(0.279 0.077 45.635)"
  bunker-amber-night-ink: "oklch(0.987 0.022 95.277)"
  night-card: "oklch(0.214 0.009 43.1)"
  night-muted: "oklch(0.268 0.011 36.5)"
typography:
  brand:
    fontFamily: "Damion, cursive"
    fontSize: "1.625rem"
    fontWeight: 400
    lineHeight: 1.2
  display:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 500
    lineHeight: 1.1
  headline:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: "0em"
  title:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: 1.375
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  label:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.33
  numeric:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.43
    fontFeature: '"tnum" 1'
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "14px"
  2xl: "18px"
  pill: "26px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.fairway-green}"
    textColor: "{colors.fairway-green-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0 10px"
    height: "32px"
  button-primary-xl:
    backgroundColor: "{colors.fairway-green}"
    textColor: "{colors.fairway-green-ink}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "48px"
  button-outline:
    backgroundColor: "{colors.scorecard-white}"
    textColor: "{colors.clubhouse-ink}"
    rounded: "{rounded.lg}"
    padding: "0 10px"
    height: "32px"
  button-outline-hover:
    backgroundColor: "{colors.caddie-bag-taupe}"
  button-ghost-hover:
    backgroundColor: "{colors.caddie-bag-taupe}"
    textColor: "{colors.clubhouse-ink}"
  button-destructive:
    textColor: "{colors.hazard-red}"
    rounded: "{rounded.lg}"
    height: "32px"
  input:
    backgroundColor: "{colors.scorecard-white}"
    textColor: "{colors.clubhouse-ink}"
    rounded: "{rounded.lg}"
    padding: "4px 10px"
    height: "32px"
  card:
    backgroundColor: "{colors.scorecard-white}"
    textColor: "{colors.clubhouse-ink}"
    rounded: "{rounded.xl}"
    padding: "16px"
  badge:
    backgroundColor: "{colors.fairway-green}"
    textColor: "{colors.fairway-green-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
    height: "20px"
  badge-outline:
    textColor: "{colors.clubhouse-ink}"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
    height: "20px"
  stat-tile:
    backgroundColor: "{colors.caddie-bag-taupe}"
    rounded: "{rounded.lg}"
    padding: "4px 8px"
  course-hero:
    rounded: "{rounded.xl}"
    textColor: "{colors.scorecard-white}"
    typography: "{typography.display}"
---

# Design System: Open Caddie

## Overview

**Creative North Star: "The Clubhouse Scorecard"**

Open Caddie is the paper scorecard and the clubhouse board, carried onto a phone. The interface is calm, precise and outdoorsy. Warm taupe grays and white surfaces give the numbers room. One Fairway Green accent marks what you can act on. Real course photography supplies the outdoors, so the chrome doesn't have to. Every screen should read cleanly in a cart at midday and feel familiar to anyone who has ever penciled a 5 into a box.

Density follows the task. Scoring tables are tight and fixed-width, like a real card. Lists and setup flows breathe at a 16–24px rhythm inside a single column no wider than 896px. Personality shows up in two places only: the Damion script wordmark, and the scorecard's own notation, with circles for under par and squares for over. Everything else is quiet shadcn craft on a warm base.

**Key Characteristics:**

- Warm taupe neutrals with a single green accent (Fairway Green)
- Geist for all UI; Damion script reserved for the "Open Caddie" wordmark
- Tabular numerals everywhere a score, total, index or point appears
- Flat surfaces with hairline rings; depth comes from tone, not shadow
- Course photography as the only large imagery, under a dark scrim
- Mobile-first single column; tables scroll horizontally rather than reflow
- Full light and dark themes driven by the same token names

## Colors

A warm, low-chroma taupe neutral system with one confident green, plus red and amber for states. The warmth comes from hue angles around 35–50 on otherwise gray values.

### Primary

- **Fairway Green** (fairway-green): primary buttons, default badges, links, selected states. It is the only saturated color at rest on most screens.
- **Fairway Green Ink** (fairway-green-ink): text and icons on Fairway Green. A near-white with a faint green tint.
- **Fairway Green Bright** (fairway-green-bright): the sidebar's primary in light mode, a slightly lighter, more saturated step.
- **Fairway Green Night** (fairway-green-night): the primary in the dark theme. It is deeper and less saturated, so it doesn't glow on near-black.

### Secondary

- **Greenie Green** (greenie-green, the `--success` token; greenie-green-night in the dark theme): marks Greenie holes in scorecard headers and the winning side in winner and four-ball views, as `text-success`. It is a semantic "good result" signal, not a second brand color. `--success-foreground` is the ink for text on a Greenie Green fill.

### Neutral

- **Scorecard White** (scorecard-white): page, card and popover background in light mode.
- **Clubhouse Ink** (clubhouse-ink): body text, and the dark-theme page background. A warm near-black, not pure black.
- **Caddie Bag Taupe** (caddie-bag-taupe): muted surfaces, accent/hover fills, secondary buttons and count badges, stat tiles, and the tab track.
- **Pencil Taupe** (pencil-taupe): secondary text such as descriptions, labels, the Hcp column and placeholders.
- **Card Line Taupe** (card-line-taupe): borders, input strokes, table rules.
- **Focus Taupe** (focus-taupe): focus rings, used at 50% alpha.
- **Sidebar Linen** (sidebar-linen): the sidebar surface; also dark-theme foreground text.
- **Night Card / Night Muted** (night-card, night-muted): dark-theme card and muted surfaces; Night Muted also fills dark-theme secondary buttons and count badges. Dark-theme borders are white at 10%, inputs white at 15%.

### States

- **Hazard Red** (hazard-red): destructive actions and invalid fields, always as a 10% tint behind red text rather than a solid fill.
- **Bunker Amber** (bunker-amber-bg / bunker-amber-ink, the `--warning` / `--warning-foreground` tokens; bunker-amber-night-bg / bunker-amber-night-ink in the dark theme): the `warning` Alert, which also carries the import-review cautions. The border is the ink at 20%.

### Named Rules

**The One Green Rule.** Fairway Green is the only brand color. Greenie Green means "a good golf result" and never styles a button or navigation.

**The Warm Gray Rule.** Neutrals carry a warm taupe hue (about 35–50). Don't introduce cool slate or zinc grays.

## Typography

**Body Font:** Geist (with ui-sans-serif, system-ui)
**Brand Font:** Damion (cursive), wordmark only
**Mono Font:** Geist Mono, loaded but used only incidentally

**Character:** Geist is neutral, technical and highly legible at small sizes. Damion's 1950s script is the one wink back to clubhouse signage. The pairing reads like a modern card with a hand-lettered club name on top.

### Hierarchy

- **Brand** (400, 1.625rem): the "Open Caddie" wordmark in the header, plus the README hero. Never used for headings or UI.
- **Display** (500, 1.25rem mobile → 2.25rem from `sm`): course names over hero photography, white with a large text-shadow.
- **Headline** (600, 1.5rem): page titles via PageHeading, paired with a 26px Hugeicon.
- **Title** (500, 1rem): card titles, section headings, media-card headers (truncated to one line).
- **Body** (400, 0.875rem): default UI and table text. Page descriptions step up to 1rem in Pencil Taupe, capped at 42rem wide.
- **Label** (500, 0.75rem): badges, stat-tile labels, small metadata.
- **Numeric** (`tabular-nums`): every score, total, index, distance and point value, so columns align digit for digit.

### Named Rules

**The Wordmark-Only Script Rule.** Damion appears only as "Open Caddie". Setting any other text in it turns the brand into decoration.

**The Lined-Up Numbers Rule.** Any column of numbers uses tabular figures. A scorecard whose digits wobble is a broken scorecard.

## Layout

- **Single column, mobile-first.** Pages sit in a centered `main` up to 896px wide (`max-w-4xl`), with 16px padding on phones and 32px from `sm` (640px) up. Page sections stack with a 24px gap.
- **Navigation** is a shadcn sidebar: an off-canvas sheet on mobile, a collapsible rail on desktop. The header centers the Damion wordmark.
- **Cards** carry 16px internal padding (12px in the `sm` size) and an 8px gap between header and content. Card grids collapse to a single column on mobile.
- **Tables:**
  - **Scorecard tables** are fixed-layout: 32px hole columns, a sticky 144px Player column, and Out/In/Tot columns divided by vertical rules and tinted muted. On narrow screens they scroll horizontally inside a rounded frame rather than reflowing.
  - **Standings tables** have the same horizontal-scroll behavior.
  - **Mobile alternative:** a scorecard card shows a 10-column grid per nine holes.
- **Hero imagery** keeps a fixed ratio: 21:9 on mobile, 3:1 from `sm`.
- **Breakpoints** are Tailwind defaults (sm 640, md 768, lg 1024, xl 1280). Mobile is the design target; `sm` and `md` mainly add padding and larger type.

## Elevation & Depth

Flat by default. Cards are separated by a 1px ring of Clubhouse Ink at 10% alpha, not by shadow. Muted tonal fills (Caddie Bag Taupe, muted at 50–60%) layer table headers, footers and tiles. Shadows appear only on floating layers: shadcn's dialogs, sheets, popovers and dropdowns (`shadow-md` / `shadow-lg`), and the selected tab trigger (`shadow-sm`). The single exception to "no decorative depth" is the course hero: a top-to-bottom black scrim (50% → 15% → 30%) plus `text-shadow-lg` keeps white type legible on any photo.

### Named Rules

**The Hairline Not Shadow Rule.** A surface that sits in the page flow gets a hairline ring or border. Shadows are only for layers that float above the page.

## Shapes

- **Radius:** the base radius is 10px (`--radius: 0.625rem`), and every step derives from it:
  - 6px: small controls
  - 8px: medium
  - 10px: buttons, inputs, tiles
  - 14px: cards, hero images, table frames
  - 18px: `2xl` buttons and inputs
  - 26px: pill badges
- **Borders** are 1px Card Line Taupe.
- **Images** clip to the radius of their container. Media-card thumbnails keep a 16:9 ratio at 14px.
- **Scorecard notation:** the one geometric signature, drawn as a 1px border around the score:
  - circle (full radius): birdie
  - double circle (3px double border): eagle or better
  - square (6px radius): bogey
  - double square: double bogey or worse
  - Par has no mark.
- Skins winners get a circle with an outer ring offset 6px.

## Components

### Buttons

Quiet and compact; the press is felt as a 1px drop.

- **Shape:** gently rounded (10px). The `2xl` size goes to 18px.
- **Primary:**
  - Fairway Green fill with Fairway Green Ink text, 14px medium, 32px tall, 10px horizontal padding, 16px icons.
  - `xl` (48px) and `2xl` (56px) sizes are for prominent on-course actions such as "Play round".
  - `lg` (36px) is for the create button beside a list page heading. It reads "Create", and its accessible name adds the noun ("Create Match").
- **Outline:** white with a Card Line Taupe border; hover fills Caddie Bag Taupe. In dark mode it is white at 30%.
- **Ghost:** transparent; hover fills Caddie Bag Taupe.
- **Destructive:** Hazard Red text on a 10% red tint, never a solid red fill.
- **Focus:** the ring shifts to Focus Taupe, with a 3px outer ring at 50% alpha.
- **Active:** `translate-y-px`.
- **Disabled:** 50% opacity.
- **Hold-to-confirm** (`generic/hold-to-confirm-button`) guards destructive actions instead of a confirm dialog where a press-and-hold fits.

### Badges

- **Style:** pill (26px), 20px tall, 12px medium text, 8px horizontal padding.
- **Variants:** Default is Fairway Green. Outline is the most common choice in media cards, set to light weight (`font-light`). Destructive uses a red tint.

### Cards / Containers

- **Corner Style:** 14px.
- **Background:** Scorecard White (Night Card in dark).
- **Shadow Strategy:** none; a 1px ring at 10% ink (see Elevation & Depth).
- **Internal Padding:** 16px (12px for `sm`).
- **Footer:** muted at 50% with a top border.
- **Media Card:** a horizontal list card. A 16:9 thumbnail takes 40% of the width, followed by a one-line title, outline badges and an optional end slot. The whole card is a link with a Caddie Bag Taupe hover.

### Inputs / Fields

- **Style:** a 1px Card Line Taupe stroke on a transparent fill, 10px radius, 32px tall (search: 36px, matching the `lg` create button in a list page heading). Text is 16px on mobile, to prevent iOS zoom, and 14px from `md`.
- **Focus:** the border turns Focus Taupe, with a 3px ring at 50%.
- **Error / Disabled:** errors get a Hazard Red border and a 20% red ring. Disabled fields drop to 50% opacity on a muted fill.

### Navigation

- The sidebar uses Sidebar Linen, and its items fill Caddie Bag Taupe when active or hovered.
- **Mobile:** the sidebar opens as a sheet and closes when you navigate.
- **Footer:** the Player avatar plus a dropdown for theme (light/dark/system), bug report and sign-out.
- **In-page tabs:** a muted pill track. The active tab is a white pill with `shadow-sm`, and the tabs are URL-synced (`url-tabs`).

### Stat Tile

Small Caddie Bag Taupe tiles with a 10px radius. The 12px Pencil Taupe label sits top-left and the value is right-aligned. A missing value shows "-".

### Course Hero (signature)

Full-width course photo at 21:9 (3:1 from `sm`) with 14px corners, under a black scrim:

- **Course name:** bottom-left, white, Display size.
- **Date:** top-right, white, 14–16px.
- **No photo:** a Clubhouse Ink field (the `--hero` token, the same in both themes) with a muted golf-hole icon.
- **Frame:** `HeroFrame` (`src/components/features/courses/hero-frame.tsx`) holds the frame and scrim.

### Home Cards

The home page is a few headed sections (`HomeSection`): Tournament or Match, Round in Progress once a live Round has a score, Availability, and one Standings section per Club. The cards share one shape (`HomeCard`): a top that links to the same page, then rows, then a full-width button.

- **Order:** the Tournament or Match leads when it is today or the Player has a live Round. Otherwise Availability leads, when a Club is asking. Standings come last.
- **Card top:** every card has the same one (`HomeCardHead`), a light muted fill with the Club's logo, uncropped, over the position and face columns, and a title over the names with one muted line under it. A Tournament's title is its Course, cut to one line, with the date and status under it; a Club without a logo is named between them. Availability and Standings are titled by the Club, with the days or the Season under it, with "Points" over the points. A Match has the golf-ball icon and its sides in place of the logo and Club.
- **Status:** a badge beside the date. In progress is the default (Fairway Green) variant; Upcoming, Today and Completed are secondary.
- **Rows:** the top three, plus the Player's own highlighted row when they are below it. A Tournament shows Net to Par, with a line under the name for holes played while it is in play, and for the Player's own strokes after. Standings show points. Before anyone has scored, and for a Match, Player faces and a line of detail.
- **Button:** every card ends in a `2xl` button. Fairway Green means the Player has something to do: play or finish their Round, join a Tournament. Everything else is secondary: See Tournament, See results, See Standings, and Update my availability.
- **Live Round:** the Event's card has the green Play round (Finish your round once a score is in) in place of See Tournament; the card's top still links there. The Round's scores table follows in its own section once a score is in.

### Scorecard Table (signature)

- **Layout:** the Player column is sticky. There are 18 hole columns, with muted Out/In/Tot subtotals divided by vertical rules, then Hcp in Pencil Taupe and Net in bold.
- **Scores:** each sits inside its notation mark (see Shapes).
- **Greenie holes:** the hole number in the header turns Greenie Green.
- **Viewer:** the viewing Player's row gets a light tint.
- **Metric switch:** a Strokes/Putts switch sits above the table's top-right corner.

## Do's and Don'ts

### Do:

- **Do** use Fairway Green for primary actions and selection only.
- **Do** set every score, total, index and point in tabular numerals.
- **Do** separate in-flow surfaces with a 1px ring or border (Card Line Taupe, or ink at 10%), and keep shadows for floating layers.
- **Do** use the paper-scorecard notation for scores relative to par: circle, double circle, square, double square, nothing for par.
- **Do** design for a phone first, inside a 896px single column. Let wide tables scroll horizontally instead of cramming or reflowing them.
- **Do** put white text over course photography only with the black scrim and text-shadow.
- **Do** use Hugeicons (`@hugeicons/react`) for every icon, at 16px in controls and 26px beside page headings.
- **Do** keep tokens shared across themes: every color has a dark-theme value under the same variable name.

### Don't:

- **Don't** set anything but the "Open Caddie" wordmark in Damion.
- **Don't** add a second brand hue. Greenie Green is a result signal, not an accent for buttons, nav or decoration.
- **Don't** introduce cool slate or zinc neutrals or pure `#000` text. The system's grays are warm taupe.
- **Don't** use solid red fills for destructive actions. Use the 10% Hazard Red tint.
