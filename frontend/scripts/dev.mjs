import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import electron from 'electron';

const server = await createServer({ server: { host: '127.0.0.1', port: 5173, strictPort: true } });
await server.listen();
const url = server.resolvedUrls.local[0];
console.log('AI TeamLead · Vite', url);
const child = spawn(electron, ['.'], {
  stdio: 'inherit', env: { ...process.env, TEAMLEAD_DEV_URL: url }
});
process.once('SIGINT', () => child.kill());
process.once('SIGTERM', () => child.kill());
child.once('close', async code => { await server.close(); process.exitCode = code ?? 0; });
