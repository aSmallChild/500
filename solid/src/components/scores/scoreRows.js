/**
 * Pure helpers that turn store data into ScoreBoard rows. Scores are indexed by player position.
 *
 * ScoreRow = {teamKey, team, players, total, roundDelta, tricksWon, isDeclaringSide}
 * Players with a `partner` position form a team (letters A, B, C by lowest position). Others are rows of their own.
 */

const TEAM_LETTERS = 'ABCDEFGH';

export function teamKeyOf(player) {
    return Number.isInteger(player.partner) ? [player.position, player.partner].sort((a, b) => a - b).join('-') : String(player.position);
}

/** Tricks won per position. A trick counts for the winner and the winner's partner, like the server does. */
export function tricksWonByPosition(pastTricks, players) {
    const won = {};
    for (const player of players) won[player.position] = 0;
    for (const trick of pastTricks ?? []) {
        const winner = players.find(player => player.position === trick.winnerPosition);
        if (!winner) continue;
        won[winner.position]++;
        if (Number.isInteger(winner.partner) && winner.partner in won) won[winner.partner]++;
    }
    return won;
}

export function buildScoreRows({players, scores, roundScores, pastTricks, declarerPosition = null}) {
    const seated = (players ?? []).filter(player => Number.isInteger(player.position)).sort((a, b) => a.position - b.position);
    const won = tricksWonByPosition(pastTricks, seated);
    const groups = new Map();
    for (const player of seated) {
        const key = teamKeyOf(player);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(player);
    }
    const hasTeams = [...groups.values()].some(members => members.length > 1);
    return [...groups.entries()].map(([teamKey, members], index) => {
        const first = members[0].position;
        return {
            teamKey,
            team: hasTeams ? TEAM_LETTERS[index] ?? null : null,
            players: members,
            total: scores?.[first] ?? 0,
            roundDelta: roundScores?.[first] ?? 0,
            tricksWon: won[first] ?? 0,
            isDeclaringSide: declarerPosition !== null && members.some(member => member.position === declarerPosition),
        };
    });
}

export const sortByTotal = rows => [...rows].sort((a, b) => b.total - a.total);

export const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);

export const teamNames = row => row.players.map(player => player.name).join(', ');
