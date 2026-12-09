import Bid from 'lib/game/model/Bid.js';

/**
 * Everything the bid panel shows is derived from the deck config: the suits, the trick range, the point
 * values and the special bids all come from `Bid.getAvondaleBids(config)` and `config.suits`.
 *
 * Returns {columns, rows, specials, byCall}.
 *   columns  [{key, suit|null, name}]   suits low to high, then no trumps (suit === null)
 *   rows     [{tricks, cells: [{column, bid}]}] ascending tricks. `bid` is undefined when the config has no such bid
 *   specials [Bid]                      special bids by points ascending (Pass first)
 */
export function buildBidOptions(config) {
    const all = Bid.getAvondaleBids(config);
    const columns = [
        ...config.suits.lowToHigh.map(suit => ({key: suit.symbol, suit, name: suit.name})),
        {key: 'NT', suit: null, name: 'No Trumps'},
    ];
    const standard = all.filter(bid => !bid.special);
    const tricks = [...new Set(standard.map(bid => bid.tricks))].sort((a, b) => a - b);
    const rows = tricks.map(count => ({
        tricks: count,
        cells: columns.map(column => ({
            column,
            bid: standard.find(bid => bid.tricks === count && (bid.trumps?.symbol ?? null) === (column.suit?.symbol ?? null)),
        })),
    }));
    const specials = all.filter(bid => bid.special).sort((a, b) => (a.points - b.points) || a.call.localeCompare(b.call));
    return {columns, rows, specials, byCall: new Map(all.map(bid => [bid.call, bid]))};
}

export const isPass = bid => bid?.special === 'P';

/**
 * Why a bid cannot be chosen, or '' when it can. `ctx`: {leadingBid, iAmLeading, hasSeenHand}.
 * Pass and the blind bid are the two special bids with rules of their own (lib/game/stage/Bidding.js uses the
 * same symbols, 'P' and 'B').
 */
export function bidDisabledReason(bid, ctx) {
    if (isPass(bid)) return ctx.iAmLeading ? 'You hold the leading bid' : '';
    if (bid.special === 'B' && ctx.hasSeenHand) return 'Only before you look at your hand';
    if (ctx.leadingBid && bid.points <= ctx.leadingBid.points) return 'Must beat the leading bid';
    return '';
}
