const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { read } = require('./helpers');

const loadWorker = async () => (await import(
    'data:text/javascript,' + encodeURIComponent(read('worker/renfe-proxy.js'))
)).default;

const APP = 'https://navirea.vercel.app';
const ask = async (query, origin, method = 'GET') => (await loadWorker()).fetch({
    method,
    url: `https://proxy.example/${query}`,
    headers: new Headers(origin ? { Origin: origin } : {})
});

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

test('solo atiende a los dominios autorizados y no consulta el origen para el resto', async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return new Response('{}'); };

    for (const origin of [null, 'https://otra-web.example', `${APP}.otra.example`]) {
        for (const query of ['?feed=flota', '?feed=incidencias']) {
            assert.equal((await ask(query, origin)).status, 403);
        }
    }
    assert.equal((await ask('', 'https://otra-web.example', 'OPTIONS')).status, 403);
    assert.equal(calls, 0);
});

test('devuelve el feed en UTF-8 y con CORS a la app', async () => {
    globalThis.fetch = async () => new Response(Buffer.from('{"e":"LOGROÑO"}', 'latin1'));
    const res = await ask('?feed=flota', APP);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), APP);
    assert.deepEqual(await res.json(), { e: 'LOGROÑO' });
});

test('responde 400, 405 y 502 cuando corresponde', async () => {
    globalThis.fetch = async () => { throw new Error('sin red'); };
    assert.equal((await ask('?feed=otro', APP)).status, 400);
    assert.equal((await ask('?feed=flota', APP, 'POST')).status, 405);
    assert.equal((await ask('?feed=flota', APP)).status, 502);
    assert.equal((await ask('?feed=incidencias', APP)).status, 502);
    assert.equal((await ask('', APP, 'OPTIONS')).status, 204);
});

test('distingue "sin incidencias" de una página que no entiende', async () => {
    globalThis.fetch = async () => new Response('<h1>Acceso denegado</h1>');
    assert.equal((await ask('?feed=incidencias', APP)).status, 502);

    const tabs = ['General', 'Andalucía', 'Aragón', 'Asturias', 'Cantabria', 'Navarra', 'Madrid']
        .map(t => `<li>${t}</li>`).join('');
    const page = body => async () => new Response(`<h1>Estado de la red</h1>${tabs}${body}`);

    globalThis.fetch = page('<p>Más información sobre avisos</p>');
    assert.deepEqual((await (await ask('?feed=incidencias', APP)).json()).incidencias, []);

    globalThis.fetch = page('<p>Navarra / Aragón</p><p>Corte en la línea</p><p>Detalle</p><p>Más información sobre avisos</p>');
    const { incidencias } = await (await ask('?feed=incidencias', APP)).json();
    assert.equal(incidencias.length, 1);
    assert.deepEqual(incidencias[0].regiones, ['Navarra', 'Aragón']);
    assert.equal(incidencias[0].titulo, 'Corte en la línea');
});
