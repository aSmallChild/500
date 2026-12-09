import {For, Show, createMemo} from 'solid-js';
import {useGame} from '../state/GameProvider.jsx';
import {useStageMounted} from '../state/useStageMounted.js';
import PlayerChip from '../components/table/PlayerChip.jsx';
import Button from '../components/ui/Button.jsx';
import Scores from '../components/Scores.jsx';
import styles from './Lobby.module.css';

const MIN_PLAYERS = 2;
const TEAM_LETTERS = ['A', 'B', 'C'];

/** Config fields the admin can edit. Add a row here and it appears in the panel and is sent with `config`. */
export const CONFIG_SCHEMA = [
    {key: 'cardsPerHand', label: 'Cards per hand', min: 1},
    {key: 'kittySize', label: 'Kitty size', min: 0},
];

/** Partners are picked only when the table splits into two sides. The server pairs mutual requests. */
export const partnerPickAllowed = playerCount => playerCount >= 4 && playerCount % 2 === 0;

/** Mutual partner requests as {playerId: 'A'|'B'|'C'}. A request nobody returned is not a team yet. */
export function teamsFromPartners(partners, players) {
    const teams = {};
    let next = 0;
    for (const player of players) {
        const other = partners[player.id];
        if (!other || teams[player.id] || partners[other] !== player.id) continue;
        const letter = TEAM_LETTERS[next++];
        if (!letter) break;
        teams[player.id] = letter;
        teams[other] = letter;
    }
    return teams;
}

export default function Lobby() {
    const game = useGame();
    const {state} = game;
    useStageMounted();

    const me = () => game.me();
    const isPlayer = () => !!me().id;
    const isReady = player => state.readyPlayerIds.includes(player.id);
    const teams = createMemo(() => teamsFromPartners(state.partners, state.players));
    const others = () => state.players.filter(player => player.id !== me().id);
    const canStart = () => state.players.length >= MIN_PLAYERS;
    const waitingFor = () => Math.max(MIN_PLAYERS - state.players.length, 0);
    const requestedPartner = () => state.partners[me().id] ?? '';
    const nameOf = id => state.players.find(player => player.id === id)?.name;

    const setConfig = (field, value) => {
        if (!Number.isInteger(value) || value < field.min) return;
        const next = {};
        for (const {key} of CONFIG_SCHEMA) next[key] = state.config[key];
        game.stageAction('config', {...next, [field.key]: value});
    };

    return (
        <div class={styles.lobby}>
            <p class={styles.waiting} role="status">
                <Show when={waitingFor() > 0} fallback={`${state.players.length} players at the table`}>
                    Waiting for {waitingFor()} more (minimum {MIN_PLAYERS})
                </Show>
            </p>

            <Show when={state.winner}>
                {winner => <h2 class={styles.winner}>{winner().name ?? winner()} wins!</h2>}
            </Show>

            <section aria-labelledby="lobby-players">
                <h2 id="lobby-players" data-test="player-heading">Players {state.players.length}</h2>
                <ul class={styles.list} data-test="player-list">
                    <For each={state.players} keyed={player => player.id}>
                        {player => (
                            <li class={styles.row}>
                                <PlayerChip
                                    name={player().name}
                                    connections={player().connections}
                                    isAdmin={player().isAdmin}
                                    isReady={isReady(player())}
                                    team={teams()[player().id]}
                                    trailing={state.partners[player().id] && !teams()[player().id] ? `wants ${nameOf(state.partners[player().id]) ?? 'a partner'}` : undefined}
                                />
                                <Show when={game.isAdmin() && player().id !== me().id}>
                                    <span class={styles.actions}>
                                        <Show when={!player().isAdmin}>
                                            <Button size="md" onClick={() => game.gameAction('grant_admin', player().id)}>Make admin</Button>
                                        </Show>
                                        <Button variant="danger" onClick={() => game.gameAction('kick_player', player().id)}>Kick</Button>
                                    </span>
                                </Show>
                            </li>
                        )}
                    </For>
                </ul>
            </section>

            <Show when={isPlayer() && partnerPickAllowed(state.players.length)}>
                <label class={styles.field}>
                    <span>Partner</span>
                    <select
                        class={styles.select}
                        value={requestedPartner()}
                        onChange={event => game.stageAction('partner', event.currentTarget.value || null)}
                    >
                        <option value="">No preference</option>
                        <For each={others()} keyed={player => player.id}>
                            {player => <option value={player().id}>{player().name}</option>}
                        </For>
                    </select>
                </label>
            </Show>

            <section aria-labelledby="lobby-rules" class={styles.rules}>
                <h2 id="lobby-rules">Rules</h2>
                <For each={CONFIG_SCHEMA} keyed={field => field.key}>
                    {field => (
                        <div class={styles.field} role="group" aria-label={field().label}>
                            <span>{field().label}</span>
                            <Show when={game.isAdmin()} fallback={<strong data-test={`config-${field().key}`}>{state.config[field().key]}</strong>}>
                                <span class={styles.stepper}>
                                    <Button onClick={() => setConfig(field(), state.config[field().key] - 1)}>
                                        <span aria-hidden="true">−</span><span class="visually-hidden">Fewer {field().label}</span>
                                    </Button>
                                    <strong data-test={`config-${field().key}`}>{state.config[field().key]}</strong>
                                    <Button onClick={() => setConfig(field(), state.config[field().key] + 1)}>
                                        <span aria-hidden="true">+</span><span class="visually-hidden">More {field().label}</span>
                                    </Button>
                                </span>
                            </Show>
                        </div>
                    )}
                </For>
                <Show when={state.config.targetScore}>
                    <div class={styles.field}><span>Target score</span><strong>{state.config.targetScore}</strong></div>
                </Show>
            </section>

            <div class={styles.actionBar}>
                <Show when={isPlayer()}>
                    <Button variant={isReady(me()) ? 'secondary' : 'primary'} size="lg" pressed={isReady(me())} onClick={() => game.stageAction('ready', !isReady(me()))}>
                        {isReady(me()) ? 'Not ready' : 'Ready'}
                    </Button>
                </Show>
                <Show when={game.isAdmin()}>
                    <Button
                        variant="primary"
                        size="lg"
                        disabled={!canStart()}
                        disabledReason={`Need at least ${MIN_PLAYERS} players`}
                        onClick={() => game.stageAction('start')}
                    >
                        Start
                    </Button>
                </Show>
            </div>

            <Scores players={state.players} scores={state.scores} roundScores={state.roundScores}/>
        </div>
    );
}
