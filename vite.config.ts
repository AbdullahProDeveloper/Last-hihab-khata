// =====================================================================
// Smart Shop Management Pro — Vite এবং PWA বিল্ড কনফিগারেশন
// GitHub Pages-এ সাবপাথে প্রকাশ ও ১০০% অফলাইন ক্যাশিংয়ের জন্য অপ্টিমাইজড।
// =====================================================================
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    // GitHub Pages প্রজেক্ট সাইট ও কাস্টম ডোমেইন—দুই জায়গাতেই কাজ করার জন্য রিলেটিভ বেস পাথ
    base: process.env.VITE_BASE_PATH || './',
    plugins: [
      react(),
      tailwindcss(),
      // PWA ও সার্ভিস ওয়ার্কার কনফিগারেশন (অ্যাপ ইনস্টল ও অফলাইন ব্যবহার)
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['Code.gs'],
        manifest: {
          id: './',
          name: 'Smart Shop Management Pro',
          short_name: 'SmartShop',
          description:
            'Complete Shop ERP, POS, Inventory, Daily Cashbox, Due Management, Reports & Offline Accounting.',
          theme_color: '#047857',
          background_color: '#0b1120',
          display: 'standalone',
          orientation: 'any',
          start_url: './',
          scope: './',
          lang: 'bn',
          categories: ['business', 'finance', 'productivity'],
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
          // হোম স্ক্রিন লং-প্রেস কুইক শর্টকাট
          shortcuts: [
            {
              name: 'POS Billing',
              short_name: 'POS',
              url: './?view=pos',
              icons: [{src: 'pwa-192x192.png', sizes: '192x192'}],
            },
            {
              name: 'Daily Cashbox',
              short_name: 'Cashbox',
              url: './?view=cashbox',
              icons: [{src: 'pwa-192x192.png', sizes: '192x192'}],
            },
            {
              name: 'Inventory',
              short_name: 'Stock',
              url: './?view=inventory',
              icons: [{src: 'pwa-192x192.png', sizes: '192x192'}],
            },
            {
              name: 'Expenses',
              short_name: 'Expense',
              url: './?view=expenses',
              icons: [{src: 'pwa-192x192.png', sizes: '192x192'}],
            },
          ],
        },
        // Workbox অফলাইন প্রি-ক্যাশ ও রানটাইম ক্যাশ নীতি
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // বান্ডেলসহ সব ফাইল অফলাইনে ক্যাশ হবে
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/assets/aistudio/**', '404.html'],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {maxEntries: 15, maxAgeSeconds: 60 * 60 * 24 * 365},
                cacheableResponse: {statuses: [0, 200]},
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {maxEntries: 25, maxAgeSeconds: 60 * 60 * 24 * 365},
                cacheableResponse: {statuses: [0, 200]},
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // প্রোডাকশন বিল্ডে src/assets ফোল্ডার কপি করার প্লাগইন (প্রয়োজনে নিরাপদ)
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'jsbarcode'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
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
