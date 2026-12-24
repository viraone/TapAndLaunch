import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Local, gitignored working folders ESLint would otherwise crawl: agent worktrees, the phone/dev build output,
    // and the Supabase CLI's temp folder.
    ".claude/**",
    ".qwen/**",
    ".next-phone/**",
    ".next-test/**",
    "supabase/.temp/**",
    // Gitignored private scripts and notes (some are CommonJS, so `require` is expected there).
    "docs/private/**",
  ]),
]);

export default eslintConfig;
