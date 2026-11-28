import { defineConfig } from 'vite';

// Bundles the syntax checker (src/cli/check.ts) with mermaid into docs/cli/check.mjs,
// so `mermaid-md-viewer check` runs on Node with no installed dependencies.
// Runs after the SvelteKit build, which rewrites docs/.
export default defineConfig({
  build: {
    emptyOutDir: false,
    minify: true,
    outDir: 'docs/cli',
    rollupOptions: {
      output: { entryFileNames: 'check.mjs', inlineDynamicImports: true }
    },
    ssr: 'src/cli/check.ts',
    target: 'node20'
  },
  ssr: { noExternal: true }
});
