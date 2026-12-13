import type { OpenApiEndpoint } from '@shared/openApiTypes';

/** Deterministic examples are editable test data, never substitutes for response assertions. */
export function schemaExample(schema: unknown, depth = 0): unknown {
  if (!schema || typeof schema !== 'object' || depth > 12) return null;
  const value = schema as Record<string, unknown>;
  if (value.example !== undefined) return value.example;
  if (value.default !== undefined) return value.default;
  if (Array.isArray(value.enum) && value.enum.length) return value.enum[0];
  if (Array.isArray(value.allOf))
    return Object.assign({}, ...value.allOf.map((item) => schemaExample(item, depth + 1)));
  if (Array.isArray(value.oneOf) || Array.isArray(value.anyOf))
    return schemaExample(((value.oneOf || value.anyOf) as unknown[])[0], depth + 1);
  if (value.type === 'array') return [schemaExample(value.items, depth + 1)];
  if (value.type === 'object' || value.properties) {
    return Object.fromEntries(
      Object.entries((value.properties || {}) as Record<string, unknown>)
        .filter(([key]) => !Array.isArray(value.required) || value.required.includes(key))
        .map(([key, item]) => [key, schemaExample(item, depth + 1)])
    );
  }
  if (value.type === 'integer' || value.type === 'number')
    return typeof value.minimum === 'number' ? Math.max(1, value.minimum) : 1;
  if (value.type === 'boolean') return true;
  if (value.format === 'email') return 'api-test@example.com';
  if (value.format === 'date-time') return '2026-01-01T00:00:00Z';
  if (value.format === 'date') return '2026-01-01';
  if (value.format === 'uuid') return '00000000-0000-4000-8000-000000000001';
  return 'test';
}

export function buildOpenApiContracts(endpoints: OpenApiEndpoint[]) {
  return endpoints.map((endpoint) => {
    let path = endpoint.path;
    const query = new URLSearchParams();
    const headers: Record<string, string> = {};
    for (const param of endpoint.parameters) {
      const sample =
        param.example ??
        (param.type === 'integer' || param.type === 'number'
          ? 1
          : param.type === 'boolean'
            ? true
            : 'test');
      if (param.in === 'path')
        path = path.split(`{${param.name}}`).join(encodeURIComponent(String(sample)));
      if (param.required && param.in === 'query') query.set(param.name, String(sample));
      if (param.required && param.in === 'header') headers[param.name] = String(sample);
      if (param.required && param.in === 'cookie')
        headers.Cookie = [
          headers.Cookie,
          `${encodeURIComponent(param.name)}=${encodeURIComponent(String(sample))}`,
        ]
          .filter(Boolean)
          .join('; ');
    }
    if (query.size) path += `?${query}`;
    const successes = endpoint.responses.filter((response) =>
      /^2(?:\d\d|XX)$/i.test(response.statusCode)
    );
    // A positive smoke request must not silently accept a declared 404/401 error response.
    const statuses = successes.flatMap((response) =>
      /XX/i.test(response.statusCode)
        ? Array.from({ length: 100 }, (_, i) => 200 + i)
        : [Number(response.statusCode)]
    );
    const schemas = Object.fromEntries(
      successes
        .filter((response) => response.schema)
        .map((response) => [response.statusCode, response.schema])
    );
    const body = endpoint.requestBody?.example;
    const contentType = endpoint.requestBody?.contentType;
    if (contentType && body !== undefined) headers['Content-Type'] = contentType;
    return {
      name: `${endpoint.method} ${endpoint.path}`,
      method: endpoint.method,
      path,
      headers,
      body: body ?? null,
      contentType: contentType || null,
      expectedStatuses: statuses.length ? statuses : Array.from({ length: 100 }, (_, i) => 200 + i),
      schemas,
    };
  });
}
