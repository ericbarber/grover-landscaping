import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { createReadStream, realpathSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformWithEsbuild, type Plugin } from 'vite';

const designReviewRoot = fileURLToPath(new URL('../design/', import.meta.url));
const yardfolioStudyReviewRoot = fileURLToPath(new URL('../yardfolio-study/', import.meta.url));
const studyApiProxyTarget = process.env.YARDFOLIO_STUDY_PROXY_TARGET;

const designContentTypes: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function designReviewPlugin(): Plugin {
  return {
    name: 'yardfolio-design-review',
    apply: 'serve',
    configureServer(server) {
      const reviewRoots = [
        { route: '/design', root: realpathSync(designReviewRoot) },
        { route: '/yardfolio-study', root: realpathSync(yardfolioStudyReviewRoot) },
      ];

      server.middlewares.use((request, response, next) => {
        const requestPath = request.url?.split('?', 1)[0];
        const review = reviewRoots.find(
          ({ route }) => requestPath === route || requestPath?.startsWith(`${route}/`),
        );
        if (!review) {
          next();
          return;
        }

        if (requestPath === review.route) {
          response.statusCode = 308;
          response.setHeader('Location', `${review.route}/`);
          response.end();
          return;
        }

        let decodedPath: string;
        try {
          decodedPath = decodeURIComponent(requestPath.slice(review.route.length + 1));
        } catch {
          response.statusCode = 400;
          response.end('Invalid design review path.');
          return;
        }

        const reviewRootPrefix = `${review.root}${sep}`;
        let filePath = resolve(review.root, decodedPath || 'index.html');
        if (filePath !== review.root && !filePath.startsWith(reviewRootPrefix)) {
          response.statusCode = 403;
          response.end('Design review path is outside the allowed directory.');
          return;
        }

        try {
          if (statSync(filePath).isDirectory()) filePath = join(filePath, 'index.html');
          filePath = realpathSync(filePath);
          if (!filePath.startsWith(reviewRootPrefix)) {
            response.statusCode = 403;
            response.end('Design review path is outside the allowed directory.');
            return;
          }
          if (!statSync(filePath).isFile()) {
            response.statusCode = 404;
            response.end('Design review file was not found.');
            return;
          }
        } catch {
          response.statusCode = 404;
          response.end('Design review file was not found.');
          return;
        }

        response.statusCode = 200;
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader(
          'Content-Type',
          designContentTypes[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
        );
        response.setHeader('X-Content-Type-Options', 'nosniff');
        createReadStream(filePath).pipe(response);
      });
    },
  };
}

// Keep the stable registration URL while applying production minification.
function productionWorker(): Plugin {
  return {
    name: 'production-service-worker',
    apply: 'build',
    async generateBundle() {
      const source = await readFile(new URL('./public/sw.js', import.meta.url), 'utf8');
      const { code } = await transformWithEsbuild(source, 'sw.js', { minify: true });
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: code });
    },
  };
}

export default defineConfig({
  plugins: [react(), designReviewPlugin(), productionWorker()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(moduleId) {
          const normalizedId = moduleId.replaceAll('\\', '/');

          if (normalizedId.includes('/node_modules/oidc-client-ts/')) return 'auth';
          if (
            normalizedId.includes('/node_modules/react/') ||
            normalizedId.includes('/node_modules/react-dom/')
          ) {
            return 'react';
          }
          if (
            normalizedId.includes('/src/components/Manager') ||
            normalizedId.endsWith('/src/components/TeamOrganizationOverviewPanel.tsx')
          ) {
            return 'manager-workspaces';
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: studyApiProxyTarget ? {
      '/study-api': {
        target: studyApiProxyTarget,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/study-api/, ''),
      },
    } : undefined,
  },
  test: {
    environment: 'node',
    exclude: ['e2e/**', '**/node_modules/**', '**/dist/**'],
  },
});
