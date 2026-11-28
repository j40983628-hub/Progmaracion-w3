import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

if (process.env.VITEST && !process.env.VITEST_SKIP_INSTALL_CHECKS) {
  process.env.VITEST_SKIP_INSTALL_CHECKS = '1';
}

/**
 * Inyecta en dist/sw.js el manifiesto exacto de archivos generados en el build
 * para garantizar precarga offline del App Shell con hashes actualizados.
 */
function pwaPrecacheManifestPlugin() {
  let outDir = 'dist';
  return {
    name: 'pwa-precache-manifest',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    async closeBundle() {
      const distPath = path.resolve(__dirname, outDir);
      const swPath = path.join(distPath, 'sw.js');

      const recolectar = async (dir, prefijo = '') => {
        const entradas = await fs.readdir(dir, { withFileTypes: true });
        const rutas = [];
        for (const entrada of entradas) {
          const rel = prefijo ? `${prefijo}/${entrada.name}` : entrada.name;
          if (entrada.isDirectory()) {
            rutas.push(...(await recolectar(path.join(dir, entrada.name), rel)));
          } else if (entrada.name !== 'sw.js') {
            rutas.push(`/${rel.replace(/\\/g, '/')}`);
          }
        }
        return rutas;
      };

      const activos = ['/', ...(await recolectar(distPath))].sort();
      const versionHash = crypto
        .createHash('sha256')
        .update(activos.join('|'))
        .digest('hex')
        .slice(0, 10);

      const contenidoSw = await fs.readFile(swPath, 'utf8');
      const inyectado = contenidoSw
        .replaceAll('__BUILD_CACHE_VERSION__', `v-${versionHash}`)
        .replaceAll('__BUILD_PRECACHE_URLS__', JSON.stringify(activos));

      await fs.writeFile(swPath, inyectado, 'utf8');
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.VITE_API_PROXY_TARGET || 'http://localhost:3000';

  return {
    plugins: [vue(), pwaPrecacheManifestPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/socket.io-client') || id.includes('node_modules/engine.io-client')) {
              return 'vendor-realtime';
            }
            if (id.includes('node_modules/vue') || id.includes('node_modules/@vue')) {
              return 'vendor-vue';
            }
          },
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/health': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/socket.io': {
          target: apiTarget,
          changeOrigin: true,
          ws: true,
        },
      },
    },
    preview: {
      port: 4173,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/health': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/socket.io': {
          target: apiTarget,
          changeOrigin: true,
          ws: true,
        },
      },
    },
    test: {
      environment: 'happy-dom',
      globals: true,
    },
  };
});
