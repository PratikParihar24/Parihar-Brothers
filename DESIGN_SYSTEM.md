# Parihar Brothers — Design System (High Neumorphism)

> This is the single source of visual truth for the Parihar Brothers frontend. Any coding agent building UI must treat this as authoritative alongside PROJECT_SRS.md. Do not invent colors, shadows, or spacing outside this token set. If a new component needs a value not defined here, derive it from these tokens rather than picking an arbitrary new one — flag it for review instead.

---

## 1. Design Philosophy

**High/heavy neumorphism** — not the light "floating card on a distinct background" style. Elements are molded out of the same material as the background. Depth comes entirely from dual-direction soft shadows, never from a color or border difference between surface and background.

Core rule: **background and card surfaces share the same base color.** A card doesn't sit "on top of" the background — it emerges from it via shadow.

The one deliberate exception: the **Bill/Receipt preview**, which intentionally breaks from this system entirely (paper texture, monospace font, gold roller graphic) — treat it as a separate themed component, not part of the core token system.

---

## 2. Tokens

### 2.1 Surface
```css
--surface-base:    #E0E5EC;   /* background AND card surface — identical */
--surface-raised:  #E0E5EC;
--surface-inset:   #E0E5EC;
```

### 2.2 Shadows
```css
--shadow-raised:     6px 6px 12px #A3B1C6, -6px -6px 12px #FFFFFF;
--shadow-raised-lg:  9px 9px 16px #A3B1C6, -9px -9px 16px #FFFFFF;
--shadow-pressed:    inset 4px 4px 8px #A3B1C6, inset -4px -4px 8px #FFFFFF;
--shadow-subtle:     3px 3px 6px #A3B1C6, -3px -3px 6px #FFFFFF;
```

Usage:
| Token | Use case |
|---|---|
| `--shadow-raised` | Default cards, buttons, product rows |
| `--shadow-raised-lg` | Hero elements — cart total, bill total, big numbers |
| `--shadow-pressed` | Active/selected chip, pressed button, toggled state, active input focus |
| `--shadow-subtle` | Small nested elements — quantity stepper +/− buttons |

### 2.3 Typography
```css
--font-family: 'Inter', 'Segoe UI', sans-serif;
--text-primary:    #3D4A5C;  /* default body/label text — muted dark gray-blue, never pure black */
--text-secondary:  #7C8A9D;  /* secondary/meta text */
--text-hero:       #2C3644;  /* big totals/prices only */
```

### 2.4 Accent Colors (used sparingly — actions, status, semantic meaning only)
```css
--accent-primary:  #5B7FDE;  /* primary buttons, active nav, links, selected chip border */
--accent-success:  #4CAF7D;  /* sale amounts, positive values, success states */
--accent-danger:   #D9534F;  /* expense amounts, delete actions, errors */
--accent-warning:  #E0A94C;  /* user avatar/initials badges, warning states */
```
Accent-colored buttons (e.g. "Add to Cart", "Generate Bill") still use a neumorphic shadow, but tinted toward the accent color rather than plain gray, so they don't look flat against the neumorphic surface.

### 2.5 Radius & Spacing
```css
--radius-sm: 12px;   /* chips, small buttons */
--radius-md: 20px;   /* cards, product rows */
--radius-lg: 28px;   /* main containers, bottom nav bar */
--spacing-unit: 8px; /* scale: 8 / 16 / 24 / 32 */
```

---

## 3. Component Direction (from approved reference mockups)

- **Category chips**: unselected → `--shadow-raised`; selected → `--shadow-pressed` + `--accent-primary` tinted border/text
- **Quantity stepper (− / +)**: small circular buttons, `--shadow-subtle` at rest, `--shadow-pressed` on tap
- **Inline expandable product card**: expands in place within the same neumorphic surface — no modal, no overlay dimming, no color shift, just a height/content animation. This matches PROJECT_SRS.md §12.2 exactly.
- **Bottom navigation**: 4 tabs (Products / Cart / Daily / Manage). Active tab icon uses `--accent-primary` + a subtle pressed shadow on its icon container. Inactive tabs stay `--text-secondary`, flat, no shadow.
- **Daily entry cards**: amount rendered large in `--text-hero`, colored `--accent-success` for sales / `--accent-danger` for expenses. Creator attribution shown as a small circular initials badge using `--accent-warning` as background.
- **Cart screen**: customer name field at top (neumorphic input, `--shadow-pressed` when focused), line items with quantity stepper + editable price override field, running total in `--shadow-raised-lg` hero style, "Generate Bill" as a primary accent button.
- **Receipt/Bill preview** (exception component): paper-texture background, monospace font, gold roller graphic at top, does NOT use the neumorphic token set — this is a deliberately distinct "physical receipt" aesthetic.

---

## 4. Icons

**Library: Lucide** (confirmed). Use `lucide-react` in the frontend. Icons should default to `--text-secondary` color when inactive/neutral, `--accent-primary` when active/selected (e.g. active bottom-nav tab), and match the semantic accent (`--accent-success` / `--accent-danger`) only when directly tied to a sale/expense/delete action. Icon stroke-width should stay at Lucide's default (2px) — do not thicken, it should feel light against the soft neumorphic surface, not heavy.

---

## 5. Dark Mode

Dark mode is in scope for V1. Same neumorphic principle applies — background and card surface remain identical, depth via shadow only — just inverted for a dark base.

```css
/* Dark theme tokens — override on [data-theme="dark"] or prefers-color-scheme */
--surface-base-dark:    #2B2F36;
--surface-raised-dark:  #2B2F36;
--surface-inset-dark:   #2B2F36;

--shadow-raised-dark:     6px 6px 12px #1D2025, -6px -6px 12px #393E47;
--shadow-raised-lg-dark:  9px 9px 16px #1D2025, -9px -9px 16px #393E47;
--shadow-pressed-dark:    inset 4px 4px 8px #1D2025, inset -4px -4px 8px #393E47;
--shadow-subtle-dark:     3px 3px 6px #1D2025, -3px -3px 6px #393E47;

--text-primary-dark:    #C4CBD4;
--text-secondary-dark:  #8891A0;
--text-hero-dark:       #E8EBEF;

/* Accents stay largely the same across themes for brand consistency, slightly brightened for dark contrast */
--accent-primary-dark:  #7B9AF0;
--accent-success-dark:  #5FC993;
--accent-danger-dark:   #E8746F;
--accent-warning-dark:  #EFC170;
```

Implementation approach: use CSS custom properties scoped under a `[data-theme="dark"]` attribute on `<html>` or `<body>`, toggled via a Zustand store + persisted preference (system default on first load via `prefers-color-scheme`, user override saved locally). Every component should reference the semantic token name only (e.g. `var(--surface-base)`), never the literal hex — theme switching should require zero component-level changes.

The Bill/Receipt preview exception component stays **light/paper-themed even in dark mode** — a printed receipt shouldn't invert, that would look wrong.

---

## 6. Animation & Motion

Kept deliberately minimal and functional — neumorphism relies on subtle physicality, not flashy motion.

```css
--transition-fast:   120ms ease-out;   /* button press, toggle, chip select */
--transition-base:   200ms ease-in-out; /* card expand/collapse, tab switch */
--transition-slow:   320ms ease-in-out; /* screen/route transitions, modal-like reveals */
```

Guidelines:
- **Press states** (buttons, chips, stepper): transition shadow from `--shadow-raised` → `--shadow-pressed` over `--transition-fast`. This is what sells the "pressable" neumorphic feel — never skip this transition, an instant shadow swap looks broken.
- **Inline product card expand/collapse** (SRS §12.2): animate height + opacity over `--transition-base`, standard ease-in-out. No slide/bounce — keep it calm.
- **Route/tab changes**: simple crossfade over `--transition-slow`, no slide-in-from-side gimmicks — this is a utility app, not a showcase.
- **Loading/sync states**: a subtle pulse or soft spinner using `--accent-primary`, never a jarring skeleton flash.
- Respect `prefers-reduced-motion` — fall back to near-instant (10ms) transitions for users who've set that OS preference.

---

## 7. Login / PIN Entry Screen

Concept: a single large **embossed circle** as the primary container, centered on screen, with **4 small PIN-digit boxes arranged in a row inside the circle**.

Structure:
- Outer circle: large (e.g. 280–320px diameter on mobile), `--surface-base` fill, `--shadow-raised-lg` for strong embossed presence — this is the hero element of the whole screen, should look genuinely "molded" out of the background.
- Inside the circle, vertically centered: a small label above the boxes (e.g. "Enter PIN" in `--text-secondary`), then the 4 PIN boxes in a horizontal row, then optionally a subtle error message slot below (in `--accent-danger`) that only appears on failed attempt.
- The 4 PIN boxes themselves: small rounded squares (`--radius-sm`), `--shadow-pressed` by default (they should look like inset slots waiting to be filled — pressed-in, not raised), each showing either empty, a filled dot/circle (never the actual digit, for shoulder-surfing privacy), or a subtle `--accent-primary` outline when that box is the active input target.
- On wrong PIN: brief shake animation on the circle (short, ~2-3 oscillations, `--transition-fast` timing) + the 4 boxes flash toward `--accent-danger` shadow tint briefly, then reset to empty/pressed state.
- On correct PIN: brief success pulse (scale 1 → 1.03 → 1, `--transition-base`) before transitioning to the Products screen.
- Below the circle: shop name/logo treatment (small, `--text-secondary`), no other clutter — this screen should feel calm and minimal, consistent with "this is not an ERP system" philosophy.
- No numeric keypad drawn on-screen in this concept — assume the device's native number keyboard is invoked (numeric input mode) when a box is focused, keeping the circle concept clean rather than cluttering it with 12 more neumorphic buttons. (Flag to user: if you actually want an on-screen custom keypad also styled neumorphically instead of the OS keyboard, that's a valid alternative — currently assuming OS keyboard for simplicity.)

---

## 8. What This Document Does NOT Cover Yet

- Manage screen detailed visual treatment — not yet shown in reference mockups, should follow the same token system by default unless specified otherwise
- Exact success/error toast/snackbar styling (to be defined during build if needed, should follow neumorphic + semantic accent rules above)


---

## 9. Desktop Responsiveness & Exportable Slips (v1.3.0)

- **Adaptive Desktop Layout (`md:` / `lg:`):**
  - `BottomNav` hides on `md:`+ viewports (`md:hidden`) and is replaced by `DesktopSidebar` (`w-64 lg:w-72`).
  - `ProductsScreen` scales from 2 columns (mobile) to 3–5 columns (desktop).
  - `CartScreen` splits into a 7/5-column layout with a sticky checkout summary.
  - `DailyScreen` splits Sales and Expenses into a 2-column grid.
- **Keyboard-Safe Mobile Navigation:** `BottomNav` automatically hides when an `INPUT`, `TEXTAREA`, or `SELECT` is focused so the soft keyboard never pushes it over modals.
- **Typography:** Base `html` font-size is set to `17px` for comfortable mobile readability.
- **Exportable Slips (`ReceiptPreviewModal` & `DailySummaryModal`):** Both customer bills and daily business summaries render as 3× crisp PNG images via `html2canvas` with clean `<p>` headers (avoiding `leading-none` pill clipping).
