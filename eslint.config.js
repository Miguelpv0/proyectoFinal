import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['src/assets/vendor/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, L: 'readonly' } // L = Leaflet (src/assets/vendor/leaflet)
    }
  },
  {
    // Se carga como script clásico en el <head> (antes de pintar la página)
    files: ['src/themes/tema-inicial.js'],
    languageOptions: { sourceType: 'script' }
  },
  {
    files: ['tests/**/*.js', 'scripts/**/*.mjs', 'eslint.config.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.node }
  },
  {
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'prefer-const': 'error',
      'no-var': 'error',
      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['error'] }]
    }
  },
  {
    // Herramientas de terminal: su salida es console.log
    files: ['scripts/**/*.mjs'],
    rules: { 'no-console': 'off' }
  }
];
