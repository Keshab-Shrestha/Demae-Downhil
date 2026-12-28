import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained dist/index.html that opens without a server.
export default defineConfig({ plugins: [viteSingleFile()] });
