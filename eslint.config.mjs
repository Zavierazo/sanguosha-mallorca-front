import globals from "globals";
import tseslint from "typescript-eslint";
import pluginReact from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";


/** @type {import('eslint').Linter.Config[]} */
export default [
  { ignores: ["dist/**", "build/**", "node_modules/**"] },
  {files: ["**/*.{js,mjs,cjs,ts,jsx,tsx}"]},
  {languageOptions: { globals: globals.browser }},
  ...tseslint.configs.recommended,
  {
    ...pluginReact.configs.flat.recommended,
    settings: { react: { version: "detect" } }
  },
  /*
   * Sólo las dos reglas clásicas de hooks, a propósito. La configuración
   * recomendada del plugin (v7) trae además las del React Compiler, mucho más
   * estrictas, y adoptarlas es un trabajo aparte.
   *
   * exhaustive-deps va como aviso: una omisión deliberada se silencia en su
   * línea con `-- motivo`; un aviso sin silenciar es un posible fallo
   * pendiente de revisar, no ruido.
   */
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
];
