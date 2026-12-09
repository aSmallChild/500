import {createContext, createMemo, onCleanup, useContext} from 'solid-js';
import {createGameStore} from './gameStore.js';
import {applyMessage} from './messages.js';
import {connect} from './session.js';
import {getApiUrl} from '../config.js';

const GameContext = createContext();

export const useGame = () => useContext(GameContext);

const ERROR_CLEAR_MS = 5000;
const OBSERVER = Object.freeze({id: null, userId: null, name: 'Spectator', position: null, isAdmin: false, connections: 1});

/**
 * Owns the connection and the game store for one game.
 *
 * Props: `gameCode`, `credentials` ({userId, userPassword}), optional `apiUrl` and `connectFn` (tests).
 * The connection starts when the provider is created and closes when it is disposed.
 *
 * Context value:
 *   state                        the store (read only)
 *   ready()                      async: pending until the server accepts the session, throws a JoinError if it refuses.
 *                                Read it under <Loading> and <Errored>.
 *   me(), isAdmin(), isMyTurn()  memos
 *   playerAt(position)
 *   gameAction(name, data), stageAction(name, data), sendStageMounted()
 */
export function GameProvider(props) {
    const [state, setState] = createGameStore({gameCode: props.gameCode, userId: props.credentials?.userId ?? null});

    let mountedStage = null; // the stage we last sent stage:mounted for on this connection
    let errorTimer = null;

    const send = (event, data) => connection.send(event, data);
    const sendStageMounted = () => {
        if (!state.stage || mountedStage === state.stage) return;
        mountedStage = state.stage;
        send('stage:mounted', state.stage);
    };

    let opened = false;
    const onEvent = (event, data) => {
        const stageChanged = event === 'game:stage' && state.stage !== data;
        applyMessage(setState, event, data);
        if (stageChanged) {
            mountedStage = null; // the new stage component announces itself when it mounts
        } else if (event === 'open') {
            // After a reconnect no stage component remounts, but the server only re-sends stage state on stage:mounted.
            if (opened) {
                mountedStage = null;
                sendStageMounted();
            }
            opened = true;
        } else if (event === 'stage:action' && data?.actionName === 'error') {
            clearTimeout(errorTimer);
            const message = data.actionData;
            errorTimer = setTimeout(() => setState(s => {
                if (s.error === message) s.error = '';
            }), ERROR_CLEAR_MS);
        }
    };

    const connection = (props.connectFn ?? connect)({
        apiUrl: props.apiUrl ?? getApiUrl(),
        gameCode: props.gameCode,
        userId: props.credentials?.userId,
        userPassword: props.credentials?.userPassword,
        onEvent,
    });
    onCleanup(() => {
        clearTimeout(errorTimer);
        connection.close();
    });

    const ready = createMemo(() => connection.ready);
    const me = createMemo(() => state.players.find(player => player.userId === state.userId) ?? OBSERVER);
    const isAdmin = () => !!me().isAdmin;
    const isMyTurn = () => me().position !== null && me().position === state.playerTurn;
    const playerAt = position => state.players.find(player => player.position === position);

    const value = {
        state,
        ready,
        me,
        isAdmin,
        isMyTurn,
        playerAt,
        gameAction: (actionName, actionData = null) => send('game:action', {actionName, actionData}),
        stageAction: (actionName, actionData = null) => send('stage:action', {actionName, actionData}),
        sendStageMounted,
    };

    return <GameContext value={value}>{props.children}</GameContext>;
}
