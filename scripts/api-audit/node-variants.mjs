// Reuse dependencies only when the generated package manifests are identical.
// Junctions and outputs stay inside the ignored audit directory.
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';

const run = path.resolve('tmp/api-audit/20261026');
const inventory = JSON.parse(await fs.readFile(path.join(run, 'inventory.json'), 'utf8'));
const results = [];
for (const project of inventory.projects) {
  const config = project.config;
  if (project.download !== 'passed' || !project.categories.includes('runtime') || !['javascript', 'typescript'].includes(config.language)) continue;
  const baseline = inventory.projects.find(p => p.pack === project.pack && p.categories.includes('baseline'));
  const reporterProbe = ['allure', 'jest-html'].includes(config.reportingTool) && config.testingPattern === baseline.config.testingPattern;
  const compileProbe = config.language === 'typescript' && ['bdd', 'contract-testing'].includes(config.testingPattern) && !config.reportingTool && config.framework === 'supertest';
  if (!reporterProbe && !compileProbe) continue;
  const folder = path.join(run, 'projects', project.id);
  const baselineFolder = path.join(run, 'projects', baseline.id);
  const expected = await fs.readFile(path.join(baselineFolder, 'package.json'), 'utf8');
  const actual = await fs.readFile(path.join(folder, 'package.json'), 'utf8');
  if (actual !== expected) throw new Error(`Dependency graph differs: ${project.pack} ${project.id}`);
  await fs.symlink(path.join(baselineFolder, 'node_modules'), path.join(folder, 'node_modules'), 'junction').catch(error => { if (error.code !== 'EEXIST') throw error; });
  const label = reporterProbe ? 'reporter-probe' : 'pattern-compile';
  const logFile = path.join(run, 'logs', `${project.id}-${label}.log`);
  const log = await fs.open(logFile, 'w');
  const args = reporterProbe ? [path.join(folder, 'node_modules/jest/bin/jest.js'), '--runInBand']
    : [path.join(folder, 'node_modules/typescript/bin/tsc'), '--noEmit'];
  const child = spawn(process.execPath, args, { cwd: folder, windowsHide: true, stdio: ['ignore', log.fd, log.fd], env: { ...process.env, GRAPHQL_URL: 'http://127.0.0.1:53441/graphql' } });
  const timer = setTimeout(() => child.kill(), 120_000);
  const code = await new Promise(resolve => { child.once('error', () => resolve(-1)); child.once('close', resolve); });
  clearTimeout(timer);
  await log.close();
  results.push({ id: project.id, pack: project.pack, pattern: config.testingPattern, reporter: config.reportingTool, label, code, log: path.relative(run, logFile), dependencyReuse: 'identical package.json; baseline node_modules junction' });
  await fs.writeFile(path.join(run, 'node-variant-results.json'), JSON.stringify(results, null, 2));
  console.log(project.pack, config.testingPattern, config.reportingTool || 'none', label, code);
}
