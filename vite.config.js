import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/@firebase/firestore') || id.includes('/firebase/firestore')) {
            return 'vendor-firebase-firestore';
          }
          if (id.includes('/@firebase/auth') || id.includes('/firebase/auth')) {
            return 'vendor-firebase-auth';
          }
          if (id.includes('/firebase/') || id.includes('/@firebase/')) {
            return 'vendor-firebase-core';
          }
          if (id.includes('/@vis.gl/react-google-maps/')) {
            return 'vendor-maps';
          }
          if (id.includes('/lucide-react/')) {
            return 'vendor-icons';
          }
          if (
            id.includes('/jsqr/') ||
            id.includes('/qrcode-generator/') ||
            id.includes('/signature_pad/') ||
            id.includes('/dompurify/')
          ) {
            return 'vendor-tools';
          }
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/scheduler/')
          ) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
  optimizeDeps: {
    entries: ['index.html'],
    exclude: [
      'firebase-admin',
      'firebase-admin/app',
      'firebase-admin/auth',
      'firebase-admin/firestore',
      'drizzle-orm',
      'drizzle-orm/pg-core',
      'drizzle-orm/node-postgres',
      'drizzle-kit',
      'pg',
      'dotenv',
      'express',
      'tsx',
      'web-push',
    ],
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    watch: {
      ignored: [
        '**/src/db/**',
        '**/src/server/**',
        '**/src/middleware/**',
        '**/src/lib/firebase-admin.ts',
      ],
    },
  },
});
