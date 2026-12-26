import js from '@eslint/js';
import yml from 'eslint-plugin-yml';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', 'coverage/', '.npm/', '.cache/', '.claude/'] },
  {
    files: ['**/*.js', '**/*.mjs'],
    ...js.configs.recommended,
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/__tests__/**/*.js'],
    languageOptions: { globals: globals.jest },
  },
  // Una clave YAML duplicada es un error de sintaxis para el parser: el lint falla.
  ...yml.configs['flat/recommended'],
  {
    files: ['**/*.yml', '**/*.yaml'],
    rules: {
      'yml/indent': ['error', 2],
      'yml/no-empty-mapping-value': 'error',
      'yml/no-multiple-empty-lines': ['error', { max: 1 }],
      'yml/no-tab-indent': 'error',
    },
  },
];
