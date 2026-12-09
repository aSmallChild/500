import OrdinaryNormalDeck from 'lib/game/model/OrdinaryNormalDeck.js';

// Card art that is not part of DeckConfig: the suit <symbol>s (ids are the suit symbols), the pip layouts
// and the 250x350 reference box all come from the deck definition in lib. Only this file knows which deck.
export const SUIT_DEFS = OrdinaryNormalDeck.svgDefs;
export const LAYOUT = OrdinaryNormalDeck.layout;
export const CARD_W = LAYOUT.width;   // 250
export const CARD_H = LAYOUT.height;  // 350

export const JOKER_STAR_ID = 'card-joker-star';
export const emblemId = symbol => `card-emblem-${symbol}`;

// Extra symbols. Emblems are keyed by picture-card symbol; a rank without an emblem falls back to its letter.
// The tiara path is from the former doodle/tiara.svg (crop of its 640 box).
export const EXTRA_DEFS = `
    <symbol id="${JOKER_STAR_ID}" viewBox="0 0 100 100"><path d="M50 4 62 36 96 38 70 59 79 92 50 73 21 92 30 59 4 38 38 36Z"/></symbol>
    <symbol id="${emblemId('J')}" viewBox="0 0 100 100"><path d="M50 6 90 20V52C90 74 72 90 50 96 28 90 10 74 10 52V20ZM50 22 30 50H44V76H56V50H70Z" fill-rule="evenodd"/></symbol>
    <symbol id="${emblemId('Q')}" viewBox="0 330 640 310"><path d="M640 640L0 640L0 614.28C31.59 593.91 55.39 573.8 71.4 553.95C87.41 534.1 95.64 500.01 96.07 451.68C111.22 545.53 147.15 592.58 203.85 592.83C260.56 593.08 294.97 518.31 307.09 368.52C333.49 513.38 374.83 585.13 431.1 583.76C487.37 582.4 520.05 540.97 529.14 459.47C537.8 490.57 550.57 518.6 567.45 543.56C584.33 568.53 608.52 592.1 640 614.28L640 640Z"/><circle cx="96" cy="444" r="22"/><circle cx="307" cy="368" r="34"/><circle cx="531" cy="464" r="22"/></symbol>
    <symbol id="${emblemId('K')}" viewBox="0 0 100 100"><path d="M8 80 4 28 28 50 50 16 72 50 96 28 92 80ZM10 86H90V94H10Z"/></symbol>
`;

export const EMBLEM_SYMBOLS = new Set(['J', 'Q', 'K']);
