import { isBuiltin } from 'node:module'
import { fileURLToPath } from 'node:url'
import dts from 'unplugin-dts/vite'
import { defineConfig } from 'vite'
import { writePublishedDocs } from './scripts/published-docs.ts'

export default defineConfig(({ mode }) => {
  const cjs = mode === 'cjs'
  const index = fileURLToPath(new URL('./src/zsl/index.ts', import.meta.url))
  const exclude = ['**/*.test.*', '**/*.spec.*', '**/__tests__/**']
  if (cjs) exclude.push('src/monaco/**', 'src/zsl/monaco.ts')
  return {
    plugins: [
      !cjs && {
        name: 'zsl-published-docs',
        closeBundle() {
          writePublishedDocs(fileURLToPath(new URL('./dist', import.meta.url)))
        },
      },
      dts({
        include: ['src'],
        exclude,
        entryRoot: 'src/zsl',
        outDirs: [{ dir: 'dist', moduleFormat: cjs ? 'cjs' : 'esm' }],
      }),
    ],
    build: {
      emptyOutDir: !cjs,
      target: 'node24',
      lib: {
        entry: cjs
          ? index
          : {
              index,
              monaco: fileURLToPath(
                new URL('./src/zsl/monaco.ts', import.meta.url),
              ),
            },
        formats: [cjs ? 'cjs' : 'es'],
        fileName: (_format, entryName) =>
          cjs ? 'index.cjs' : `${entryName}.mjs`,
      },
      rolldownOptions: {
        external: isBuiltin,
      },
    },
  }
})
