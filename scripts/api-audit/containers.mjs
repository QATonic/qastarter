import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';

const run = path.resolve(process.env.API_AUDIT_RUN || 'tmp/api-audit/20261026');
const projects = JSON.parse(await fs.readFile(path.join(run, 'container-inventory.json'), 'utf8'));
const config = path.join(run, 'docker-client');
await fs.mkdir(config, { recursive: true });
await fs.mkdir(path.join(run, 'container-logs'), { recursive: true });
await fs.writeFile(path.join(config, 'config.json'), JSON.stringify({ auths: {} }));
const output = path.join(run, 'container-results.json');
const results = await fs.readFile(output, 'utf8').then(JSON.parse).catch(() => []);
for (const project of projects) {
  const previous = results.find(row => row.id === project.id);
  if (process.env.API_AUDIT_PACK && !process.env.API_AUDIT_PACK.split(',').some(part => project.pack.includes(part))) continue;
  if (previous && process.env.API_AUDIT_RETRY !== 'true') continue;
  const context = path.join(run, 'container-projects', project.id);
  const logFile = path.join(run, 'container-logs', `${project.id}.log`);
  const handle = await fs.open(logFile, previous ? 'a' : 'w');
  const args = ['--config', config, '--host', 'npipe:////./pipe/dockerDesktopLinuxEngine',
    'build', '--progress=plain', '-t', `qastarter-api-audit:${project.id}`, context];
  console.log(`START ${project.pack}`);
  const started = Date.now();
  const child = spawn('docker', args, { windowsHide: true, stdio: ['ignore', handle.fd, handle.fd] });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, 240_000);
  const code = await new Promise(resolve => {
    child.once('error', error => { handle.writeFile(String(error)); resolve(-1); });
    child.once('close', resolve);
  });
  clearTimeout(timer);
  await handle.close();
  const result = { id: project.id, pack: project.pack, status: code === 0 && !timedOut ? 'passed' : 'failed',
    code, timedOut, seconds: Math.round((Date.now() - started) / 1000), log: path.relative(run, logFile), scope: 'pristine ZIP image build; container runtime not checked' };
  if (previous) { result.previousAttempt = previous; results[results.findIndex(row => row.id === project.id)] = result; } else results.push(result);
  await fs.writeFile(output, JSON.stringify(results, null, 2));
  console.log(`${result.status.toUpperCase()} ${project.pack} (${result.seconds}s)`);
}
