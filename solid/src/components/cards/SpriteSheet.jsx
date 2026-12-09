import {EXTRA_DEFS, SUIT_DEFS} from './deckArt.js';

/** The one SVG sprite sheet. Render it once, in App. Every card face and suit glyph references it with <use href="#H">. */
export default function SpriteSheet(props) {
    return (
        <svg
            width="0"
            height="0"
            aria-hidden="true"
            focusable="false"
            style={{position: 'absolute', width: 0, height: 0, overflow: 'hidden'}}
            data-card-sprites=""
            innerHTML={`<defs>${props.defs ?? SUIT_DEFS}${EXTRA_DEFS}</defs>`}
        />
    );
}
