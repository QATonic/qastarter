// Deterministic audit target. Unknown routes intentionally return 404.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const log = path.resolve('tmp/api-audit/fixture-requests.jsonl');
const names = ['Leanne Graham', 'Ervin Howell', 'Clementine Bauch'];
const users = Array.from({ length: 10 }, (_, index) => ({
  id: index + 1, name: names[index] || `User ${index + 1}`,
  username: `user${index + 1}`, email: `user${index + 1}@example.test`,
  address: { city: 'Audit City', street: 'Test Street', zipcode: '12345' },
  phone: '1234567890', website: 'example.test', company: { name: 'Audit Company' },
}));
fs.mkdirSync(path.dirname(log), { recursive: true });
const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  let body = {};
  try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { /* malformed input */ }
  fs.appendFileSync(log, JSON.stringify({ time: new Date().toISOString(), method: request.method, path: url.pathname }) + '\n');
  let status = 200;
  let result;
  if (url.pathname === '/health') result = { status: 'ok' };
  else if (url.pathname === '/graphql' && request.method === 'POST') {
    const query = body.query || '';
    result = { data: query.includes('company') ? { company: { name: 'SpaceX', founder: 'Elon Musk' } }
      : query.includes('rocket(') ? { rocket: { id: 'falcon9', name: 'Falcon 9' } }
      : query.includes('rockets') ? { rockets: [{ id: 'falcon9', name: 'Falcon 9' }] }
      : { launches: [{ id: '1', mission_name: 'Audit launch' }] } };
  } else if (/^\/api\/users\/\d+$/.test(url.pathname)) {
    const id = Number(url.pathname.split('/').pop());
    result = { data: { id, email: `user${id}@example.test`, first_name: 'Audit', last_name: 'User' } };
  } else if (url.pathname === '/api/users' && request.method === 'POST') {
    status = 201; result = { ...body, id: '11', createdAt: new Date().toISOString() };
  } else if (/^\/users(?:\/-?\d+)?$/.test(url.pathname)) {
    const id = Number(url.pathname.split('/')[2]);
    if (request.method === 'GET') {
      if (url.pathname === '/users') result = users;
      else if (id >= 1 && id <= 10) result = users[id - 1];
      else { status = 404; result = {}; }
    } else if (request.method === 'POST') { status = 201; result = { ...body, id: 11 }; }
    else if (request.method === 'PUT' || request.method === 'PATCH') result = { ...body, id };
    else if (request.method === 'DELETE') result = {};
    else { status = 405; result = {}; }
  } else { status = 404; result = { error: 'Unknown audit route' }; }
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(result));
});
server.listen(53441, '127.0.0.1', () => console.log('API audit fixture: http://127.0.0.1:53441'));
