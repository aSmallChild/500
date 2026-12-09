import {createSignal, Show} from 'solid-js';
import {useNavigate, useParams} from '@solidjs/router';
import createLobby from 'lib/client/createLobby.js';
import createUser from 'lib/client/createUser.js';
import {getApiUrl} from '../config.js';
import {loadCredentials, saveCredentials} from '../state/credentials.js';

// Ported from vue/src/views/JoinGame.vue. Passwords are still the same hard coded placeholders.
const USER_PASSWORD = 'password123'; // todo
const GAME_PASSWORD = ''; // todo

export default function Join(props) {
    const params = useParams();
    const navigate = useNavigate();
    const [gameCode, setGameCode] = createSignal(() => params.id?.toUpperCase() ?? '');
    const [playerName, setPlayerName] = createSignal(loadCredentials()?.username ?? '');
    const [error, setError] = createSignal('');
    const [isSubmitting, setSubmitting] = createSignal(false);
    const [createGameInstead, setCreateGameInstead] = createSignal(false);
    const [isNewGame, setNewGame] = createSignal(() => !!props.newGame);

    const redirectToGame = code => navigate(`/game/${code}`);

    async function joinGame() {
        try {
            const response = await createUser(getApiUrl(), gameCode(), GAME_PASSWORD, playerName(), USER_PASSWORD);
            if (!response.success) {
                setError(`Failed to join game: ${response.message}`);
                setCreateGameInstead(response.code === 'invalid_channel');
                return;
            }
            saveCredentials(response, USER_PASSWORD);
            redirectToGame(gameCode());
        } catch (err) {
            console.error(err);
            setError('Failed to join game.');
        }
    }

    async function newGame() {
        try {
            const response = await createLobby(getApiUrl(), '500', GAME_PASSWORD, playerName(), USER_PASSWORD);
            if (!response.success) {
                setError(`Failed to create game: ${response.message}`);
                return;
            }
            setGameCode(response.lobby.lobbyId);
            saveCredentials(response, USER_PASSWORD);
            redirectToGame(response.lobby.lobbyId);
        } catch (err) {
            console.error(err);
            setError('Failed to create game.');
        }
    }

    async function submit() {
        if (isSubmitting()) return;
        setSubmitting(true);
        await (isNewGame() ? newGame() : joinGame());
        setSubmitting(false);
    }

    function switchToCreateGame() {
        setCreateGameInstead(false);
        setNewGame(true);
        submit();
    }

    return (
        <form class="page page-center join" onSubmit={event => {
            event.preventDefault();
            submit();
        }}>
            <Show when={!isNewGame()}>
                <input
                    name="code" placeholder="Code" type="text" maxlength="6" autocapitalize="characters"
                    value={gameCode()} onInput={event => setGameCode(event.currentTarget.value.toUpperCase())}
                />
            </Show>
            <input
                name="name" placeholder="Name" type="text"
                value={playerName()} onInput={event => setPlayerName(event.currentTarget.value)}
            />
            <button type="submit" disabled={isSubmitting() || (isNewGame() && !playerName())}>
                {isNewGame() || playerName() ? 'Play' : 'Watch'}
            </button>
            <Show when={error()}><p class="error">{error()}</p></Show>
            <Show when={createGameInstead()}>
                <button type="button" onClick={switchToCreateGame} disabled={isSubmitting()}>Create new game instead</button>
            </Show>
        </form>
    );
}
