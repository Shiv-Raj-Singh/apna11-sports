import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    // Nest constructor DI needs design:paramtypes metadata — esbuild
    // drops it; SWC emits it (same as tsc emitDecoratorMetadata).
    swc.vite({
      jsc: {
        parser: { syntax: "typescript", decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
  test: { environment: "node", testTimeout: 30000 },
});
