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
    watch: {
      ignored: ['**/.aistudio/**', '**/dist/**', '**/.playwright-cli/**'],
    },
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