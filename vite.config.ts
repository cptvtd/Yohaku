import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Yohaku (余白)',
        short_name: 'Yohaku',
        description: 'Studio menulis bebas distraksi dan pelacak ritme bacaan malam 100% local-first.',
        theme_color: '#F5F1EA',
        background_color: '#F5F1EA',
        display: 'standalone',
        lang: 'id',
        start_url: '/',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          tiptap: [
            '@tiptap/react',
            '@tiptap/starter-kit',
            '@tiptap/extension-placeholder',
            '@tiptap/extension-character-count',
            '@tiptap/pm/state',
            '@tiptap/pm/view',
          ],
          storage: ['dexie', 'dexie-react-hooks', 'zustand'],
          export: ['jszip', 'turndown'],
        },
      },
    },
  },
});
