import {describe, expect, it} from 'vitest';
import {layoutHand, maxCardWidth, positionCards} from './layoutHand.js';

// Worked examples from DESIGN.md section 4.2.
describe('layoutHand size table', () => {
    const cases = [
        ['360x640 n=10', {W: 360, H: 200, n: 10, coarse: true, cwMax: maxCardWidth(360, 640)}, {rows: 2, perRow: 5, cw: 83, strip: 65}],
        ['360x640 n=13', {W: 360, H: 200, n: 13, coarse: true, cwMax: maxCardWidth(360, 640)}, {rows: 2, perRow: 7, cw: 80, strip: 44}],
        ['430x932 n=13', {W: 430, H: 280, n: 13, coarse: true, cwMax: maxCardWidth(430, 932)}, {rows: 2, perRow: 7, cw: 96, strip: 53}],
        ['800x360 n=10', {W: 640, H: 120, n: 10, coarse: true, cwMax: maxCardWidth(800, 360)}, {rows: 1, perRow: 10, cw: 70, strip: 62}],
        ['1440x900 n=10', {W: 1000, H: 220, n: 10, coarse: false, cwMax: maxCardWidth(1440, 900)}, {rows: 1, perRow: 10, cw: 128, strip: 95}],
        ['2560x1440 n=13', {W: 1400, H: 300, n: 13, coarse: false, cwMax: maxCardWidth(2560, 1440)}, {rows: 1, perRow: 13, cw: 168, strip: 101}],
    ];
    it.each(cases)('%s', (_name, input, want) => {
        const got = layoutHand(input);
        expect(got.rows).toBe(want.rows);
        expect(got.perRow).toBe(want.perRow);
        expect(got.cw).toBe(want.cw);
        expect(Math.round(got.strip)).toBe(want.strip);
        expect(got.scroll).toBe(false);
    });
});

describe('layoutHand rules', () => {
    it('never goes below the strip minimum for touch', () => {
        for (let n = 2; n <= 14; n++) {
            const l = layoutHand({W: 360, H: 220, n, coarse: true, cwMax: 96});
            if (!l.scroll) expect(l.strip).toBeGreaterThanOrEqual(44 - 1e-9);
        }
    });

    it('keeps the index rail visible (strip >= 0.42 * card width)', () => {
        const l = layoutHand({W: 500, H: 300, n: 12, coarse: false, cwMax: 128});
        if (l.perRow > 1) expect(l.strip).toBeGreaterThanOrEqual(l.cw * 0.42 - 1e-9);
    });

    it('falls back to horizontal scroll with at least the minimum card width', () => {
        const l = layoutHand({W: 200, H: 100, n: 13, coarse: true});
        expect(l.scroll).toBe(true);
        expect(l.rows).toBe(1);
        expect(l.cw).toBeGreaterThanOrEqual(56);
        expect(l.strip).toBeGreaterThanOrEqual(44);
    });

    it('subtracts suit-group gaps from the usable width', () => {
        const plain = layoutHand({W: 360, H: 400, n: 6, coarse: true, cwMax: 96});
        const gapped = layoutHand({W: 360, H: 400, n: 6, coarse: true, cwMax: 96, gaps: 3});
        expect(gapped.cw).toBeLessThanOrEqual(plain.cw);
    });

    it('handles an empty hand', () => {
        expect(layoutHand({W: 300, H: 100, n: 0})).toMatchObject({rows: 0, perRow: 0});
    });

    it('reserves lift headroom in the height', () => {
        const l = layoutHand({W: 1000, H: 300, n: 5, cwMax: 100});
        expect(l.height).toBe(Math.ceil(l.ch * 1.22));
    });
});

describe('maxCardWidth', () => {
    it.each([[360, 640, 96], [430, 932, 96], [800, 360, 84], [768, 1024, 128], [1024, 768, 140], [1440, 900, 156], [2560, 1440, 168]])('%ix%i', (w, h, want) => {
        expect(maxCardWidth(w, h)).toBe(want);
    });
});

describe('positionCards', () => {
    it('places two rows with the second overlapping the first by half a card', () => {
        const layout = layoutHand({W: 360, H: 200, n: 10, coarse: true, cwMax: 96});
        const {positions} = positionCards(layout, 360, new Array(10).fill(false));
        expect(positions).toHaveLength(10);
        expect(positions[5].row).toBe(1);
        expect(positions[5].y - positions[0].y).toBeCloseTo(layout.ch * 0.5);
        expect(positions[1].x - positions[0].x).toBeCloseTo(layout.strip);
    });

    it('adds a gap before each new group inside a row', () => {
        const layout = layoutHand({W: 800, H: 300, n: 4, coarse: false, cwMax: 100});
        const flat = positionCards(layout, 800, [false, false, false, false]).positions;
        const grouped = positionCards(layout, 800, [false, false, true, false]).positions;
        expect(grouped[2].x - grouped[1].x).toBeCloseTo(flat[2].x - flat[1].x + 8);
    });

    it('is centred and widens the content when scrolling', () => {
        const layout = layoutHand({W: 200, H: 100, n: 13, coarse: true});
        const {positions, contentWidth} = positionCards(layout, 200, new Array(13).fill(false));
        expect(positions[0].x).toBe(8);
        expect(contentWidth).toBeGreaterThan(200);
    });
});
