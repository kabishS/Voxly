---
name: "Voxly — AI Voice Support Platform"
description: "Crisp blue-and-white SaaS design system for voice-first AI customer support, knowledge base management, and real-time voice telemetry."
---

## Overview

Voxly is a voice-first AI customer support platform built for modern SaaS and e-commerce teams. The interface balances technical precision with approachable clarity: bright white and soft cool-tinted surfaces keep dense analytics, PDF ingestion pipelines, and live voice agent controls effortless to scan, while saturated cobalt blue anchors primary actions and active voice states.

The design style is **Corporate / Modern SaaS**—clean geometric typography, generous whitespace, soft 16px card radii, hairline slate borders, and subtle blue-tinted elevation. Every screen prioritizes voice-first telemetry (latency, call resolution, active voice persona, and live audio status) over generic text-chat chrome.

## Colors

The palette pairs crisp white and cool-alabaster surfaces with a deep, accessible cobalt blue primary (`#0037B0` / `#1D4ED8`) and muted indigo-slate secondary tones. Semantic status tokens (`success`, `warning`, `info`) are reserved strictly for live agent states, PDF indexing progress, and system alerts.

- **Primary:** Anchors primary CTAs ("Test Voice Agent", "Upload PDF"), active navigation items, and voice waveform indicators.
- **Surface Hierarchy:** Pure white (`#FFFFFF`) cards sit atop a soft cool canvas (`#FAF8FF`) with subtle container tiers (`#F3F2FE`, `#EDEDF9`) for nested controls and table headers.
- **Status Tokens:** Emerald (`#047857` / `#ECFDF5`) for live voice agents and indexed documents, amber (`#B45309` / `#FFFBEB`) for chunking/processing states, and crimson (`#BA1A1A`) for errors or disconnected widgets.

```yaml
colors:
  success: "#047857"
  on-success: "#FFFFFF"
  success-container: "#D1FAE5"
  on-success-container: "#065F46"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#92400E"
  info: "#1D4ED8"
  on-info: "#FFFFFF"
  info-container: "#DBEAFE"
  on-info-container: "#1E40AF"
  light:
    primary: "#0037B0"
    on-primary: "#FFFFFF"
    primary-container: "#1D4ED8"
    on-primary-container: "#FFFFFF"
    secondary: "#4D5B94"
    on-secondary: "#FFFFFF"
    secondary-container: "#DCE1FF"
    on-secondary-container: "#1D2C63"
    tertiary: "#7F2500"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#A73400"
    on-tertiary-container: "#FFFFFF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FAF8FF"
    on-background: "#1A1B23"
    surface: "#FAF8FF"
    surface-dim: "#D9D9E5"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F3F2FE"
    surface-container: "#EDEDF9"
    surface-container-high: "#E8E7F3"
    surface-container-highest: "#E2E1ED"
    on-surface: "#1A1B23"
    surface-variant: "#E0E1F4"
    on-surface-variant: "#434655"
    outline: "#747686"
    outline-variant: "#C4C5D7"
    inverse-surface: "#2E3039"
    inverse-on-surface: "#F0F0FB"
    inverse-primary: "#B7C4FF"
  dark:
    primary: "#B7C4FF"
    on-primary: "#002682"
    primary-container: "#1D4ED8"
    on-primary-container: "#FFFFFF"
    secondary: "#B7C4FF"
    on-secondary: "#1D2C63"
    secondary-container: "#35437B"
    on-secondary-container: "#DCE1FF"
    tertiary: "#FFB59C"
    on-tertiary: "#5C1900"
    tertiary-container: "#A73400"
    on-tertiary-container: "#FFFFFF"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#11131B"
    on-background: "#E2E1ED"
    surface: "#11131B"
    surface-dim: "#11131B"
    surface-bright: "#373942"
    surface-container-lowest: "#0C0E16"
    surface-container-low: "#1A1B23"
    surface-container: "#1E1F27"
    surface-container-high: "#282932"
    surface-container-highest: "#33343D"
    on-surface: "#E2E1ED"
    surface-variant: "#434655"
    on-surface-variant: "#C4C5D7"
    outline: "#8E90A0"
    outline-variant: "#434655"
    inverse-surface: "#E2E1ED"
    inverse-on-surface: "#2E3039"
    inverse-primary: "#2151DA"
```

## Typography

Voxly pairs **Mulish** for geometric, confident headlines and KPI numerals with **Instrument Sans** for crisp UI copy and **Source Code Pro** for latency metrics, model IDs, and HTML embed snippets. All metrics, percentages, and timestamps use `tabular-nums` for vertical alignment.

```yaml
typography:
  display-lg:
    fontFamily: "Mulish"
    fontSize: 44px
    fontWeight: 800
    lineHeight: 52px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Mulish"
    fontSize: 32px
    fontWeight: 800
    lineHeight: 38px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Mulish"
    fontSize: 34px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.5px
  headline-lg-mobile:
    fontFamily: "Mulish"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Mulish"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-sm:
    fontFamily: "Mulish"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Mulish"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.25px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

The application shell uses a persistent **240px left sidebar** on desktop (`lg:` and above) paired with a fluid main workspace (`max-w-[1440px]`) and a sticky 64px top header. On tablet and mobile viewports, the sidebar collapses into a slide-over drawer and multi-column grids stack to single columns. A strict 8px spacing base (with 4px half-steps) governs all padding and grid gaps.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Voxly uses **Low-Contrast Outlines paired with Subtle Diffused Shadows**. Primary cards sit on `surface-container-lowest` (`#FFFFFF`) with a 1px `outline-variant` (`#C4C5D7` at low visual weight) border and a soft blue-tinted ambient shadow (`0 4px 20px -2px rgba(0, 55, 176, 0.05)`). Nested elements—such as waveform preview wells, code snippets, or table headers—use tonal layering (`surface-container-low`) without additional shadows.

## Shapes

Soft, approachable SaaS geometry: primary cards and modals use `16px` (`rounded-lg`), buttons, inputs, and sidebar nav items use `10px` (`rounded-md`), and status badges, voice-state pills, and avatars use `9999px` (`rounded-full`).

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 10px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, responsive, and purposeful. Hover states, toggle switches, and button presses respond in `120ms` (`ease-out`), while drawers and modals enter over `240ms` with a smooth deceleration curve. Audio waveform bars inside live voice cards animate smoothly via `transform` (`scaleY`) and `opacity` only, respecting `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Clear, confident, and operational—written for support leads and founders. Avoid marketing fluff ("Supercharge", "Seamlessly", "Reimagine").
- **Capitalisation:** Sentence case for headings, navigation items, table headers, and button labels (`Upload PDF`, `Test voice agent`, `Voice call volume`).
- **Terminology:** Always say **Voice Agent** (never "chatbot"), **Knowledge Base** (for uploaded PDFs), **Embed Widget** (for the website snippet), and **Resolution Rate** (for AI-handled calls without human handoff).
- **Button & action labels:** Verb + object (`Upload PDF`, `Test voice call`, `Copy embed code`, `Pause agent`).
- **Numbers & units:** Use `tabular-nums` for all telemetry: `420ms` latency, `94.2%` resolution rate, `1,284` calls, `2.4 MB` file size, and relative timestamps (`14m ago`, `Today, 09:42`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Toggle** → `@components/toggle.html` — `toggle-standard`, `toggle-label`, `toggle-description`
