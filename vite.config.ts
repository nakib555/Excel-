import { defineConfig, Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import fs from "fs";

const ReactCompilerConfig = {
  target: '19' 
};

const pruneLargeAuditAssetsPlugin = (): Plugin => ({
  name: 'prune-large-audit-assets',
  closeBundle() {
    for (const rel of ['dist/assets/aistudio', 'dist/.playwright-cli']) {
      const target = path.resolve(rel);
      if (fs.existsSync(target)) {
        fs.rmSync(target, { recursive: true, force: true });
      }
    }
  },
});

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
    ),
    pruneLargeAuditAssetsPlugin(),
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