import { coverageConfigDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'jsdom',
        globals: true,
        coverage: {
            provider: 'v8',
            reporter: ['text', 'lcov'],
            thresholds: {
                lines: 95,
                functions: 95,
                branches: 90,
                statements: 95,
            },
            // src/index.ts is a pure re-export barrel (no logic); src/internal/types.ts is
            // types-only (no runtime code) — same "exclude non-logic files" convention as the
            // core repo's vitest.config.ts (src/compat/**, examples/**).
            exclude: [...coverageConfigDefaults.exclude, '**/*.ghost.ts', 'src/index.ts', 'src/internal/types.ts'],
        },
    },
});
