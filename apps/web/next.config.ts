import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
import { BASE_POLICY } from "./src/lib/script-policy";
import { SITE_URL } from "./src/lib/site";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Sent with every answer: only this app may frame its pages, and browsers keep to https once they have seen it. Pages get a fuller policy in src/proxy.ts. */
const PROTECTION = [
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "Content-Security-Policy", value: BASE_POLICY },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
];

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  outputFileTracingRoot: root,
  turbopack: {
    root,
    // Browser tests run with a stand-in voice session and company website: no LiveKit server, owner or WordPress (e2e/global-setup.ts).
    resolveAlias: process.env.PREPWON_FAKE_VOICE ? { "@/lib/voice-call": "./e2e/fake-voice.ts", "@/lib/server/site-fetch": "./e2e/fake-site-fetch.ts" } : undefined,
  },
  transpilePackages: ["@prepwon/auth", "@prepwon/crm", "@prepwon/db", "@prepwon/domain", "@prepwon/models"],
  // libSQL loads a native binding at runtime; keep it out of the server bundle.
  serverExternalPackages: ["@libsql/client", "libsql"],
  // Types are checked by `npm run typecheck` (TypeScript 7), not by next build.
  typescript: { ignoreBuildErrors: true },
  async headers() {
    return [{ source: "/:path*", headers: PROTECTION }];
  },
  async redirects() {
    return [
      // This address is the app; /app sends signed-out people to /sign-in.
      { source: "/", destination: "/app", permanent: false },
      // The website's pages are at its own address (repo prepwon-site).
      ...["/product", "/who-its-for", "/integrations", "/start"].map((source) => ({
        source,
        destination: SITE_URL + source,
        permanent: true,
      })),
      { source: "/pricing", destination: `${SITE_URL}/start`, permanent: false },
      // The Windows app: its installer, and where installed copies look for a new version.
      ...["Prepwon-Setup.exe", "latest.yml"].map((file) => ({
        source: `/desktop/${file}`,
        destination: `https://github.com/hamchowderr/prepwon/releases/latest/download/${file}`,
        permanent: false,
      })),
      // The pre-call report was called the brief.
      { source: "/app/brief", destination: "/app/report", permanent: true },
    ];
  },
};

export default config;
