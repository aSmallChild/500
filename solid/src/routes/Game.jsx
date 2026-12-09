import {createEffect, createMemo, createSignal, Errored, Loading, Match, onSettled, Show, Switch, untrack} from 'solid-js';
import {useNavigate, useParams} from '@solidjs/router';
import {GameProvider, useGame} from '../state/GameProvider.jsx';
import {loadCredentials, sameGameCode} from '../state/credentials.js';
import Lobby from '../stages/Lobby.jsx';
import Bidding from '../stages/Bidding.jsx';
import Kitty from '../stages/Kitty.jsx';
import Round from '../stages/Round.jsx';
import RoundSummary from '../stages/RoundSummary.jsx';
import GameOver from '../stages/GameOver.jsx';

const REDIRECT_DELAY_MS = 10000;
const SUMMARY_AUTO_CLOSE_MS = 45000;

export default function Game() {
    const params = useParams();
    // The code is fixed for the lifetime of this route instance.
    const gameCode = untrack(() => params.id);
    const credentials = loadCredentials();

    if (!sameGameCode(credentials?.gameCode, gameCode)) {
        return <Redirect to={`/join/${gameCode}`}/>;
    }

    return (
        <GameProvider gameCode={gameCode.toUpperCase()} credentials={credentials}>
            <GameShell/>
        </GameProvider>
    );
}

function Redirect(props) {
    const navigate = useNavigate();
    onSettled(() => navigate(props.to, {replace: true}));
    return null;
}

/** Join failures (rejected `ready`) land in <Errored>. Closes after joining land in state.fatal. Same screen for both. */
export function GameShell() {
    return (
        <Errored fallback={error => <FatalError message={error().message} redirect={error().kind === 'invalid_game' ? 'home' : 'join'}/>}>
            <Loading fallback={<p class="page page-center">Connecting…</p>}>
                <Connected/>
            </Loading>
        </Errored>
    );
}

function Connected() {
    const game = useGame();
    // game.ready() is async: it must be read in a tracking scope (here the Show condition), not in the
    // component body. It suspends until the session is accepted and throws a JoinError if it is refused.
    return (
        <Show when={game.ready()}>
            <Show when={game.state.fatal} fallback={<GameView/>}>
                {fatal => <FatalError message={fatal().message} redirect={fatal().redirect}/>}
            </Show>
        </Show>
    );
}

function FatalError(props) {
    const game = useGame();
    const navigate = useNavigate();
    onSettled(() => {
        const timer = setTimeout(
            () => navigate(props.redirect === 'home' ? '/' : `/join/${game.state.gameCode}`),
            REDIRECT_DELAY_MS,
        );
        return () => clearTimeout(timer);
    });
    return <h1 class="error page-center">{props.message}</h1>;
}

function GameView() {
    const game = useGame();
    const navigate = useNavigate();
    // The summary or game over screen the user already closed. Ids come from the store, so a new round shows again.
    const [dismissed, setDismissed] = createSignal(null);

    // Game over: the Lobby reports a winner (live: after the round that ended the game; or after a reconnect).
    const gameOverId = createMemo(() => {
        const {state} = game;
        if (state.stage !== 'lobby') return null;
        const over = state.roundSummary?.gameOver || (state.winner && state.scores);
        return over ? 'over:' + state.summaryCount : null;
    });
    const showGameOver = () => gameOverId() !== null && dismissed() !== gameOverId();

    // Round summary: from the round-end data in the store, over whatever stage follows (usually Bidding).
    const summaryId = createMemo(() => {
        const {state} = game;
        const summary = state.roundSummary;
        if (!summary || summary.gameOver || state.stage === 'round') return null;
        return 'round:' + summary.id;
    });
    const showSummary = () => summaryId() !== null && dismissed() !== summaryId();
    createEffect(() => (showSummary() ? summaryId() : null), id => {
        if (!id) return;
        const timer = setTimeout(() => setDismissed(id), SUMMARY_AUTO_CLOSE_MS);
        return () => clearTimeout(timer);
    });
    const myTurnToBid = () => game.state.stage === 'bidding' && game.me().position !== null && game.me().position === game.state.currentBidderPosition;
    const [copied, setCopied] = createSignal(false);
    const copyLink = () => {
        navigator.clipboard?.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 1337);
    };
    return (
        <div class="page game">
            <header class="game-header">
                <button type="button" class="link" onClick={copyLink}>
                    {copied() ? 'Copied' : (game.state.stage ?? 'game')} {game.state.gameCode}
                </button>
                <span class="game-player">
                    {game.state.connection === 'open' ? '' : '⛔ '}{game.me().name}
                </span>
            </header>
            <Show when={game.state.internalError}>
                {err => <p class="error">Server error: {err().message}</p>}
            </Show>
            <Switch fallback={<p>Waiting for the game…</p>}>
                <Match when={showGameOver()}>
                    <GameOver onBackToLobby={() => setDismissed(gameOverId())} onLeave={() => navigate('/')}/>
                </Match>
                <Match when={game.state.stage === 'lobby'}><Lobby/></Match>
                <Match when={game.state.stage === 'bidding'}><Bidding/></Match>
                <Match when={game.state.stage === 'kitty'}><Kitty/></Match>
                <Match when={game.state.stage === 'round'}><Round/></Match>
            </Switch>
            <RoundSummary open={showSummary()} onClose={() => setDismissed(summaryId())} myTurnToBid={myTurnToBid()}/>
        </div>
    );
}
