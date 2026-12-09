# Design tokens

All values are CSS custom properties. Paste the blocks into one `tokens.css`, loaded before any component CSS.
Contrast ratios are WCAG 2.x relative-luminance ratios, computed for the exact hex pairs listed.
Targets: text 4.5:1 (large text and UI boundaries 3:1).

Theme switching: `:root` = light. `@media (prefers-color-scheme: dark)` applies dark unless the user forced a theme with `data-theme="light"` on `<html>`. `data-theme="dark"` forces dark. Cards keep a light face in both themes, so card tokens are theme-independent.

## 1. Colour: theme

```css
:root {
  color-scheme: light dark;

  /* surfaces */
  --c-bg:          #F4F1EA;  /* page */
  --c-surface:     #FFFFFF;  /* panels, chips, sheets */
  --c-surface-2:   #EAE6DC;  /* inset areas, hand dock */
  --c-table:       #DCE6DD;  /* playing surface */
  --c-scrim:       rgb(16 23 30 / 0.55);

  /* text */
  --c-text:        #1B232C;  /* 14.07 on bg, 12.40 on table, 12.73 on surface-2 */
  --c-text-muted:  #4A5560;  /* 6.75 on bg, 7.61 on surface, 6.11 on surface-2 */
  --c-text-link:   #0B3D91;  /* 8.91 on bg */

  /* borders (non-text, need >= 3:1) */
  --c-border:      #7A746A;  /* 4.11 on bg, 4.63 on surface, 3.62 on table */
  --c-border-soft: #C9C3B5;  /* decorative only, never the sole boundary */

  /* actions */
  --c-accent:      #0B3D91;  /* primary button fill; text on it: #FFFFFF 10.04 */
  --c-on-accent:   #FFFFFF;
  --c-danger:      #9B1C1C;  /* 7.23 on bg; on-danger #FFFFFF 8.15 */
  --c-success:     #1A6B3A;  /* 5.80 on bg, 5.11 on table; on-success #FFFFFF 6.55 */
  --c-warning:     #8A5A00;  /* 5.25 on bg; on-warning #FFFFFF 5.93 */

  /* game state */
  --c-turn:        #9A5B00;  /* turn ring and banner accent; 4.24 on table (ring needs 3:1) */
  --c-win:         #1A6B3A;  /* winning-card ring */
  --c-focus:       #0B3D91;  /* focus ring, 2px + 2px offset in --c-bg */

  /* team markers: always paired with a shape glyph (circle, square, triangle) */
  --c-team-a:      #0B57D0;  /* 5.66 on bg, 6.39 on surface */
  --c-team-b:      #A3236B;  /* 6.18 on bg, 6.98 on surface */
  --c-team-c:      #00796B;  /* 4.72 on bg, 5.32 on surface */

  --c-presence-on:  var(--c-success);
  --c-presence-off: #5A6470;  /* paired with a hollow, slashed glyph */
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { /* keep identical to [data-theme="dark"] below */
    --c-bg:#10171E; --c-surface:#1B2631; --c-surface-2:#243241; --c-table:#0F2A2E;
    --c-scrim:rgb(0 0 0 / 0.65);
    --c-text:#F2EFE8;        /* 15.72 on bg, 13.37 on surface, 13.15 on table */
    --c-text-muted:#A9B4C0;  /* 8.58 on bg, 7.29 on surface, 6.21 on surface-2 */
    --c-text-link:#6AA9FF;   /* 7.51 on bg */
    --c-border:#8795A3;      /* 5.90 on bg, 5.01 on surface */
    --c-border-soft:#3A4A5A;
    --c-accent:#6AA9FF;      /* text on it: --c-on-accent #10171E 7.51 */
    --c-on-accent:#10171E;
    --c-danger:#FF7A8A;      /* 7.22 on bg, 6.14 on surface; text on it #10171E */
    --c-success:#58D68D;     /* 9.82 on bg; text on it #10171E 9.82 */
    --c-warning:#FFC857;     /* 11.73 on bg */
    --c-turn:#FFC857;        /* 9.81 on table, 9.98 on surface */
    --c-win:#7CE0A3;         /* 9.38 on table */
    --c-focus:#FFC857;
    --c-team-a:#6AA9FF;      /* 6.38 on surface */
    --c-team-b:#FF8FC7;      /* 7.31 on surface */
    --c-team-c:#4DD0C0;      /* 8.11 on surface */
    --c-presence-off:#B9C3CE; /* 8.45 on table */
  }
}
:root[data-theme="dark"] {
  --c-bg:#10171E; --c-surface:#1B2631; --c-surface-2:#243241; --c-table:#0F2A2E;
  --c-scrim:rgb(0 0 0 / 0.65);
  --c-text:#F2EFE8; --c-text-muted:#A9B4C0; --c-text-link:#6AA9FF;
  --c-border:#8795A3; --c-border-soft:#3A4A5A;
  --c-accent:#6AA9FF; --c-on-accent:#10171E;
  --c-danger:#FF7A8A; --c-success:#58D68D; --c-warning:#FFC857;
  --c-turn:#FFC857; --c-win:#7CE0A3; --c-focus:#FFC857;
  --c-team-a:#6AA9FF; --c-team-b:#FF8FC7; --c-team-c:#4DD0C0;
  --c-presence-off:#B9C3CE;
}
```

Dark text pairs checked: `--c-text-muted` on `--c-table` 7.17; `--c-text` on `--c-table` 13.15. Light `--c-presence-off` is 5.33 on bg and 4.70 on table.

## 2. Colour: cards and suits (theme-independent)

Suits are separated three ways: **glyph shape** (primary), **hue**, and **luminance spread**.
Luminances (WCAG relative luminance): spade 0.009, club 0.076, heart 0.128, diamond 0.143.
Hearts and diamonds sit close in luminance and are told apart by hue (red vs blue) and shape. Hearts and clubs differ in luminance by 0.05 and in shape.
The visible strip of every overlapped card also carries a 12% suit tint, so a fanned hand reads as coloured suit groups even at a glance.

```css
:root {
  --card-face:        #F7F3EA;  /* ivory; all suit inks pass 4.5:1 on it */
  --card-face-pure:   #FFFFFF;  /* optional high-contrast setting */
  --card-edge:        #5B5648;  /* 1px card outline; 5.72 on table-light, >= 3:1 on both tables */
  --card-back:        #1F4E8C;
  --card-back-ink:    #F2EFE8;  /* pattern on back; 7.24 on --card-back */

  /* suit inks on --card-face / on --card-face-pure */
  --suit-spade:   #14181F;  /* 16.07 / 17.79 */
  --suit-club:    #0A5A30;  /*  7.53 /  8.34 */
  --suit-heart:   #C8102E;  /*  5.31 /  5.88 */
  --suit-diamond: #2563D8;  /*  4.92 /  5.45 */
  --suit-joker:   #5B2A9D;  /*  8.38 /  9.28 */

  /* strip tints (index ink on tint: spade 14.39, club 7.00, heart 4.83, diamond 4.55) */
  --suit-tint-spade:   #E6E7EA;
  --suit-tint-club:    #DFEFE5;
  --suit-tint-heart:   #F9E4E4;
  --suit-tint-diamond: #E3EBFA;
  --suit-tint-joker:   #ECE4F6;

  /* card overlays */
  --card-hatch:       repeating-linear-gradient(135deg, rgb(20 24 31 / .14) 0 3px, transparent 3px 7px);
  --card-selected-ring: var(--c-focus);
}

/* Alternative suit schemes, selected by <html data-suits="..."> */
:root[data-suits="classic"] {  /* red/black, for players who prefer it. Shapes still differ. */
  --suit-club:#14181F; --suit-diamond:#C8102E;
  --suit-tint-club:#E6E7EA; --suit-tint-diamond:#F9E4E4;
}
:root[data-suits="mono"] {     /* print / low-vision: all suits ink-black, shape only */
  --suit-heart:#14181F; --suit-diamond:#14181F; --suit-club:#14181F;
  --suit-tint-heart:#E6E7EA; --suit-tint-diamond:#E6E7EA; --suit-tint-club:#E6E7EA;
}
```

Suits come from `config.suits` (`symbol:color:name`). Map by `symbol` to `--suit-*` through a lookup table in the app. A suit symbol with no mapping falls back to `--suit-spade` and the shape defined in the deck's SVG defs (`OrdinaryNormalDeck.svgDefs`).
The old `red`/`black` colour field is not used for rendering.

## 3. Spacing, sizing, radii

```css
:root {
  --space-0: 0;      --space-1: 2px;   --space-2: 4px;   --space-3: 8px;
  --space-4: 12px;   --space-5: 16px;  --space-6: 24px;  --space-7: 32px;
  --space-8: 48px;   --space-9: 64px;

  --hit-min: 44px;                  /* minimum touch target, both axes */
  --hit-comfort: 48px;              /* primary buttons */
  --safe-t: env(safe-area-inset-top, 0px);
  --safe-r: env(safe-area-inset-right, 0px);
  --safe-b: env(safe-area-inset-bottom, 0px);
  --safe-l: env(safe-area-inset-left, 0px);

  --radius-xs: 4px;   /* tags */
  --radius-sm: 8px;   /* buttons, inputs */
  --radius-md: 12px;  /* chips, panels */
  --radius-lg: 20px;  /* sheets */
  --radius-pill: 999px;
  --radius-card: 0.06;  /* unitless: multiplied by card width, see card.css */

  --stroke-1: 1px;  --stroke-2: 2px;  --stroke-3: 3px;
}
```

Breakpoints cannot be custom properties inside `@media`. Use these constants (documented in DESIGN.md §2):
`--bp-md: 600px; --bp-lg: 1024px; --bp-xl: 1600px; --bp-short: 500px (height)`.

## 4. Typography

Font stacks need no download. Numerals in the card index use `font-variant-numeric: tabular-nums lining-nums`.

```css
:root {
  --font-ui:   system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-card: "Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif; /* index; condensed so "10" fits the strip */
  --font-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;

  /* fluid scale, 360px -> 1920px viewport */
  --fs-xs:  clamp(0.75rem,  0.72rem + 0.15vw, 0.8125rem);  /* 12 -> 13 */
  --fs-sm:  clamp(0.875rem, 0.84rem + 0.2vw,  0.9375rem);  /* 14 -> 15 */
  --fs-md:  clamp(1rem,     0.95rem + 0.25vw, 1.125rem);   /* 16 -> 18 */
  --fs-lg:  clamp(1.125rem, 1.05rem + 0.4vw,  1.375rem);   /* 18 -> 22 */
  --fs-xl:  clamp(1.375rem, 1.2rem + 0.8vw,   1.875rem);   /* 22 -> 30 */
  --fs-2xl: clamp(1.75rem,  1.4rem + 1.5vw,   2.75rem);    /* 28 -> 44, banners, scores */

  --lh-tight: 1.15;  --lh-body: 1.45;
  --fw-regular: 400; --fw-semibold: 600; --fw-bold: 700;
}
```

Minimum text size anywhere in the UI: 12px (`--fs-xs`), only for secondary labels. Names, bids and scores use `--fs-sm` or larger.

## 5. Card geometry tokens

Card size is computed per hand by the layout function in DESIGN.md §4 and written to the hand container as `--card-w`. Everything inside a card uses container units (`cqw`) of the card itself, so one set of ratios works at every size.

```css
:root {
  --card-ratio: 5 / 7;                    /* matches OrdinaryNormalDeck.layout 250x350 */
  --card-w-min: 56px;                     /* smallest card that is ever drawn face-up in a hand */
  --card-w-max: 168px;                    /* wide monitors */
  --card-w: 72px;                         /* default; overwritten by the hand layout */
  --card-h: calc(var(--card-w) * 7 / 5);

  --fan-strip-ratio: 0.42;                /* visible strip of an overlapped card = 0.42 * card width */
  --strip-min-fine: 28px;                 /* mouse / trackpad */
  --strip-min-coarse: 44px;               /* touch */

  /* inside a card, all in cqw of the card's own width */
  --idx-rank: 30cqw;      /* corner rank font-size */
  --idx-suit: 26cqw;      /* corner suit glyph box */
  --idx-pad:  4cqw;
  --pip-size: 13.6cqw;    /* number-card pips (34 of 250 units); ace pip is 44cqw */
  --rail-w:   33.6cqw;    /* index rail width (84 of 250 units) */
  --card-radius: calc(var(--radius-card) * 100cqw);

  --lift-selected: -0.22;  /* translateY as fraction of card height */
  --lift-playable: -0.06;
}
```

## 6. Elevation

```css
:root {
  --shadow-0: none;
  --shadow-1: 0 1px 2px rgb(16 23 30 / .28);                                   /* resting card */
  --shadow-2: 0 3px 8px rgb(16 23 30 / .30), 0 1px 2px rgb(16 23 30 / .20);    /* hover, trick cards, chips */
  --shadow-3: 0 10px 24px rgb(16 23 30 / .35), 0 2px 6px rgb(16 23 30 / .25);  /* selected card, dragged card */
  --shadow-4: 0 20px 48px rgb(0 0 0 / .45);                                    /* sheets, dialogs */
}
```

## 7. Motion

```css
:root {
  --dur-instant: 80ms;   /* press feedback */
  --dur-fast:    140ms;  /* hover, focus, select lift */
  --dur-base:    220ms;  /* card to trick, panels */
  --dur-slow:    320ms;  /* trick sweep to winner, sheets */
  --dur-deal:    90ms;   /* stagger step per card when dealing */
  --dur-hold:    1100ms; /* completed trick stays visible before the sweep */

  --ease-out:    cubic-bezier(.2, .8, .2, 1);
  --ease-in:     cubic-bezier(.5, 0, .9, .4);
  --ease-inout:  cubic-bezier(.65, 0, .35, 1);
  --ease-spring: cubic-bezier(.34, 1.4, .64, 1);  /* selected-card lift only */
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --dur-fast: 0ms; --dur-base: 0ms; --dur-slow: 0ms; --dur-deal: 0ms;
    --dur-hold: 1600ms;   /* longer still, because the sweep animation is gone */
    --ease-spring: linear;
  }
}
:root[data-motion="reduce"] { /* in-app override: same values as above */
  --dur-fast:0ms; --dur-base:0ms; --dur-slow:0ms; --dur-deal:0ms; --dur-hold:1600ms; --ease-spring:linear;
}
```

## 8. Z-index

```css
:root {
  --z-table: 0;  --z-seat: 10;  --z-trick: 20;  --z-hand: 30;
  --z-dragging: 40;  --z-hud: 50;  --z-sheet: 60;  --z-toast: 70;  --z-banner: 80;
}
```

## 9. Component-token map

| Token group | Used by |
|---|---|
| `--c-table`, `--shadow-*` | Table, TrickArea |
| `--c-turn`, `--c-presence-*`, `--c-team-*` | Seat, PlayerChip, TurnBanner, ScoreBoard |
| `--suit-*`, `--card-*`, `--idx-*`, `--pip-size` | CardFace, CardBack, Hand, TrickArea, BidPanel (suit glyphs) |
| `--hit-min`, `--hit-comfort` | every button, Hand strip height, BidPanel cells |
| `--dur-*`, `--ease-*` | Hand, TrickArea, KittyPicker, dialogs |
| `--fs-*`, `--font-card` | all text; `--font-card` only in CardFace |
