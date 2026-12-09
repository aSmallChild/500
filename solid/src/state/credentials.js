const KEY = 'last_game_credentials';

export function saveCredentials(response, userPassword) {
    window.localStorage.setItem(KEY, JSON.stringify({
        userId: response.user.userId,
        username: response.user.username,
        userPassword,
        gameCode: response.lobby.lobbyId,
    }));
}

export function loadCredentials() {
    try {
        const json = window.localStorage.getItem(KEY);
        return json ? JSON.parse(json) : null;
    } catch {
        return null;
    }
}

export const sameGameCode = (a, b) => !!a && !!b && String(a).toUpperCase() === String(b).toUpperCase();
