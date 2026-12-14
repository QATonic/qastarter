import { describe, it, expect, beforeAll } from 'vitest';
import { promises as fs } from 'fs';
import path from 'path';
import { ProjectTemplateGenerator } from '../templates';
import { parseProjectConfiguration } from '../services/configurationService';
import { WizardValidator } from '@shared/validationMatrix';
import type { ProjectConfig } from '@shared/schema';

/**
 * A group ID is a Maven/Gradle coordinate and may contain hyphens, which a
 * Java or Kotlin package cannot. Generated projects must keep the coordinate
 * as given and declare a valid package derived from it.
 */
const GROUP_ID = 'com.my-company.new';
const PACKAGE = 'com.my_company.new_';

const packRoot = path.join(process.cwd(), 'server', 'templates', 'packs');
const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const RESERVED = new Set(['new', 'int', 'class', 'package', 'import', 'fun', 'object', 'is', 'in']);

interface PackCase {
  pack: string;
  config: ProjectConfig;
}

async function jvmPackCases(): Promise<PackCase[]> {
  const cases: PackCase[] = [];
  for (const pack of (await fs.readdir(packRoot)).sort()) {
    const manifestPath = path.join(packRoot, pack, 'manifest.json');
    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8').catch(() => '{}'));
    const combo = manifest.supportedCombination;
    if (!combo || !['java', 'kotlin'].includes(combo.language)) continue;
    const patterns = WizardValidator.getAvailableTestingPatternsForFramework(
      combo.framework,
      combo.language
    );
    for (const testingPattern of patterns.length ? patterns : [undefined]) {
      cases.push({
        pack: `${pack} (${testingPattern ?? 'default'})`,
        config: {
          ...combo,
          projectName: 'group-id-check',
          groupId: GROUP_ID,
          testingPattern,
          cloudDeviceFarm: 'none',
          includeSampleTests: true,
          cicdTool: 'github-actions',
        } as ProjectConfig,
      });
    }
  }
  return cases;
}

describe('group IDs with hyphens and reserved words', () => {
  let generator: ProjectTemplateGenerator;
  let cases: PackCase[];

  beforeAll(async () => {
    generator = new ProjectTemplateGenerator(packRoot);
    cases = await jvmPackCases();
  });

  it('covers every Java and Kotlin pack', () => {
    const packs = new Set(cases.map((c) => c.pack.split(' ')[0]));
    expect(packs.size).toBeGreaterThanOrEqual(15);
  });

  it('keeps the group ID as the build coordinate and declares a valid package', async () => {
    const problems: string[] = [];
    for (const { pack, config } of cases) {
      // Same path as the HTTP API, CLI and MCP: parse (and sanitize), then render.
      const parsed = await parseProjectConfiguration({ ...config }, 'group-id-test');
      expect(parsed.groupId).toBe(GROUP_ID);
      const files = await generator.generateProject(parsed);

      let declared = 0;
      for (const file of files) {
        const isSource = /\.(java|kt|scala)$/.test(file.path);
        if (isSource) {
          const pkg = file.content.match(/^\s*package\s+([\w.]+)\s*;?\s*$/m)?.[1];
          if (pkg) {
            declared++;
            if (!pkg.startsWith(PACKAGE)) problems.push(`${pack}: ${file.path} declares ${pkg}`);
            const bad = pkg.split('.').filter((s) => !IDENTIFIER.test(s) || RESERVED.has(s));
            if (bad.length) problems.push(`${pack}: ${file.path} has invalid segment(s) ${bad}`);
            const dir = pkg.replace(/\./g, '/');
            if (!file.path.replace(/\\/g, '/').includes(`/${dir}/`))
              problems.push(`${pack}: ${file.path} is not under ${dir}/`);
          }
        }
        // Outside build coordinates the hyphenated form must never appear:
        // it would be a package or class reference Java cannot resolve.
        const coordinateFile =
          /(^|\/)(pom\.xml|build\.gradle(\.kts)?|gradle\.properties|settings\.gradle(\.kts)?|README\.md)$/.test(
            file.path
          );
        if (!coordinateFile && file.content.includes('my-company'))
          problems.push(`${pack}: ${file.path} references the hyphenated group ID`);
        // Android's namespace and applicationId are package names, even in build files.
        if (typeof file.content !== 'string') continue; // binary, e.g. gradle-wrapper.jar
        for (const [, key, value] of file.content.matchAll(
          /\b(namespace|applicationId)\s*=?\s*["']([^"']*my[-_]company[^"']*)["']/g
        )) {
          if (value !== PACKAGE) problems.push(`${pack}: ${file.path} sets ${key} to ${value}`);
        }
      }
      if (!declared) problems.push(`${pack}: no package declarations found`);

      const pom = files.find((f) => f.path === 'pom.xml');
      const gradle = files.find((f) => /^(app\/)?build\.gradle(\.kts)?$/.test(f.path));
      const coordinate = pom
        ? pom.content.match(/<groupId>([^<]+)<\/groupId>/)?.[1]
        : gradle?.content.match(/^group\s*=\s*['"]([^'"]+)['"]/m)?.[1];
      if (coordinate !== undefined && coordinate !== GROUP_ID)
        problems.push(`${pack}: build coordinate is ${coordinate}`);
    }
    expect(problems).toEqual([]);
    // Generates every Java/Kotlin pack in every pattern (~40 projects).
  }, 60_000);
});
