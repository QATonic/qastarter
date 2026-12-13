import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const run = path.resolve('tmp/api-audit/20261026');
const projects = JSON.parse(await fs.readFile(path.join(run, 'container-inventory.json'), 'utf8'));
const builds = JSON.parse(await fs.readFile(path.join(run, 'container-results.json'), 'utf8'));
const prefix = ['--config', path.join(run, 'docker-client'), '--host', 'npipe:////./pipe/dockerDesktopLinuxEngine'];
const fixture = `qastarter-api-fixture-${Date.now()}`;
const results = [];
async function docker(args, logFile, timeout = 180_000) {
  const log = await fs.open(logFile, 'a');
  const child = spawn('docker', [...prefix, ...args], { windowsHide: true, stdio: ['ignore', log.fd, log.fd] });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeout);
  const code = await new Promise(resolve => { child.once('error', () => resolve(-1)); child.once('close', resolve); });
  clearTimeout(timer);
  await log.close();
  return { code, timedOut, status: code === 0 && !timedOut ? 'passed' : 'failed' };
}
const setupLog = path.join(run, 'container-logs', 'fixture.log');
try {
  const setup = await docker(['run', '-d', '--name', fixture,
    '-v', `${path.resolve('scripts/api-audit/fixture.mjs')}:/audit/fixture.mjs:ro`,
    '-w', '/audit', 'node:24.21.0-bookworm-slim', 'node', '/audit/fixture.mjs'], setupLog);
  if (setup.status !== 'passed') throw new Error('Docker fixture setup failed; inspect fixture.log');
  let ready = false;
  for (let attempt = 0; attempt < 15; attempt++) {
    const health = await docker(['exec', fixture, 'node', '-e',
      "fetch('http://127.0.0.1:53441/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"], setupLog, 10_000);
    if (health.status === 'passed') { ready = true; break; }
    await delay(1000);
  }
  if (!ready) throw new Error('Docker fixture health check failed');
  for (const project of projects) {
    if (!builds.some(row => row.id === project.id && row.status === 'passed')) continue;
    const name = `qastarter-api-test-${project.id}-${Date.now()}`;
    const log = path.join(run, 'container-logs', `${project.id}-runtime.log`);
    const row = { id: project.id, pack: project.pack, log: path.relative(run, log), scope: 'unchanged built image; shared localhost network namespace with deterministic fixture' };
    console.log(`START runtime ${project.pack}`);
    try {
      row.test = await docker(['run', '--name', name, '--network', `container:${fixture}`, `qastarter-api-audit:${project.id}`], log);
      const artifacts = path.join(run, 'container-runtime-artifacts', project.id);
      await fs.mkdir(artifacts, { recursive: true });
      for (const directory of ['TestResults', 'target/surefire-reports', 'build/test-results']) {
        const destination = path.join(artifacts, directory);
        await fs.mkdir(path.dirname(destination), { recursive: true });
        await docker(['cp', `${name}:/app/${directory}`, destination], log, 10_000);
      }
      console.log(`${row.test.status.toUpperCase()} runtime ${project.pack}`);
    } finally {
      await docker(['rm', '-f', name], log, 10_000);
      results.push(row);
      await fs.writeFile(path.join(run, 'container-runtime-results.json'), JSON.stringify(results, null, 2));
    }
  }
} finally {
  await docker(['rm', '-f', fixture], setupLog, 10_000);
}
