import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const isSingleFile = process.env.SINGLEFILE === 'true';

export default defineConfig({
  plugins: isSingleFile ? [viteSingleFile()] : [],
  base: './',
  build: {
    target: 'es2022',
    minify: 'esbuild',
  },
});
