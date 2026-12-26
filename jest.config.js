export default {
  testEnvironment: 'node',
  testMatch: ['**/src/__tests__/**/*.test.js'],
  // Node ejecuta los módulos ES directamente: no hace falta Babel.
  transform: {},
  collectCoverage: true,
  // index.js también cuenta, aunque los tests no lo ejecuten: así el porcentaje global es honesto.
  collectCoverageFrom: ['src/**/*.js', '!src/__tests__/**'],
  coverageReporters: ['text', 'text-summary', 'cobertura'],
  coverageThreshold: {
    global: { lines: 60 },
  },
};
