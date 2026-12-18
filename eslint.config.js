const expoConfig = require('eslint-config-expo/flat');
const { defineConfig } = require('eslint/config');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['functions/**', 'node_modules/**', '.expo/**'],
    settings: {
      'import/resolver': {
        typescript: true,
        node: true,
      },
    },
  },
]);