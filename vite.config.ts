import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function pwaSafeDevHmrPlugin(): Plugin {
  return {
    name: 'pwa-safe-dev-hmr',
    apply: 'serve',
    transform(code, id) {
      if (!id.includes('pwa-entry-point-loaded')) return null;
      const fnPattern =
        /function registerDevSW\(\)\s*\{\s*try\s*\{\s*import\.meta\.hot\.send\((['"][^'"]+['"])\);\s*\}\s*catch\s*\([^)]*\)\s*\{[\s\S]*?\}\s*\}/;
      const match = code.match(fnPattern);
      if (!match) return null;
      const eventLiteral = match[1];
      const safeFn = `function registerDevSW() {
  if (!import.meta.hot) return;
  let sent = false;
  const sendReady = (ws) => {
    if (sent) return;
    if (ws && typeof WebSocket !== 'undefined' && ws.readyState !== WebSocket.OPEN) return;
    sent = true;
    setTimeout(() => {
      try {
        Promise.resolve(import.meta.hot?.send(${eventLiteral})).catch(() => {});
      } catch {
        // Ignore when HMR WebSocket is unavailable
      }
    }, 0);
  };
  import.meta.hot.on('vite:ws:connect', (data) => {
    sendReady(data?.webSocket);
  });
}`;
      return {
        code: code.replace(match[0], safeFn),
        map: null,
      };
    },
  };
}

export default defineConfig(() => {
  return {
    assetsInclude: [
      '**/*.mid',
      '**/*.midi',
      '**/*.spc',
      '**/*.brr',
      '**/*.sf2',
      '**/*.xa',
      '**/*.str',
      '**/*.dat',
      '**/*.pak',
      '**/*.iso',
      '**/*.vb',
      '**/*.seq',
      '**/*.vh',
      '**/*.nsf',
      '**/*.m3u',
    ],
    plugins: [
      react(),
      tailwindcss(),
      pwaSafeDevHmrPlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Super Mario Bros TypeScript Canvas',
          short_name: 'SuperMarioTS',
          description:
            'Recriação completa do clássico Super Mario Bros do NES com suporte touchscreen para smartphone, Modo World e Editor de Fases.',
          theme_color: '#1c1917',
          background_color: '#0c0a09',
          display: 'standalone',
          orientation: 'any',
          scope: '/',
          start_url: '/',
          lang: 'pt-BR',
          categories: ['games', 'entertainment'],
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2}'],
          maximumFileSizeToCacheInBytes: 40 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//, /^\/ws/],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
