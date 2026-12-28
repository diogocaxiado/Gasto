import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'apple-touch-icon.svg',
        'pwa-192x192.svg',
        'pwa-512x512.svg',
        'cards/bradesco.jpg',
        'cards/btg.jpg',
        'cards/c6.jpg',
        'cards/caixa.jpg',
        'cards/inter.jpg',
        'cards/itau.jpg',
        'cards/mercadopago.jpg',
        'cards/nubank.jpg',
        'cards/picpay.jpg',
        'cards/santander.jpg'
      ],
      manifest: {
        name: 'Gasto — Controle Financeiro',
        short_name: 'Gasto',
        description: 'Controle simples de entradas, gastos mensais, ocasionais e cartões de crédito.',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        lang: 'pt-BR',
        icons: [
          {
            src: 'pwa-192x192.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any'
          },
          {
            src: 'pwa-512x512.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,ico,woff2}'],
        runtimeCaching: []
      }
    })
  ]
});
