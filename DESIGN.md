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

<!-- impeccable:design-map -->

Name: Open Caddie
Colors: primary: fairway-green oklch(0.508 0.118 165.612); secondary: greenie-green oklch(0.627 0.194 149.214); neutral: scorecard-white oklch(1 0 0); error: hazard-red oklch(0.577 0.245 27.325) (+16 more in the sidecar)
Fonts: Damion (brand); Geist (display, headline, title, body, label, numeric)
Spacing: xs 4px, sm 8px, md 12px, lg 16px, xl 24px, 2xl 32px
Radius: sm 6px, md 8px, lg 10px, xl 14px, 2xl 18px, pill 26px, full 9999px
North Star: "The Clubhouse Scorecard"
Rules:

- The One Green Rule. Fairway Green is the only brand color.
- The Warm Gray Rule. Neutrals carry a warm taupe hue (about 35–50).
- The Wordmark-Only Script Rule. Damion appears only as "Open Caddie".
- The Lined-Up Numbers Rule. Any column of numbers uses tabular figures.
- The Hairline Not Shadow Rule. A surface that sits in the page flow gets a hairline ring or border.
  Don't:
- Don't set anything but the "Open Caddie" wordmark in Damion.
- Don't add a second brand hue.
- Don't introduce cool slate or zinc neutrals or pure `#000` text.
- Don't use solid red fills for destructive actions.
  Do:
- Do use Fairway Green for primary actions and selection only.
- Do set every score, total, index and point in tabular numerals.
- Do separate in-flow surfaces with a 1px ring or border (Card Line Taupe, or ink at 10%), and keep shadows for floating layers.
- Do use the paper-scorecard notation for scores relative to par: circle, double circle, square, double square, nothing for par.
- Do design for a phone first, inside a 896px single column.
- Do put white text over course photography only with the black scrim and text-shadow.
- Do use Hugeicons (`@hugeicons/react`) for every icon, at 16px in controls and 26px beside page headings.
- Do keep tokens shared across themes: every color has a dark-theme value under the same variable name.
  Full: .impeccable/design-full.md (read a section when you need its detail)
