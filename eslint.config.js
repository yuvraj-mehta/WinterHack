import js from "@eslint/js";
import globals from "globals";
export default [
  {
    ...js.configs.recommended,
    files: ["**/*.js", "**/*.jsx"],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": [
        "error",
        { args: "none", varsIgnorePattern: "^[A-Z]" },
      ],
    },
  },
];
