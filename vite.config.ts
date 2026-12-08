/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Göreli yol: uygulama herhangi bir alt klasörde (ör. GitHub Pages) çalışabilsin.
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Sürü - Koyun Sürü Yönetimi',
        short_name: 'Sürü',
        description: 'Hayvan kartları, aşı ve bekleme süreleri, kuzulama takvimi ve stok takibi. İnternetsiz çalışır.',
        lang: 'tr',
        theme_color: '#3f6b2f',
        background_color: '#f5f3ee',
        display: 'standalone',
        start_url: '.',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png}'], importScripts: ['push-sw.js'] },
    }),
  ],
  test: { environment: 'node' },
})
