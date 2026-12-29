import assert from 'node:assert/strict';
import test from 'node:test';
import { api, createRequest } from '../src/api.mjs';

function tab() {
  const data = new Map();
  return {
    getItem: k => data.get(k),
    setItem: (k,v) => data.set(k,v),
    removeItem: k => data.delete(k),
  };
}

test('respuesta perdida: conserva la clave por cuenta y datos hasta confirmar', async t => {
  const storage = tab();
  const body = {text:'20 notebooks'};
  const keys = [];
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    keys.push(options.headers['Idempotency-Key']);
    if (keys.length === 1) throw new TypeError('offline');
    return Response.json({id:'ok'});
  });
  await assert.rejects(createRequest('a',body,storage), /misma|mismos/);
  assert.equal(keys.length,1);
  await createRequest('b',body,storage);
  await createRequest('a',{text:'2 notebooks'},storage);
  await createRequest('a',body,storage);
  await createRequest('a',body,storage);
  assert.ok(keys[0]);
  assert.equal(keys[0],keys[3]);
  assert.equal(new Set(keys).size,4);
});

test('recupera lecturas transitorias y nunca reenvía decisiones ni órdenes', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    calls.push(options.method);
    return calls.length === 2 ? Response.json({ok:true}) : Response.json({}, {status:503});
  });
  assert.deepEqual(await api('/api/dashboard'),{ok:true});
  for (const action of ['decision','order']) {
    await assert.rejects(api('/api/requests/1/'+action,{body:{}}), /confirmar/);
  }
  assert.deepEqual(calls,['GET','GET','POST','POST']);
});

test('no reintenta errores de permisos', async t => {
  const mock = t.mock.method(globalThis,'fetch',async () => Response.json({detail:'Acceso denegado'}, {status:403}));
  await assert.rejects(api('/api/dashboard'), /Acceso denegado/);
  assert.equal(mock.mock.callCount(),1);
});
