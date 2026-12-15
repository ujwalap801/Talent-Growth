# Talent Growth — Design System

**Status:** Approved design direction | **Date:** December 8, 2026

This system supports a calm, credible, evidence-first product experience. It must make source-backed work feel clear and trustworthy without making AI output appear verified or authoritative.

## Brand principles

- **Evidence before assertion:** source references and approval states are legible, specific and never decorative.
- **Professional warmth:** the product is welcoming to professionals across industries without adopting a generic corporate or gamified tone.
- **Clarity under complexity:** dense review, upload and publishing flows remain scannable and approachable.
- **Accessible by default:** core screens target WCAG 2.2 AA contrast, visible focus states, keyboard operation and reduced motion.

## Colour tokens

| Token | Hex | Intended use |
|---|---:|---|
| `brand-navy` | `#102A43` | Primary navigation, major headings and high-emphasis text |
| `brand-teal` | `#0F8B8D` | Primary actions, active controls and AI-analysis entry points |
| `brand-amber` | `#F4B942` | Evidence/source markers and restrained secondary emphasis |
| `canvas` | `#F7FAFC` | Application background |
| `surface` | `#FFFFFF` | Cards, dialogs and form surfaces |
| `text-ink` | `#1F2937` | Default body text |
| `text-muted` | `#64748B` | Supporting labels and metadata |
| `success` | `#15803D` | Completed/success states |
| `warning` | `#B45309` | Caution and action-needed states |
| `danger` | `#B91C1C` | Destructive actions and errors |

Use teal for primary calls to action such as **Publish**, **Analyze**, and **Save changes**. Use amber only to identify evidence, citations or source-related indicators; it must not be used to imply verification. Status colours supplement explicit labels and icons; they never carry meaning alone.

## Typography

- **Headings:** Manrope, system-ui, sans-serif
- **Body and interface:** Inter, system-ui, sans-serif
- **Technical source metadata only:** IBM Plex Mono, ui-monospace, monospace

| Role | Size | Weight | Guidance |
|---|---:|---:|---|
| Display / landing hero | 40–48px | 700 | Use sparingly on public marketing surfaces |
| Page title | 28–32px | 700 | One clear title per workspace page |
| Section title | 20px | 650–700 | Organize cards and page sections |
| Body | 16px | 400–500 | Default readable content size |
| Label / metadata | 14px | 500–600 | Form labels, source context and supporting UI |

Use 1.5–1.6 line-height for body content. Reserve monospace for source locators, confidence values, IDs and similar technical metadata—not ordinary prose.

## Layout and components

- Use an 8px spacing grid, 12px card and field corners, and subtle shadows only to separate elevation.
- Workspace surfaces use a pale canvas with white cards; public portfolio pages are more spacious and editorial, with no dashboard chrome.
- The professional workspace uses a navy sidebar, a concise header and compact operational cards. Review workspaces place source material and editable AI drafts side by side on desktop, with a tabbed or stacked mobile presentation.
- Evidence cards show source preview, source locator, extraction status and an explicit approval state. Never present AI-generated content as independently verified.
- Progress indicators encourage next actions without gamification. Prefer milestones, completion labels and understated progress bars.

## Interaction and states

- Keep focus indicators prominent and use keyboard-accessible controls.
- Provide loading, empty, error, unauthorized and retry states on every data screen.
- Use neutral evidence labels such as **Self-declared**, **AI-suggested**, **Evidence-backed**, **Endorsed**, and **Externally verified** only when actually established.
- Clearly mark AI drafts and preserve manual edits during retry or regeneration.

## Stitch handoff

All Stitch prompts and generated screens must use this system as their visual baseline. First screens should cover the P0 professional path: landing, onboarding and evidence review. Later screens inherit these tokens and interaction rules unless a documented exception is approved.
