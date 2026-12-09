// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig, type LovableViteTanstackOptions } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";
import { fileURLToPath } from "node:url";

// Load private .env.local values into the local Vite server process. These names
// are not VITE_-prefixed and are never exposed to browser code.
const localEnv = loadEnv("development", process.cwd(), "");
for (const name of ["MONGODB_URI", "MONGODB_DB_NAME", "RESEND_API_KEY", "AUTH_EMAIL_FROM", "APP_URL"]) {
  if (localEnv[name] && !process.env[name]) process.env[name] = localEnv[name];
}

export default defineConfig({
  vite: {
    resolve: {
      // The Worker build otherwise resolves tr46's package import to unenv's
      // Node punycode shim instead of the installed npm package.
      alias: [{ find: "punycode/", replacement: fileURLToPath(new URL("./node_modules/punycode/punycode.js", import.meta.url)) }],
    },
  },
  nitro: {
    alias: {
      "punycode/": fileURLToPath(new URL("./node_modules/punycode/punycode.js", import.meta.url)),
    },
  } as unknown as NonNullable<LovableViteTanstackOptions["nitro"]>,
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    server: { entry: "server" },
  },
});
