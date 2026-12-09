// Base URL of the lobby API (Cloudflare worker, or scripts/dev-server.mjs locally). Must include the scheme.
export const getApiUrl = () => (import.meta.env?.VITE_API_URL ?? '').replace(/\/+$/, '');
