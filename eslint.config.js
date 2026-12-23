const js = require("@eslint/js");
const globals = require("globals");

const warnRecommended = Object.fromEntries(
    Object.entries(js.configs.recommended.rules).map(([rule, setting]) => [
        rule,
        setting === "error" || setting === 2
            ? "warn"
            : Array.isArray(setting) && (setting[0] === "error" || setting[0] === 2)
                ? ["warn", ...setting.slice(1)]
                : setting,
    ])
);

module.exports = [
    {
        ignores: ["node_modules/**", ".expo/**", "android/**", "ios/**", "dist/**", "patches/**"],
    },
    {
        files: ["**/*.{js,jsx}"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            parserOptions: { ecmaFeatures: { jsx: true } },
            globals: { ...globals.browser, ...globals.node, __DEV__: "readonly" },
        },
        rules: {
            ...warnRecommended,
            "no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
            "no-console": "off",
        },
    },
    {
        files: ["babel.config.js", "metro.config.js", "eslint.config.js"],
        languageOptions: { sourceType: "commonjs", globals: { ...globals.node } },
    },
];
