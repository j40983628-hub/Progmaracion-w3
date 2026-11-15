import { spawn } from 'node:child_process';
import path from 'node:path';

const procs = [];

const lanzar = (etiqueta, scriptArgs, cwd = process.cwd()) => {
  const hijo = spawn(process.execPath, scriptArgs, {
    cwd,
    stdio: 'inherit',
  });
  hijo.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[${etiqueta}] finalizó con código ${code}`);
    }
  });
  procs.push(hijo);
  return hijo;
};

console.log('Iniciando API PW2 (puerto 3000) y SPA/PWA Vue 3 (puerto 5173)...');
lanzar('api', ['index.js'], path.resolve('server'));
lanzar('web', [path.resolve('node_modules/vite/bin/vite.js')]);

const cerrar = () => {
  for (const p of procs) {
    if (!p.killed) p.kill();
  }
  process.exit(0);
};

process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
