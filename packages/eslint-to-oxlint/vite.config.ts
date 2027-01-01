import { defineConfig } from 'vite-plus';

export default defineConfig({
  pack: {
    entry: ['src/index.ts', 'src/cli.ts'],
    format: ['esm', 'cjs'],
    platform: 'node',
    target: 'node20',
    clean: true,
    deps: {
      // tsdown <0.23 compatibility: resolve external dependency subpaths.
      // Remove to preserve subpath imports as written (the new default).
      // https://tsdown.dev/options/dependencies#deps-resolvedepsubpath
      resolveDepSubpath: true,
    },
    dts: {
      generator: 'tsrs',
    },
    exports: {
      // import / require 各配自己的声明文件（d.mts / d.cts），
      // 不靠 TS 找同名相邻文件的回退规则。
      customExports(
        exports: Record<
          string,
          string | Record<string, string | { types: string; default: string }>
        >,
      ) {
        for (const entry of Object.values(exports)) {
          if (typeof entry !== 'object' || entry === null) {
            continue;
          }
          for (const condition of ['import', 'require']) {
            const target: unknown = entry[condition];
            if (typeof target === 'string') {
              entry[condition] = {
                types: target.replace(/\.(mjs|cjs)$/, (_m, ext: string) =>
                  ext === 'mjs' ? '.d.mts' : '.d.cts',
                ),
                default: target,
              };
            }
          }
        }
        return exports;
      },
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
  },
});
