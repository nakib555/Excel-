import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

const ReactCompilerConfig = {
  target: '19' 
};

export default defineConfig(({ command }) => ({
  plugins: [
    react(
      command === 'build'
        ? {
            babel: {
              plugins: [
                ["babel-plugin-react-compiler", ReactCompilerConfig],
              ],
            },
          }
        : undefined
    )
  ],
  server: {
    host: '0.0.0.0',
    port: 3000,
    warmup: {
      clientFiles: ['./index.tsx', './app/AppRoot.tsx', './components/Grid.tsx'],
    },
    watch: {
      ignored: ['**/.aistudio/**', '**/dist/**', '**/.playwright-cli/**'],
    },
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-data-grid',
      'hyperformula',
      '@formulajs/formulajs',
      'framer-motion',
      'lucide-react',
      'zustand',
      'zundo',
      'xlsx',
    ],
  },
  base: '/',
  resolve: {
    alias: {
      "@": path.resolve("./"),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
}));