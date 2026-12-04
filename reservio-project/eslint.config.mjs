import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  { settings: { next: { rootDir: ["apps/client", "apps/server", "apps/catalogue"] } } },
  // No module may reach another module's tables or internal classes.
  // A module imports another only through its public index.ts.
  {
    files: ["apps/server/app/**/*.{ts,tsx}"],
    ignores: ["apps/server/app/modules/bootstrap.ts", "apps/server/app/modules/shared/db.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        // Database access only through modules/shared/db.ts, where each module asks for its own schema.
        paths: [{ name: "@supabase/supabase-js", message: "Use db(\"<your module's schema>\") from modules/shared/db.ts." }],
        patterns: [{
          group: ["../*/internal", "../../*/internal", "**/modules/*/internal", "../*/adapters/*", "**/modules/*/adapters/*"],
          message: "Import another module only through its public index (modules/<module>/index.ts).",
        }],
      }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    "**/.next/**",
    "**/out/**",
    "**/build/**",
    "**/next-env.d.ts",
  ]),
]);

export default eslintConfig;
