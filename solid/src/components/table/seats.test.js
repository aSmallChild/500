import {describe, expect, it} from 'vitest';
import {SLOTS, positionOf, seatsRelativeToMe} from './seats.js';

describe('seatsRelativeToMe', () => {
    it.each([2, 3, 4, 5, 6])('%i players: me is at the bottom, every position seated once', n => {
        for (let me = 0; me < n; me++) {
            const seats = seatsRelativeToMe(n, me);
            expect(seats).toHaveLength(n);
            expect(seats[0]).toMatchObject({position: me, rel: 0, slot: 'B', x: 0.5});
            expect(seats[0].y).toBeGreaterThan(0.5);
            expect(seats.map(s => s.position).sort()).toEqual([...Array(n).keys()]);
            expect(seats.map(s => s.slot)).toEqual(SLOTS[n]);
        }
    });

    it('turn order runs clockwise: the next position is to my left', () => {
        for (const n of [3, 4, 5, 6]) {
            const [, next] = seatsRelativeToMe(n, 0);
            expect(next.position).toBe(1);
            expect(next.x).toBeLessThan(0.5);
        }
    });

    it('4 players: left, top, right partners (rel 0 and 2) opposite', () => {
        const seats = seatsRelativeToMe(4, 1);
        expect(seats.map(s => [s.position, s.slot])).toEqual([[1, 'B'], [2, 'L'], [3, 'T'], [0, 'R']]);
        expect(seats[2]).toMatchObject({x: 0.5, y: 0.1});
        expect(seats[1].x).toBeCloseTo(0.06);
        expect(seats[1].y).toBeCloseTo(0.5);
        expect(seats[3].x).toBeCloseTo(0.94);
    });

    it('2 players: opponent at the top centre', () => {
        const seats = seatsRelativeToMe(2, 0);
        expect(seats[1]).toMatchObject({position: 1, slot: 'T', x: 0.5});
        expect(seats[1].y).toBeCloseTo(0.1);
    });

    it('6 players: seats are mirror symmetric', () => {
        const [, a, , , , b] = seatsRelativeToMe(6, 0);
        expect(a.x + b.x).toBeCloseTo(1);
        expect(a.y).toBeCloseTo(b.y);
    });

    it('trick spots sit between the seat and the centre', () => {
        for (const seat of seatsRelativeToMe(5, 2)) {
            expect(Math.abs(seat.trick.x - 0.5)).toBeLessThanOrEqual(Math.abs(seat.x - 0.5) + 1e-9);
            expect(Math.abs(seat.trick.y - 0.5)).toBeLessThanOrEqual(Math.abs(seat.y - 0.5) + 1e-9);
        }
        expect(seatsRelativeToMe(4, 0)[0].trick.y).toBeGreaterThan(0.5);
    });

    it('all seats fit inside the table box', () => {
        for (let n = 2; n <= 6; n++) {
            for (const {x, y} of seatsRelativeToMe(n, 0)) {
                expect(x).toBeGreaterThan(0);
                expect(x).toBeLessThan(1);
                expect(y).toBeGreaterThan(0);
                expect(y).toBeLessThan(1);
            }
        }
    });

    it('treats a missing or out of range viewpoint sensibly', () => {
        expect(seatsRelativeToMe(4, null)[0].position).toBe(0);
        expect(seatsRelativeToMe(4, undefined)[0].position).toBe(0);
        expect(seatsRelativeToMe(4, 6)[0].position).toBe(2);
        expect(seatsRelativeToMe(4, -1)[0].position).toBe(3);
    });

    it('rejects unsupported player counts', () => {
        for (const n of [0, 1, 7, 2.5, NaN]) expect(() => seatsRelativeToMe(n)).toThrow(RangeError);
    });
});

describe('positionOf', () => {
    it('finds a player by id', () => {
        const players = [{id: 'a'}, {id: 'b'}];
        expect(positionOf(players, 'b')).toBe(1);
        expect(positionOf(players, 'x')).toBe(-1);
    });
});
