// Pure hand layout, DESIGN.md section 4.2. No DOM access, so it is unit tested directly.
export const RATIO = 7 / 5;       // card height / width
export const STRIP_K = 0.42;      // visible strip of an overlapped card, as a fraction of its width
export const LIFT = 0.22;         // headroom above a row for the selected-card lift, as a fraction of card height
export const ROW_OFFSET = 0.5;    // each extra row starts half a card height lower
export const PAD = 8;             // inline padding of the hand
export const GROUP_GAP = 8;       // extra space between suit groups
export const CW_MIN = 56;
export const STRIP_MIN_COARSE = 44;
export const STRIP_MIN_FINE = 28;

/** Max card width per app-size breakpoint (DESIGN.md section 2.1). */
export function maxCardWidth(width, height) {
    if (width >= 1920) return 168;
    if (width >= 1280) return 156;
    if (height < 500 && width > height) return 84;
    if (width < 600 && height >= width) return 96;
    if (width < 1024 && height >= width) return 128;
    return 140;
}

/**
 * @param {{W:number, H:number, n:number, coarse?:boolean, cwMin?:number, cwMax?:number, gaps?:number}} o
 *   W, H: hand zone size in px. n: card count. gaps: number of suit-group gaps (each GROUP_GAP wide).
 * @returns {{rows:number, perRow:number, cw:number, ch:number, strip:number, scroll:boolean, height:number}}
 *   `height` is the content height including lift headroom. `scroll` means a single row that scrolls horizontally.
 */
export function layoutHand({W, H, n, coarse = false, cwMin = CW_MIN, cwMax = 168, gaps = 0}) {
    if (!(n > 0)) return {rows: 0, perRow: 0, cw: 0, ch: 0, strip: 0, scroll: false, height: 0};
    const stripMin = coarse ? STRIP_MIN_COARSE : STRIP_MIN_FINE;
    const Wa = W - 2 * PAD - gaps * GROUP_GAP;
    for (let rows = 1; rows <= 3; rows++) {
        const m = Math.ceil(n / rows);
        const byH = H / (RATIO * (1 + ROW_OFFSET * (rows - 1) + LIFT));
        const byStrip = m > 1 ? Wa - (m - 1) * stripMin : Infinity;
        const byIndex = m > 1 ? Wa / (1 + (m - 1) * STRIP_K) : Infinity;
        const cw = Math.floor(Math.min(byH, byStrip, byIndex, cwMax));
        if (cw >= cwMin) return build(rows, m, cw, m > 1 ? Math.min((Wa - cw) / (m - 1), cw + 4) : 0, false);
    }
    // Nothing fits: one row at the smallest sensible size that scrolls horizontally.
    const cw = Math.max(cwMin, Math.min(Math.floor(H / (RATIO * (1 + LIFT))), cwMax));
    return build(1, n, cw, Math.max(stripMin, Math.ceil(cw * STRIP_K)), true);
}

function build(rows, perRow, cw, strip, scroll) {
    const ch = Math.round(cw * RATIO);
    return {rows, perRow, cw, ch, strip, scroll, height: Math.ceil(ch * (1 + ROW_OFFSET * (rows - 1) + LIFT))};
}

/**
 * Top-left x/y (px) of every card, plus the content width (wider than W only when scrolling).
 * Rows are centred; row r starts `ROW_OFFSET * ch` below row r-1 so it covers the lower half of it.
 * @param {ReturnType<typeof layoutHand>} layout
 * @param {number} W hand zone width
 * @param {boolean[]} groupStarts groupStarts[i] is true when card i starts a new suit group; its length is n
 */
export function positionCards(layout, W, groupStarts) {
    const {rows, perRow, cw, ch, strip} = layout;
    const n = groupStarts.length;
    const positions = [];
    let contentWidth = W;
    for (let r = 0; r < rows; r++) {
        const first = r * perRow;
        const last = Math.min(n, first + perRow);
        let gapsInRow = 0;
        for (let i = first + 1; i < last; i++) if (groupStarts[i]) gapsInRow++;
        const rowWidth = last > first ? (last - first - 1) * strip + cw + gapsInRow * GROUP_GAP : 0;
        const x0 = layout.scroll ? PAD : Math.max(PAD, (W - rowWidth) / 2);
        if (layout.scroll) contentWidth = Math.max(contentWidth, rowWidth + 2 * PAD);
        let gapsSoFar = 0;
        for (let i = first; i < last; i++) {
            if (i > first && groupStarts[i]) gapsSoFar++;
            positions.push({x: x0 + (i - first) * strip + gapsSoFar * GROUP_GAP, y: LIFT * ch + r * ROW_OFFSET * ch, row: r, col: i - first});
        }
    }
    return {positions, contentWidth};
}
