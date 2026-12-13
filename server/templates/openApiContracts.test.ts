import { describe, expect, it } from 'vitest';
import { buildOpenApiContracts, schemaExample } from './openApiContracts';

describe('OpenAPI executable contracts', () => {
  it('builds a concrete request and rejects documented error statuses for a positive case', () => {
    const [contract] = buildOpenApiContracts([
      {
        method: 'GET',
        path: '/users/{id}',
        operationId: 'user',
        summary: 'Read user',
        tags: [],
        parameters: [
          { name: 'id', in: 'path', required: true, type: 'integer', example: 7 },
          { name: 'active', in: 'query', required: true, type: 'boolean', example: true },
        ],
        requestBody: null,
        responses: [
          { statusCode: '200', description: 'OK', schema: { type: 'object', required: ['id'] } },
          { statusCode: '404', description: 'Missing user' },
        ],
      },
    ]);
    expect(contract.path).toBe('/users/7?active=true');
    expect(contract.expectedStatuses).toEqual([200]);
    expect(contract.expectedStatuses).not.toContain(404);
    expect(contract.schemas['200']).toEqual({ type: 'object', required: ['id'] });
  });

  it('uses supplied examples and generates required JSON body fields', () => {
    expect(schemaExample({ type: 'string', example: 'chosen-value' })).toBe('chosen-value');
    expect(
      schemaExample({
        type: 'object',
        required: ['email'],
        properties: {
          email: { type: 'string', format: 'email' },
          optional: { type: 'string' },
        },
      })
    ).toEqual({ email: 'api-test@example.com' });
  });
});
