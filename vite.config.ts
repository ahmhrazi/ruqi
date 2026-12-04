import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  const rawBase = process.env.VITE_BASE_PATH || '/';
  const normalizedBase = rawBase.replace(/\/+$/, '') + '/';

  return {
    base: normalizedBase,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: normalizedBase,
          name: 'RUQI ACADEMY · أكاديمية رُقي — ارتقِ بعلمك.',
          short_name: 'أكاديمية رُقي',
          description: 'منصة تعليمية عربية تفاعلية متكاملة تعمل دون اتصال بالإنترنت.',
          theme_color: '#102D4B',
          background_color: '#F6F5F0',
          display: 'standalone',
          dir: 'rtl',
          lang: 'ar',
          start_url: normalizedBase,
          scope: normalizedBase,
          icons: [
            {
              src: `${normalizedBase}pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${normalizedBase}pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${normalizedBase}pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,jpg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globIgnores: ['assets/aistudio/**', '*.bat', '*.command', '*.txt', 'ruqi-seed.json'],
          navigateFallbackDenylist: [/\/ruqi-seed\.json$/],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ during writeBundle (before VitePWA's closeBundle)
      // so root-relative URLs like "/src/assets/images/..." both resolve in production
      // and get deterministically precached by Workbox on clean builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        writeBundle(outputOptions): void {
          const distDir = outputOptions.dir
            ? path.resolve(outputOptions.dir)
            : path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          // Remove unused reference showcase attachment from production bundle
          const unusedShowcaseDir = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(unusedShowcaseDir)) {
            fs.rmSync(unusedShowcaseDir, {recursive: true, force: true});
          }
        },
      },
      // Generates lightweight local launcher scripts inside dist/ for manual/offline distribution
      {
        name: 'emit-portable-launchers',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }

          const winLauncher = [
            '@echo off',
            'cd /d "%~dp0"',
            'echo Starting Ruqi Academy locally on http://127.0.0.1:4173 ...',
            'start "" "http://127.0.0.1:4173"',
            'where python >nul 2>&1 && (python -m http.server 4173 --bind 127.0.0.1 & exit /b)',
            'where py >nul 2>&1 && (py -3 -m http.server 4173 --bind 127.0.0.1 & exit /b)',
            'where node >nul 2>&1 && (node -e "const h=require(\'http\'),f=require(\'fs\'),p=require(\'path\'),m={\'.html\':\'text/html;charset=utf-8\',\'.js\':\'application/javascript;charset=utf-8\',\'.css\':\'text/css;charset=utf-8\',\'.json\':\'application/json\',\'.webmanifest\':\'application/manifest+json\',\'.svg\':\'image/svg+xml\',\'.png\':\'image/png\',\'.jpg\':\'image/jpeg\'};h.createServer((q,s)=>{let u=decodeURIComponent((q.url||\'/\').split(\'?\')[0]);if(u===\'/\')u=\'/index.html\';let t=p.join(process.cwd(),u);if(!f.existsSync(t)||f.statSync(t).isDirectory())t=p.join(process.cwd(),\'index.html\');s.writeHead(200,{\'Content-Type\':m[p.extname(t)]||\'application/octet-stream\'});f.createReadStream(t).pipe(s)}).listen(4173,\'127.0.0.1\')" & exit /b)',
            'echo Please install Python or Node.js, or upload this folder to Netlify Drop (app.netlify.com/drop).',
            'pause',
          ].join('\r\n');

          const unixLauncher = [
            '#!/usr/bin/env bash',
            'cd "$(dirname "$0")"',
            'URL="http://127.0.0.1:4173"',
            'echo "Starting Ruqi Academy locally on $URL ..."',
            '(sleep 1 && (command -v open >/dev/null 2>&1 && open "$URL" || command -v xdg-open >/dev/null 2>&1 && xdg-open "$URL")) &',
            'if command -v python3 >/dev/null 2>&1; then',
            '  python3 -m http.server 4173 --bind 127.0.0.1',
            'elif command -v python >/dev/null 2>&1; then',
            '  python -m http.server 4173 --bind 127.0.0.1',
            'elif command -v node >/dev/null 2>&1; then',
            '  node -e "const h=require(\'http\'),f=require(\'fs\'),p=require(\'path\'),m={\'.html\':\'text/html;charset=utf-8\',\'.js\':\'application/javascript;charset=utf-8\',\'.css\':\'text/css;charset=utf-8\',\'.json\':\'application/json\',\'.webmanifest\':\'application/manifest+json\',\'.svg\':\'image/svg+xml\',\'.png\':\'image/png\',\'.jpg\':\'image/jpeg\'};h.createServer((q,s)=>{let u=decodeURIComponent((q.url||\'/\').split(\'?\')[0]);if(u===\'/\')u=\'/index.html\';let t=p.join(process.cwd(),u);if(!f.existsSync(t)||f.statSync(t).isDirectory())t=p.join(process.cwd(),\'index.html\');s.writeHead(200,{\'Content-Type\':m[p.extname(t)]||\'application/octet-stream\'});f.createReadStream(t).pipe(s)}).listen(4173,\'127.0.0.1\')"',
            'else',
            '  echo "Please install Python 3 or Node.js, or upload this folder to Netlify Drop (app.netlify.com/drop)."',
            'fi',
          ].join('\n');

          const readmeTxt = [
            'أكاديمية رُقي (RUQI ACADEMY) — نسخة التشغيل المحلّي والتوزيع',
            '==============================================================',
            '',
            '1. للتشغيل محلياً على جهازك دون إنترنت:',
            '   - على ويندوز: اضغط مرتين على الملف start-windows.bat',
            '   - على ماك أو لينكس: شغّل الملف start-mac-linux.command',
            '   * تنبيه مهم: لا تفتح ملف index.html بالنقر المباشر لأنه يحتاج خادماً محلياً.',
            '',
            '2. للنشر السريع على الإنترنت مجاناً عبر Netlify Drop:',
            '   - افتح https://app.netlify.com/drop واسحب هذا المجلد كاملاً (dist) وأفلته في الصفحة.',
          ].join('\n');

          fs.writeFileSync(path.join(distDir, 'start-windows.bat'), winLauncher, 'utf8');
          fs.writeFileSync(path.join(distDir, 'start-mac-linux.command'), unixLauncher, {encoding: 'utf8', mode: 0o755});
          fs.writeFileSync(path.join(distDir, 'README-LOCAL.txt'), '\uFEFF' + readmeTxt, 'utf8');
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
