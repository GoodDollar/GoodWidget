import { defineConfig } from 'tsup'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    element: 'src/element.ts',
    register: 'src/register.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  tsconfig: 'tsconfig.build.json',
  external: ['react', 'react-dom', 'react-native', 'react-native-web'],
  // Token icons ship inside the bundle: the widget embeds into third-party pages
  // where relative asset URLs do not resolve and remote ones may be blocked.
  loader: { '.png': 'dataurl' },
})
