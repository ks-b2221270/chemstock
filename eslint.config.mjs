import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// eslint-config-next 16 は flat config をそのまま返すので、FlatCompat を使わずに読み込む（#55）
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", ".local-dev/**", "docs/ui-mockup/figma-plugin/**", "next-env.d.ts"]),
]);

export default eslintConfig;
