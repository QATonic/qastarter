import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';

const root = path.resolve(process.argv[2] || '.');
const typed = process.argv[3] === 'typescript';
const source = path.join(root, 'utils', `testDataFactory.${typed ? 'ts' : 'js'}`);
let namespace;
if (typed) {
  const code = ts.transpileModule(await fs.readFile(source, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: createRequire(source) }, { filename: source });
  namespace = exports;
} else namespace = await import(pathToFileURL(source).href);
const factory = namespace.TestDataFactory || namespace.default?.TestDataFactory || namespace.default;
for (const method of ['randomUsername', 'randomEmail', 'randomUUID']) {
  const value = factory[method]();
  if (typeof value !== 'string' || !value.length) throw new Error(`Invalid factory output: ${method}`);
}
console.log('Factory utility: username, email and UUID generation passed');
