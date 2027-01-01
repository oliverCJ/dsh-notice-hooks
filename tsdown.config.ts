import { defineConfig } from 'tsdown'

const id = 'dsh-notice-hooks'

export const clientConfig = defineConfig({
  name: `${id}/client`,
  entry: { client: 'src/client/index.ts' },
  outDir: 'lib',
  format: 'cjs',
  platform: 'browser',
  dts: false,
  sourcemap: false,
  clean: false,
  external: ['react', 'react/jsx-runtime', 'react-dom/client'],
  outputOptions: {
    entryFileNames: 'client.js',
    banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(id)}, factory: (require) => {`,
    footer: 'return module.exports; } });',
    intro: 'var module = { exports: {} }; var exports = module.exports;',
  },
})

export const nativeConfig = defineConfig({
  name: `${id}/native-text-file`,
  entry: ['src/native-text-file.ts'],
  format: 'esm',
  platform: 'node',
  outputOptions: { entryFileNames: 'native-text-file.js' },
  outDir: 'lib',
  clean: false,
  dts: false,
  sourcemap: true,
  deps: { alwaysBundle: ['@deepseek-ai/dsh-native-command'] },
})

export default [clientConfig, nativeConfig]
