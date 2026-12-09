/**
 * Seat placement (DESIGN.md section 3). Pure, no DOM.
 *
 * Positions rise in turn order and rising `rel` goes clockwise on screen, with the local
 * player (rel 0) at the bottom. Coordinates are fractions (0..1) of the table box, y down.
 */

/** Named slots by `rel`, indexed by player count. */
export const SLOTS = {
    2: ['B', 'T'],
    3: ['B', 'TL', 'TR'],
    4: ['B', 'L', 'T', 'R'],
    5: ['B', 'L', 'TL', 'TR', 'R'],
    6: ['B', 'LL', 'TL', 'T', 'TR', 'LR'],
};

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

const RIM = {rx: 0.44, ry: 0.40};
const TRICK = {rx: RIM.rx * 0.55, ry: RIM.ry * 0.5};
const round = n => Math.round(n * 1e6) / 1e6;

/**
 * @param {number} count number of players, 2 to 6
 * @param {number|null|undefined} me position of the local player (or the spectator viewpoint), default 0
 * @returns {{position: number, rel: number, slot: string, x: number, y: number, trick: {x: number, y: number}}[]}
 *   ordered by `rel` (index 0 is the local seat). `x`/`y` is the seat centre on the rim,
 *   `trick` is where that seat's played card goes.
 */
export function seatsRelativeToMe(count, me = 0) {
    if (!Number.isInteger(count) || count < MIN_PLAYERS || count > MAX_PLAYERS) {
        throw new RangeError(`Seat placement supports ${MIN_PLAYERS} to ${MAX_PLAYERS} players, got ${count}`);
    }
    const start = Number.isInteger(me) ? ((me % count) + count) % count : 0;
    return Array.from({length: count}, (_, rel) => {
        const phi = (2 * Math.PI * rel) / count;
        const sin = Math.sin(phi);
        const cos = Math.cos(phi);
        return {
            position: (start + rel) % count,
            rel,
            slot: SLOTS[count][rel],
            x: round(0.5 - RIM.rx * sin),
            y: round(0.5 + RIM.ry * cos),
            trick: {x: round(0.5 - TRICK.rx * sin), y: round(0.5 + TRICK.ry * cos)},
        };
    });
}

/** Index of the player with `id`, or -1. Spectators (no match) get viewpoint 0 from the callers. */
export function positionOf(players, id) {
    return players.findIndex(p => p.id === id);
}
