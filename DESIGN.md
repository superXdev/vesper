# Vesper design direction

This file records the visual direction for the Vesper web app. Answers marked "Owner" come from the product owner. Answers marked "Agent pick" were delegated to the agent and can be overridden.

## Identity

- **Personality (Owner):** seamless and professional.
- **Theme (Owner):** dark only, with a Halloween character.
- **Interpretation (Agent pick):** the Halloween character is carried by color alone: a deep purple night with a pumpkin-orange accent. No bats, pumpkins, cobwebs or other decorations, so the app stays professional.
- **Logo (Owner):** the "Night Visitor" ghost (concept A). Pumpkin symbol with an ink Fraunces wordmark. Files and usage rules are in `brand/logo/GUIDELINES.md`.
- **References (Owner):** none, in either direction.

## Dials

Dial: ENERGY 2 / RHYTHM 2 / MOTION 2

## Palette

Core colors:

| Token        | Hex       | Use                                              |
| ------------ | --------- | ------------------------------------------------ |
| `night`      | `#120E1F` | Page background                                  |
| `dusk`       | `#1B1530` | Raised surfaces: cards, panels                   |
| `twilight`   | `#241C3D` | Hover and selected surfaces, inputs              |
| `line`       | `#3A2F5C` | Hairline dividers on surfaces (decorative only)  |
| `edge`       | `#6B5E99` | Input and control borders (3:1 against surfaces) |
| `ink`        | `#EEE8FA` | Primary text                                     |
| `mist`       | `#B8AED6` | Secondary text                                   |
| `fog`        | `#9A8FBF` | Tertiary text, captions                          |
| `violet`     | `#A78BFA` | Links, focus rings, active navigation            |

Accent (used only at the key moment of each screen: the primary action and the top opportunity):

| Token     | Hex       | Use                                     |
| --------- | --------- | --------------------------------------- |
| `pumpkin` | `#F28C28` | Primary button, top-opportunity marker  |
| `ember`   | `#1A1008` | Text on pumpkin                         |

Status colors (meaning only, never decoration):

| Token  | Hex       | Meaning                    |
| ------ | --------- | -------------------------- |
| `moss` | `#6EE7B7` | Done, strong signal        |
| `wax`  | `#FCD34D` | Partial, medium confidence |
| `blood`| `#FCA5A5` | Failed, could not retrieve |

Contrast checked with `contrast-check.py` (WCAG AA): every text color passes 4.5:1 on `night`, `dusk` and `twilight`. Lowest text pair: `fog` on `twilight`, 5.39:1. `edge` on `dusk` is 3.08:1, which meets the 3:1 rule for control borders.

## Typography (Agent pick)

| Role      | Typeface        | Reason                                                                 |
| --------- | --------------- | ---------------------------------------------------------------------- |
| Display   | Fraunces        | A soft, slightly gothic serif that gives the night theme character without novelty fonts. Used for page titles and the wordmark only. |
| UI and body | IBM Plex Sans | Neutral and professional, with clear figures for counts and dates.    |
| Evidence refs | IBM Plex Mono | Citation keys like `A12` must read as identifiers, distinct from prose. Used only for refs, never for headings. |

## Identity motif (Agent pick)

Evidence citations are the product's signature: every claim carries small mono chips (`A3`, `B7`) that open the evidence behind it. The chips repeat on every screen and make "here's why we think it" visible.

## Shape, depth and motion (Agent pick)

- **Radius:** 6px for controls and chips, 10px for cards. Nothing is pill-shaped except status dots.
- **Shadow:** none on cards. One shadow, on the evidence drawer only, because it sits above the page.
- **Motion:** 150ms color and border transitions on hover and focus. The evidence drawer slides in (200ms). Progress steps change state without animation loops. Motion is disabled under `prefers-reduced-motion`.
