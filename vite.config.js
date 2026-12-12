import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { createCommunityApi } from './server/community-api.mjs';
import { serveSiteContent } from './server/site-content.mjs';
import { previewBridgeKey } from './server/local-bridge.mjs';
import { atlasAsset } from './scripts/atlas-asset.mjs';
const root = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, root, ''), ...process.env };
  const playerOrigin = env.PLAYER_ORIGIN;
  const adminTarget = env.CMS_INTERNAL_ORIGIN || 'http://127.0.0.1:4317';
  const proxy = {
    '^/(?:admin(?:/|$)|cms-api(?:/|$)|_next/)': { target: adminTarget, ws: true },
    ...(playerOrigin
      ? { '/api/': { target: playerOrigin }, '^/player(?:/|$)': { target: playerOrigin, ws: true } }
      : {}),
  };
  function attach(server) {
    server.middlewares.use(serveSiteContent);
    if (!playerOrigin) {
      const community = createCommunityApi({ includeBusinessArchive: true, demo: true, staffSecret: previewBridgeKey() });
      server.middlewares.use(community);
      server.httpServer?.once('close', community.close);
    }
  }
  return {
    define: {
      'import.meta.env.VITE_PLAYER_ENABLED': JSON.stringify(
        Boolean(playerOrigin) || env.VITE_PLAYER_ENABLED === '1',
      ),
    },
    server: {
      proxy,
      fs: { deny: [
        '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
        '**/.local/**', '**/*.sqlite*',
      ] },
    },
    preview: { proxy },
    plugins: [
      react(),
      atlasAsset(),
      { name: 'lingyi-community-api', configureServer: attach, configurePreviewServer: attach },
    ],
  };
});
