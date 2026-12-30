import js from "@eslint/js";
import tseslint from "typescript-eslint";

// Lints the server code only. `template/` is a separate Next.js project that is
// copied into each generated site, with its own package.json; it is not linted here.
export default tseslint.config(
  { ignores: ["dist/**", "node_modules/**", "template/**", "_local/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
);
