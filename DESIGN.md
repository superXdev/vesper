# Vesper design direction

This file records the visual direction for the Vesper web app. Answers marked "Owner" come from the product owner. Answers marked "Agent pick" were delegated to the agent and can be overridden.

## Identity

- **Personality (Owner):** seamless and professional.
- **Theme (Owner):** dark only, with a Halloween character.
- **Interpretation (Owner, revised):** Halloween as atmosphere, not costume. A deep purple night with a pumpkin-orange accent, slow fog behind the page, a moonrise glow behind each screen's focal point, a lantern light that follows the pointer over openable cards, and the ghost logo reacting to what Vesper is doing. No bats, pumpkins, cobwebs or other props, so evidence and reports still read as professional.
- **Logo (Owner):** the "Night Visitor" ghost (concept A). Pumpkin symbol with an ink Fraunces wordmark. Files and usage rules are in `brand/logo/GUIDELINES.md`.
- **References (Owner):** none, in either direction.

## Dials

Dial: ENERGY 2 / RHYTHM 2 / MOTION 3 (Owner)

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
- **Atmosphere doses:** fog on the page background only. One moonrise glow per screen, behind the focal element. Lantern light only on cards that open something. The candle flicker only on the primary (pumpkin) button, and only while it is hovered.

## Motion (Agent pick, Owner set MOTION 3)

Every motion answers a question for the user:

| Motion | Purpose |
| --- | --- |
| Page rise (280ms) and research tabs sliding left or right | Shows where you went and in which direction |
| Sliding tab and nav indicator | Shows which section is active as it changes |
| Staggered rise of cards on first view (70ms apart) | Reads the page in priority order: top insight first |
| Signal bars filling in | Draws the eye to channel strength once, on arrival |
| Evidence drawer on a spring | Confirms the drawer belongs to the claim you clicked |
| Ghost eyes following the pointer | The brand mark feels present; it is the only idle motion |
| Ghost searching (bobbing, eyes scanning) | Shown only while a research run is working; stops when it finishes |
| Candle flicker on the primary button hover | Marks the one key action |

Rules: no motion loops except the fog drift (slow, background) and the searching ghost (only while work is running). Easing is `--ease-out` for entering and `--ease-in` for leaving. Everything above is off under `prefers-reduced-motion`; state changes still happen, without movement.
