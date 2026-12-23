const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('vm');
const { read, readJson, appScripts } = require('./helpers');

test('todos los scripts de index.html tienen sintaxis válida', () => {
    const scripts = appScripts();
    assert.ok(scripts.length > 20);
    scripts.forEach(({ src, module }) => {
        const code = module
            ? read(src).replace(/^export (default )?/gm, '').replace(/^import .*$/gm, '')
            : read(src);
        assert.doesNotThrow(() => new vm.Script(code, { filename: src }));
    });
});

test('ninguna función global se declara dos veces', () => {
    // Los scripts clásicos comparten ámbito: la última declaración anula a las demás
    const seen = new Map();
    const repeated = [];
    appScripts().filter(s => !s.module).forEach(({ src }) => {
        for (const [, name] of read(src).matchAll(/^(?:async )?function (\w+)/gm)) {
            if (seen.has(name)) repeated.push(`${name}: ${seen.get(name)} y ${src}`);
            seen.set(name, src);
        }
    });
    assert.deepEqual(repeated, []);
});

test('el proxy de tiempo real está permitido en la CSP', () => {
    const url = read('config.js').match(/RENFE_PROXY_URL = '([^']+)'/)[1];
    const connect = read('index.html').match(/connect-src ([^;]+)/)[1].split(' ');
    assert.ok(connect.includes(new URL(url).origin));
});

test('vercel.json permite la cámara, necesaria para leer QR', () => {
    const headers = readJson('vercel.json').headers[0].headers;
    assert.match(headers.find(h => h.key === 'Permissions-Policy').value, /camera=\(self\)/);
});
