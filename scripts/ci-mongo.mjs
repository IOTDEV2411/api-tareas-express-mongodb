// Arranca un MongoDB temporal, ejecuta un comando con MONGO_URL apuntando a él y lo apaga al terminar.
//
// Uso:  node scripts/ci-mongo.mjs <comando> [argumentos...]
//
// Lo usa la CI: el runner del GitLab del curso tiene el ejecutor "shell" (sin Docker) y no puede levantar
// MongoDB como `services:`. mongodb-memory-server-core descarga el binario oficial de `mongod`: es un
// MongoDB real, no una simulación. En local los tests usan el MongoDB instalado (npm test).
// Adaptado de TAREA_01 (1.1.50-lista-tareas).

import { spawn } from 'node:child_process';
import { MongoMemoryServer } from 'mongodb-memory-server-core';

const [command, ...args] = process.argv.slice(2);
if (!command) {
  console.error('Uso: node scripts/ci-mongo.mjs <comando> [argumentos...]');
  process.exit(2);
}

const mongo = await MongoMemoryServer.create();
const url = mongo.getUri();
console.log(`[ci-mongo] MongoDB temporal en marcha en ${url}`);

// En Windows, `npm` es un .cmd y solo se puede lanzar a través de una shell. En Linux (la CI) no hace falta.
const isWindows = process.platform === 'win32';
const quote = (arg) => (/[\s"]/.test(arg) ? `"${arg.replace(/"/g, '\\"')}"` : arg);

const exitCode = await new Promise((resolve) => {
  const options = {
    stdio: 'inherit',
    env: { ...process.env, MONGO_URL: url, MONGO_DB_TEST: 'tasks_test' },
  };
  const child = isWindows
    ? spawn([command, ...args].map(quote).join(' '), { ...options, shell: true })
    : spawn(command, args, options);
  child.on('error', (error) => {
    console.error(`[ci-mongo] No se pudo ejecutar "${command}": ${error.message}`);
    resolve(1);
  });
  child.on('exit', (code, signal) => resolve(code ?? (signal ? 1 : 0)));
});

await mongo.stop();
console.log(`[ci-mongo] MongoDB detenido; el comando terminó con código ${exitCode}`);
process.exit(exitCode);
