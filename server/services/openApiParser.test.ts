import { afterAll, describe, expect, it } from 'vitest';
import { shutdownOpenApiParser, validateOpenApiContent } from './openApiParser';

afterAll(() => shutdownOpenApiParser());

const spec = (ref: string) =>
  JSON.stringify({
    openapi: '3.0.3',
    info: { title: 'References', version: '1.0.0' },
    paths: {
      '/pets': {
        post: {
          requestBody: { content: { 'application/json': { schema: { $ref: ref } } } },
          responses: { '200': { description: 'OK' } },
        },
      },
    },
    components: { schemas: { Pet: { type: 'object', properties: { name: { type: 'string' } } } } },
  });

describe('isolated OpenAPI parsing', () => {
  it.each([
    'file:///tmp/private.json',
    'http://127.0.0.1/schema',
    'https://example.com/schema',
    './schema.json',
  ])('rejects external references: %s', async (ref) => {
    await expect(validateOpenApiContent(spec(ref))).rejects.toThrow('External OpenAPI references');
  });

  it('continues resolving references within the document', async () => {
    const api = await validateOpenApiContent(spec('#/components/schemas/Pet'));
    expect(
      (api as import('openapi-types').OpenAPIV3.Document).paths?.['/pets']?.post?.requestBody
    ).toMatchObject({
      content: { 'application/json': { schema: { properties: { name: { type: 'string' } } } } },
    });
  });

  it('parses YAML as data instead of a filename', async () => {
    await expect(
      validateOpenApiContent('openapi: 3.0.3\ninfo: {title: Test, version: 1.0.0}\npaths: {}')
    ).resolves.toMatchObject({ openapi: '3.0.3', paths: {} });
  });

  it('terminates parser work at its deadline', async () => {
    await expect(validateOpenApiContent(spec('#/components/schemas/Pet'), 0)).rejects.toThrow(
      'timed out'
    );
  });

  it('replaces a worker terminated at its deadline', async () => {
    await expect(validateOpenApiContent(spec('#/components/schemas/Pet'), 0)).rejects.toThrow(
      'timed out'
    );
    await expect(validateOpenApiContent(spec('#/components/schemas/Pet'))).resolves.toMatchObject({
      openapi: '3.0.3',
    });
  });

  it('reuses warm workers so repeated parses are fast', async () => {
    await validateOpenApiContent(spec('#/components/schemas/Pet'));
    const started = performance.now();
    for (let i = 0; i < 5; i++) {
      await validateOpenApiContent(spec('#/components/schemas/Pet'));
    }
    expect((performance.now() - started) / 5).toBeLessThan(500);
  });

  it('handles concurrent parses and keeps their results apart', async () => {
    const titles = Array.from({ length: 8 }, (_, i) => `API ${i}`);
    const results = await Promise.all(
      titles.map((title) =>
        validateOpenApiContent(
          JSON.stringify({ openapi: '3.0.3', info: { title, version: '1.0.0' }, paths: {} })
        )
      )
    );
    expect(results.map((api) => api.info.title)).toEqual(titles);
  });

  it('keeps rejecting bad input after successful parses', async () => {
    await validateOpenApiContent(spec('#/components/schemas/Pet'));
    await expect(validateOpenApiContent('openapi: [unclosed')).rejects.toThrow();
    await expect(validateOpenApiContent(spec('./schema.json'))).rejects.toThrow(
      'External OpenAPI references'
    );
  });
});
