import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// eslint-config-next 16 は flat config をそのまま返すので、FlatCompat を使わずに読み込む（#55）
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // eslint-config-next 16 で増えた React Compiler 向けのルール。既存の 4 か所（描画中の Date.now()、effect 内の setState）が当たる。
    // 直すと動作が変わるため #55 では警告に留め、画面の分割（#58）で直す。
    rules: { "react-hooks/purity": "warn", "react-hooks/set-state-in-effect": "warn" },
  },
  globalIgnores([".next/**", ".local-dev/**", "docs/ui-mockup/figma-plugin/**", "next-env.d.ts"]),
]);

export default eslintConfig;
