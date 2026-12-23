import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Game rules must stay portable: no UI framework and no transport.
    files: ['lib/game/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['react', 'react-dom', 'next', 'next/*'], message: 'lib/game must stay framework-free.' },
            { group: ['socket.io', 'socket.io-client'], message: 'lib/game must not know about sockets.' },
            { group: ['**/server/*', '**/components/*', '**/app/*'], message: 'lib/game must not depend on outer layers.' },
          ],
        },
      ],
    },
  },
  globalIgnores(['.next/**', 'dist/**', 'next-env.d.ts', 'test-results/**', 'playwright-report/**']),
]);
