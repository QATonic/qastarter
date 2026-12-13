import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import type { OpenAPI } from 'openapi-types';
import { MAX_SPEC_BYTES } from './openApiFetch';

const require = createRequire(import.meta.url);

// Keep parsing and dereferencing off the HTTP event loop. Parser workers are
// long-lived so they load swagger-parser and js-yaml once, but each worker
// still has no external resolvers, a bounded heap/stack, handles one spec at a
// time, and is terminated (and later replaced) if a parse misses its deadline.
const parserSource = `
const { parentPort, workerData } = require('node:worker_threads');
const yaml = require(workerData.yamlPath);
const Parser = require(workerData.parserPath);

// One worker parses many untrusted specs. Snapshot the shared built-ins and
// ask to be replaced if a parse ever changes them, so no spec can leave state
// behind (prototype pollution) for a later parse to observe.
const guarded = [Object, Array, Function, String, Number, Boolean, RegExp, Promise, Error, Map, Set, JSON]
  .flatMap((builtin) => (builtin.prototype ? [builtin, builtin.prototype] : [builtin]));
const describe = (target) =>
  new Map(Reflect.ownKeys(target).map((key) => [key, Object.getOwnPropertyDescriptor(target, key)]));
const baseline = guarded.map(describe);
function builtinsIntact() {
  return guarded.every((target, index) => {
    const before = baseline[index];
    const after = describe(target);
    if (after.size !== before.size || !Object.isExtensible(target)) return false;
    for (const [key, d] of after) {
      const b = before.get(key);
      if (!b || !Object.is(b.value, d.value) || b.get !== d.get || b.set !== d.set) return false;
    }
    return true;
  });
}

async function parse(content) {
  const document = yaml.load(content, { schema: yaml.JSON_SCHEMA });
  if (!document || typeof document !== 'object' || Array.isArray(document)) {
    throw new Error('OpenAPI specification must be an object');
  }
  const visited = new WeakSet();
  const pending = [{ value: document, depth: 0 }];
  let nodes = 0;
  while (pending.length) {
    const { value, depth } = pending.pop();
    if (!value || typeof value !== 'object' || visited.has(value)) continue;
    if (++nodes > 100000 || depth > 100) throw new Error('OpenAPI spec is too complex');
    visited.add(value);
    if ('$ref' in value && (typeof value.$ref !== 'string' || !value.$ref.startsWith('#'))) {
      throw new Error('External OpenAPI references are not supported; bundle the spec first');
    }
    for (const child of Object.values(value)) pending.push({ value: child, depth: depth + 1 });
  }
  return Parser.validate(document, {
    resolve: { external: false, file: false, http: false },
    dereference: { circular: false },
  });
}

parentPort.on('message', ({ id, content }) => {
  parse(content).then(
    (api) => parentPort.postMessage({ id, api, recycle: !builtinsIntact() }),
    (error) =>
      parentPort.postMessage({
        id,
        error: error && error.message ? error.message : String(error),
        recycle: !builtinsIntact(),
      })
  );
});
`;

type ParseResult = { id: number; error?: string; api?: OpenAPI.Document; recycle?: boolean };

interface Job {
  id: number;
  content: string;
  deadlineMs: number;
  resolve: (api: OpenAPI.Document) => void;
  reject: (error: Error) => void;
}

interface ParserWorker {
  worker: Worker;
  job?: Job;
  timer?: ReturnType<typeof setTimeout>;
  jobsHandled: number;
  dead: boolean;
}

const DEFAULT_TIMEOUT_MS = 15_000;
/** Recycle a worker after this many parses so heap growth cannot accumulate. */
const MAX_JOBS_PER_WORKER = 200;
/** Parses waiting for a free worker before new requests are refused. */
const MAX_QUEUED_JOBS = 100;

function positiveIntFromEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

const poolSize = positiveIntFromEnv(
  'OPENAPI_PARSER_WORKERS',
  Math.max(1, Math.min(2, availableParallelism() - 1))
);

const workers: ParserWorker[] = [];
const queue: Job[] = [];
let nextJobId = 1;
let workerPaths: { parserPath: string; yamlPath: string } | undefined;

function retire(entry: ParserWorker): void {
  if (entry.dead) return;
  entry.dead = true;
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = undefined;
  const index = workers.indexOf(entry);
  if (index !== -1) workers.splice(index, 1);
  void entry.worker.terminate();
}

/** Fail the worker's in-flight job and discard the worker; a new one is created on demand. */
function failWorker(entry: ParserWorker, error: Error): void {
  if (entry.dead) return;
  const job = entry.job;
  entry.job = undefined;
  retire(entry);
  job?.reject(error);
  drainQueue();
}

function createWorker(): ParserWorker {
  workerPaths ??= {
    parserPath: require.resolve('@apidevtools/swagger-parser'),
    yamlPath: require.resolve('js-yaml'),
  };
  const worker = new Worker(parserSource, {
    eval: true,
    workerData: workerPaths,
    resourceLimits: { maxOldGenerationSizeMb: 128, stackSizeMb: 4 },
  });
  // An idle parser must never keep the process alive; a pending job's deadline timer does.
  worker.unref();
  const entry: ParserWorker = { worker, jobsHandled: 0, dead: false };

  worker.on('message', (result: ParseResult) => {
    const job = entry.job;
    if (entry.dead || !job || result.id !== job.id) return;
    clearTimeout(entry.timer);
    entry.timer = undefined;
    entry.job = undefined;
    entry.jobsHandled++;
    if (result.recycle || entry.jobsHandled >= MAX_JOBS_PER_WORKER) retire(entry);
    if (result.error) job.reject(new Error(result.error));
    else job.resolve(result.api!);
    drainQueue();
  });
  worker.on('error', (error) => failWorker(entry, error));
  worker.on('exit', (code) => {
    failWorker(entry, new Error(`OpenAPI parser exited before completion (${code})`));
  });

  workers.push(entry);
  return entry;
}

function dispatch(entry: ParserWorker, job: Job): void {
  entry.job = job;
  entry.timer = setTimeout(
    () => failWorker(entry, new Error(`OpenAPI parse timed out after ${job.deadlineMs} ms`)),
    job.deadlineMs
  );
  entry.worker.postMessage({ id: job.id, content: job.content });
}

function drainQueue(): void {
  while (queue.length) {
    const idle = workers.find((entry) => !entry.dead && !entry.job);
    const entry = idle ?? (workers.length < poolSize ? createWorker() : undefined);
    if (!entry) return;
    dispatch(entry, queue.shift()!);
  }
}

export function validateOpenApiContent(
  content: string,
  timeoutMs?: number
): Promise<OpenAPI.Document> {
  if (Buffer.byteLength(content, 'utf8') > MAX_SPEC_BYTES) {
    return Promise.reject(new Error('OpenAPI spec exceeds 5 MB'));
  }
  if (queue.length >= MAX_QUEUED_JOBS) {
    return Promise.reject(new Error('OpenAPI parser is busy; try again shortly'));
  }
  const configuredTimeout = Number(process.env.OPENAPI_PARSE_TIMEOUT_MS || DEFAULT_TIMEOUT_MS);
  const deadlineMs =
    timeoutMs ??
    (Number.isFinite(configuredTimeout) && configuredTimeout > 0
      ? configuredTimeout
      : DEFAULT_TIMEOUT_MS);
  return new Promise((resolve, reject) => {
    queue.push({ id: nextJobId++, content, deadlineMs, resolve, reject });
    drainQueue();
  });
}

/** Terminate all parser workers (tests and graceful shutdown). Pending parses are rejected. */
export async function shutdownOpenApiParser(): Promise<void> {
  const error = new Error('OpenAPI parser shut down');
  for (const job of queue.splice(0)) job.reject(error);
  for (const entry of [...workers]) {
    const job = entry.job;
    entry.job = undefined;
    retire(entry);
    job?.reject(error);
  }
}
