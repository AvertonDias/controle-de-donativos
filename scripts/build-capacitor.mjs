import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const apiDir = path.join(root, 'src', 'app', 'api');
const backupDir = path.join(root, '.capacitor-api-backup');
const nextDir = path.join(root, '.next');
const outDir = path.join(root, 'out');

function restoreApiDir() {
  if (fs.existsSync(backupDir)) {
    if (!fs.existsSync(apiDir)) {
      fs.renameSync(backupDir, apiDir);
    } else {
      fs.rmSync(backupDir, { recursive: true, force: true });
    }
  }
}

process.on('SIGINT', () => {
  restoreApiDir();
  process.exit(1);
});
process.on('SIGTERM', () => {
  restoreApiDir();
  process.exit(1);
});

try {
  // Se houver backup residual de execução interrompida, restaura antes de iniciar
  restoreApiDir();

  // Limpa builds anteriores para garantir exportação estática limpa
  if (fs.existsSync(nextDir)) {
    fs.rmSync(nextDir, { recursive: true, force: true });
  }
  if (fs.existsSync(outDir)) {
    fs.rmSync(outDir, { recursive: true, force: true });
  }

  // Oculta rotas /api temporariamente durante o export estático do Capacitor
  if (fs.existsSync(apiDir)) {
    fs.renameSync(apiDir, backupDir);
  }

  console.log('Gerando build estático do Next.js para Capacitor (out/)...');
  execSync('npx next build', {
    cwd: root,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      CAPACITOR_BUILD: 'true',
    },
  });
} finally {
  // Garante restauração imediata de src/app/api mesmo se houver erro
  restoreApiDir();
}

console.log('Sincronizando arquivos compilados com o projeto Android...');
execSync('npx cap sync android', {
  cwd: root,
  stdio: 'inherit',
});

console.log('Build e sincronização Android concluídos com sucesso.');
