import { isBuiltin } from 'node:module'
import { fileURLToPath } from 'node:url'
import dts from 'unplugin-dts/vite'
import { defineConfig } from 'vite'
import { writePublishedDocs } from './scripts/published-docs.ts'

export default defineConfig({
  plugins: [
    {
      name: 'zsl-published-docs',
      closeBundle() {
        writePublishedDocs(fileURLToPath(new URL('./dist', import.meta.url)))
      },
    },
    dts({
      include: ['src'],
      exclude: ['**/*.test.*', '**/*.spec.*', '**/__tests__/**'],
      entryRoot: 'src/zsl',
      outDirs: [
        { dir: 'dist', moduleFormat: 'esm' },
        { dir: 'dist', moduleFormat: 'cjs' },
      ],
    }),
  ],
  build: {
    target: 'node24',
    lib: {
      entry: fileURLToPath(new URL('./src/zsl/index.ts', import.meta.url)),
      formats: ['es', 'cjs'],
      fileName: (format) => (format === 'es' ? 'index.mjs' : 'index.cjs'),
    },
    rolldownOptions: {
      external: isBuiltin,
    },
  },
})
