import assert from 'node:assert/strict';
import test from 'node:test';
import { auditLabel } from '../src/audit.mjs';
import { onRequest } from '../functions/api/[[path]].js';

test('distingue cuentas homónimas en el historial anterior y el nuevo', () => {
  const buyer = 'google:12345678';
  const actor = 'Ana';
  for (const event of ['REQUESTED', 'ORDERED']) {
    assert.equal(auditLabel({event, actor}, buyer), 'Comprador · cuenta …5678 · Ana');
  }
  for (const event of ['APPROVED', 'REJECTED']) {
    assert.equal(auditLabel({event, actor, actor_id:'google:87654321'}, buyer),
      'Aprobador · cuenta …4321 · Ana');
  }
  assert.equal(auditLabel({actor, actor_id:buyer, actor_role:'buyer'}, 'google:999999'),
    'Comprador · cuenta …5678 · Ana');
  assert.equal(auditLabel({event:'EVALUATED', actor:'Sistema'}, buyer), 'Sistema');
});

test('la sesión no depende del catálogo y no le transmite credenciales', async t => {
  const env = {API_ORIGIN:'https://api.example', QUOTES_HEALTH_URL:'https://catalog.example/health'};
  const calls = [];
  const tasks = [];
  t.mock.method(globalThis, 'fetch', async (target, options) => {
    calls.push([target, options]);
    if (target === env.QUOTES_HEALTH_URL) throw new Error('Catálogo suspendido');
    return Response.json({mode:'google'});
  });
  const request = new Request('https://web.example/api/auth/session', {headers:{cookie:'demo=1'}});
  const result = await onRequest({request, env, waitUntil:task=>tasks.push(task)});
  await Promise.all(tasks);
  assert.equal(result.status, 200);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], [env.QUOTES_HEALTH_URL, {redirect:'error'}]);
  assert.equal(calls[1][0].headers.get('cookie'), 'demo=1');
  assert.equal(calls[1][1].redirect, 'manual');
  await onRequest({request:new Request('https://web.example/api/requests',{method:'POST'}), env});
  assert.equal(calls.length, 3);
});

test('sin QUOTES_HEALTH_URL no dispara llamadas a un catálogo hardcodeado', async t => {
  const env = {API_ORIGIN:'https://api.example'};
  const calls = [];
  const tasks = [];
  t.mock.method(globalThis, 'fetch', async (target, options) => {
    calls.push([target, options]);
    return Response.json({mode:'google'});
  });
  const request = new Request('https://web.example/api/auth/session');
  const result = await onRequest({request, env, waitUntil:task=>tasks.push(task)});
  await Promise.all(tasks);
  assert.equal(result.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0].url, 'https://api.example/api/auth/session');
  assert.equal(tasks.length, 0);
});

test('devuelve 503 JSON sin caché si API_ORIGIN falla', async t => {
  const env = {API_ORIGIN:'https://api.example'};
  t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('network down');
  });
  const request = new Request('https://web.example/api/dashboard');
  const result = await onRequest({request, env});
  assert.equal(result.status, 503);
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  const body = await result.json();
  assert.equal(typeof body.detail, 'string');
  assert.ok(body.detail.length > 0);
});
