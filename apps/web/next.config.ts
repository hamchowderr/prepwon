import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

const config: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: root,
  turbopack: { root },
  transpilePackages: ["@prepwon/auth", "@prepwon/crm", "@prepwon/db", "@prepwon/domain", "@prepwon/models"],
  // libSQL loads a native binding at runtime; keep it out of the server bundle.
  serverExternalPackages: ["@libsql/client", "libsql"],
  // Types are checked by `npm run typecheck` (TypeScript 7), not by next build.
  typescript: { ignoreBuildErrors: true },
  // Prepwon is in beta with no pricing; old links land on the start page.
  async redirects() {
    return [
      { source: "/pricing", destination: "/start", permanent: false },
      // The pre-call report was called the brief.
      { source: "/app/brief", destination: "/app/report", permanent: true },
    ];
  },
};

export default config;
