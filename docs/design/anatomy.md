# Teamspace — UI Anatomy (from Microsoft Teams web observation)

Fictional brand, Teams-like anatomy. No copied assets; generic inline SVG icons.

## Layout regions (desktop ≥1024px)
- **Top bar (48px):** app wordmark left; centered global search (rounded, 480px max);
  right: help (?), demo banner toggle, avatar with presence dot + status menu.
- **App rail (68px, fixed):** vertical icon+label items: Activity (badge), Chat, Teams,
  Calendar, Calls, Files, Approvals★, Shifts★. Active item: accent left pill + accent text.
  Bottom: avatar/settings shortcut.
- **Second pane (320px, scrolls independently):** context list —
  Chat: chat rows (avatar+presence, name, preview, time, unread badge).
  Teams: team headers (chevron, colored tile, name, … menu) with channel rows beneath
  (hash icon, name, unread dot). Calendar: mini month + day list. Files: filters.
- **Center pane (flex, scrolls):** channel posts (avatar, name, time, body, reactions,
  reply count, hover actions) or chat bubbles (grouped continuations) + composer pinned bottom.
- **Right details pane (320px, toggleable):** team/channel details, members, meeting
  notes/action items, praise wall. Hidden <1280px unless toggled.

## Density & dimensions
- Base spacing 4px scale: 4/8/12/16/20/24/32. Row height 44px list rows; post padding 12px 16px.
- Avatars: 32px list, 36px posts, 40px details. Presence dot 10px with 2px surface ring.
- Radii: inputs 6px, cards 8px, pills full, modals 12px. Shadows only on menus/modals.

## Typography
- System sans stack (Segoe-like humanist): -apple-system, "Segoe UI", Roboto, sans-serif.
- Scale: 12 micro-labels (uppercase, tracking .04em), 13 secondary, 14 body, 16 headings, 20 page titles.
- Weights 400/600/700. Line-height 1.45 body.

## Color (light theme, Teams-like relationships, fictional accent)
- App bg #f3f2f1-ish → token --bg-app; panels white --bg-panel; rail slightly darker --bg-rail.
- Separation by 1px borders --border-subtle + lightness steps, shadows only overlays.
- Accent: indigo-violet (Teamspace brand) --accent; presence: green available, amber busy,
  red DND, gray away/offline. Danger red, success green.
- Dark tokens defined for completeness under [data-theme=dark] (not default).

## Iconography
- Inline SVG, 24px grid, 1.8px stroke, rounded caps, currentColor. 20px rail, 16px inline, 24px headers.
- No emoji as UI icons. Emoji only inside message content/reactions (user content).

## Signature micro-interactions
- Rail active pill grows (scaleY) 150ms ease-out; hover = one token step bg.
- Post hover reveals action bar (react/reply/praise/pin/save/more) top-right.
- Grouped chat continuations hide avatar+name on consecutive same-author rows.
- Composer expands on focus; Enter sends, Shift+Enter newline.
- Menus/modals: 120ms fade+2px rise; Escape closes topmost; focus returns to trigger.
- prefers-reduced-motion: animations collapse to instant.

## Responsive
- ≥1024: rail+second+center(+details ≥1280). 768–1023: icon rail 56px, second pane 280px.
- <768: single pane; rail becomes bottom bar; back button in pane headers; touch ≥40px.

## States
Every view: skeleton (geometry-mirroring), empty (icon+copy+CTA), error (retry), populated.
Every control: default/hover/focus-visible/active/disabled/loading/selected.
