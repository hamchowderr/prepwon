import { build } from 'esbuild';

/**
 * One file with this app, the workspace packages it uses (they import each
 * other without file extensions, which Node cannot run as they are) and their
 * npm packages. libSQL loads a native binding, so it stays in node_modules.
 */
await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['@libsql/client', 'libsql'],
  plugins: [
    {
      // Mastra's browser tools bring in Playwright, which reads its own files as it loads. Nothing here opens a browser.
      name: 'no-browser',
      setup(b) {
        b.onResolve({ filter: /^playwright-core/ }, ({ path }) => ({ path, namespace: 'no-browser' }));
        b.onLoad({ filter: /.*/, namespace: 'no-browser' }, () => ({ contents: 'module.exports = {}' }));
      },
    },
  ],
  // CommonJS packages inside the bundle still call require, __dirname and __filename.
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url); const __filename = import.meta.filename; const __dirname = import.meta.dirname;",
  },
  logLevel: 'warning',
});
