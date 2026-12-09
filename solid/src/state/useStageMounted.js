import {onSettled} from 'solid-js';
import {useGame} from './GameProvider.jsx';

/**
 * Call once at the top of every stage component. Tells the server this stage is on screen so it
 * sends the stage state. The provider drops duplicates, so a stage is announced once per connection.
 */
export function useStageMounted() {
    const game = useGame();
    onSettled(() => {
        game.sendStageMounted();
    });
}
