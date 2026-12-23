const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const readJson = file => JSON.parse(read(file));

/** Ejecuta scripts clásicos de la app en un `window` mínimo y lo devuelve. */
function loadScripts(files, globals = {}) {
    const window = { ...globals };
    window.window = window;
    const context = vm.createContext(Object.assign(window, { console }));
    files.forEach(file => vm.runInContext(read(file), context, { filename: file }));
    return window;
}

/** Copia a objetos normales: los creados en otro contexto no son comparables. */
const plain = value => JSON.parse(JSON.stringify(value));

/** Scripts que carga index.html, en orden. */
function appScripts() {
    const html = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
    return [...html.matchAll(/<script\b([^>]*)\bsrc="([^"]+)"([^>]*)>/g)]
        .map(([, before, src, after]) => ({ src, module: /type="module"/.test(before + after) }))
        .filter(({ src }) => !src.startsWith('vendor/') && src !== 'config.local.js');
}

module.exports = { ROOT, read, readJson, loadScripts, plain, appScripts };
