# Design system

The visual identity is a cloud operations control room at night: deep navy, data in cyan, career and identity in violet, and status colours that only ever mean status. One element is allowed to be bold, the 3D service constellation in the hero. Everything around it stays quiet.

## Colour

| Token | Hex | Role | Contrast on `abyss` | On lightest panel tint `#1E2C56` |
|---|---|---|---|---|
| `abyss` | `#070B18` | Layer 0 base | — | — |
| `midnight` | `#0E1A33` | Panel tint | — | — |
| `indigo` | `#2A2F6B` | Depth glow in the background | — | — |
| `signal` | `#4FD1E8` | Data, links, focus rings, primary buttons | 10.9 : 1 | 7.5 : 1 |
| `violet` | `#8B7CF6` | Milestones, section headings (large text only) | 5.9 : 1 | 4.1 : 1 |
| `ok` | `#34D399` | Success status | 10.2 : 1 | 7.0 : 1 |
| `warn` | `#F5B544` | Warning status | 10.8 : 1 | 7.5 : 1 |
| `critical` | `#F0525B` | Critical status: borders and icons; error text uses `#FF9AA0` | 5.7 : 1 | 3.9 : 1 |
| error text | `#FF9AA0` | Inline validation and failure messages | 9.7 : 1 | 6.7 : 1 |
| `ink` | `#E8ECF6` | Primary text | 16.6 : 1 | 11.5 : 1 |
| `ink-muted` | `#A3ADC6` | Secondary text | 8.7 : 1 | 6.0 : 1 |
| `ink-faint` | `#8E99B6` | Tertiary text such as dates | 6.9 : 1 | 4.8 : 1 |

Every text colour meets WCAG AA (4.5 : 1) on both the base and the lightest glass tint, except `violet` and `critical`, which are reserved for large text, borders and indicators where the 3 : 1 threshold applies. Ratios were computed with the WCAG 2.x relative-luminance formula.

## Type

Display and headings use **Bricolage Grotesque** (variable): its slightly irregular grotesque shapes give the name in the hero personality without decoration. Body and interface text use **IBM Plex Sans**, an engineering-heritage face that reads well at small sizes in dense dashboards. Both are self-hosted through Fontsource, so there is no third-party font request and the CSP stays `font-src 'self'`.

The hero name is set at `clamp(3rem, 7vw, 6rem)` with `-0.035em` tracking and 0.95 leading; the headline sentence sits below as a lead at roughly 1.5rem. Section headings are 1.875rem. Body text is 1rem at 1.6 line height, measures are capped between 34 and 70 characters. Labels use sentence case, never all caps.

## Glass types

| Class | Blur | Use | Radius |
|---|---|---|---|
| `glass-nav` | 22px, 140% saturation, darkest | Top bar, sidebar | 14px |
| `glass-panel` | 14px, gradient hairline border | Case studies, Kanban columns, hero detail panel | 22px |
| `glass-card` | 8px, lowest elevation | KPIs, widgets, goal rows, tags | 14px |
| `glass-hero` | 6px, left signal rule | The hero text block, integrated with the 3D scene | none |
| `glass-modal` | 28px, heaviest shadow | Dialogs, command palette, mobile drawer | 22px |
| `glass-toast` | 16px | Notifications | 14px |

Every glass class has a near-opaque fallback first and only switches to translucency inside `@supports (backdrop-filter: blur(1px))`, so text contrast never depends on blur support.

## Depth layers

| Layer | Contents | z-index |
|---|---|---|
| 0 Background | Navy gradient drifting over 60 s, masked 48px grid | `--z-scene` 0 |
| 1 3D environment | Service mesh, milestone ring, project crystals, data packets | inside the hero |
| 2–3 Containers and content | Panels, cards, charts, forms | `--z-content` 10 |
| Sticky chrome | Nav and top bar | `--z-chrome` 40 |
| 4 Overlays | Scrim, modals, palette, drawers | `--z-overlay` 60 |
| 5 Notifications | Toasts | `--z-toast` 80 |

## Motion

There is one ambient motion, the slow background drift and the constellation's rotation. Everything else moves only in response to the user: crystals spin faster and grow when hovered or selected, panels open, progress bars fill. `prefers-reduced-motion` stops all CSS animation and switches the 3D canvas to on-demand rendering with no rotation or packets.

## 3D performance and fallbacks

The scene is procedural geometry (no model downloads), lives in its own lazily loaded chunk, and renders a static SVG of the same composition until it is ready. It drops to 18 nodes, no packets, no antialiasing and device pixel ratio 1 on screens under 768px, on devices reporting four or fewer cores, and when Save-Data is on. Without WebGL the SVG stays. Each project crystal has an equivalent button beneath the canvas so keyboard and screen-reader users get the same interaction; the canvas itself is `aria-hidden`. When later phases add GLB assets (for example an avatar or desk), they should be Draco-compressed, use KTX2 textures and load through `useGLTF` with a `Suspense` boundary.

## Components and interaction rules

Buttons have a 44px minimum target. Inputs show `aria-invalid` with a red border and an associated error message. Focus is a 2px signal outline with a 3px offset everywhere. Dialogs use the native `<dialog>` element for focus trapping and Escape handling. Destructive actions confirm first; archive offers an Undo toast instead of a confirmation. Empty states always say what to do next, and errors say what failed and how to retry. Modules scheduled for later phases show their phase rather than inactive controls.
