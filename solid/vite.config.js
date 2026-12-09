import {defineConfig} from 'vite';
import solid from '@solidjs/vite-plugin';

export default defineConfig({
    plugins: [solid()],
    server: {
        // The Cloudflare worker only accepts the origins http://localhost:3000 and https://legit.nz.
        port: 3000,
        strictPort: true,
        // `lib` is a symlink to ../lib, which is outside this package root.
        fs: {allow: ['..']},
    },
    test: {
        environment: 'jsdom',
        include: ['src/**/*.test.{js,jsx}'],
    },
});
