/// <reference types="vite/client" />

// ─── Build-time constants injected by vite.config.ts ────────────────────────
// Source: Cloudflare Pages environment variables (CF_PAGES_COMMIT_SHA,
// CF_PAGES_BRANCH) + npm_package_version + new Date() at build time.
// In local dev these fall back to "local" / "dev" / current timestamp / "0.0.0".
declare const __COMMIT_SHA__:  string;
declare const __CF_BRANCH__:   string;
declare const __BUILD_TIME__:  string;
declare const __APP_VERSION__: string;
