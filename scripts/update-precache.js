// ============================================================================
// UPDATE-PRECACHE.JS - Regenera la lista de archivos y la versión de sw.js
// ============================================================================
// Uso:  node scripts/update-precache.js           actualiza sw.js
//       node scripts/update-precache.js --check   solo comprueba (sale con 1 si no está al día)
//
// La lista sale de lo que carga index.html, así que un archivo nuevo no se puede
// olvidar. La versión es un hash del contenido: cambia si y solo si cambia algo.
// ============================================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const SW_PATH = path.join(ROOT, 'sw.js');
const START = '// <precache> Generado por scripts/update-precache.js: no editar a mano';
const END = '// </precache>';

// Se cargan con fetch() en tiempo de ejecución: no aparecen en index.html
const RUNTIME_FILES = ['templates/readme-content.html'];
const RUNTIME_DIRS = ['data'];

// Opcional y con credenciales: nunca se despliega
const EXCLUDED = ['config.local.js'];

const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');

function listJson(dir) {
    return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(entry => {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) return listJson(rel);
        return entry.name.endsWith('.json') ? [rel] : [];
    });
}

function filesFromIndex() {
    const html = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
    return [...html.matchAll(/<(?:script|link|img)\b[^>]*?\b(?:src|href)="([^"]+)"/g)]
        .map(match => match[1])
        .filter(url => !/^(?:[a-z]+:|\/\/)/i.test(url));
}

function collectFiles() {
    const icons = JSON.parse(read('manifest.json')).icons.map(icon => icon.src);
    const files = [...filesFromIndex(), ...icons, ...RUNTIME_FILES, ...RUNTIME_DIRS.flatMap(listJson)]
        .map(file => file.replace(/^\.?\//, ''))
        .filter(file => !EXCLUDED.includes(file));

    const unique = [...new Set(files)].sort();
    const missing = unique.filter(file => !fs.existsSync(path.join(ROOT, file)));
    if (missing.length) throw new Error(`Archivos que no existen: ${missing.join(', ')}`);
    return unique;
}

function hashFiles(files, swCode) {
    const hash = crypto.createHash('sha256').update(swCode);
    files.forEach(file => {
        let content = fs.readFileSync(path.join(ROOT, file));
        // Mismo resultado en Windows y Linux aunque git cambie los saltos de línea
        if (!/\.png$/.test(file)) content = content.toString('utf8').replace(/\r\n/g, '\n');
        hash.update(file).update(content);
    });
    return hash.digest('hex').slice(0, 10);
}

function main() {
    const current = fs.readFileSync(SW_PATH, 'utf8').replace(/\r\n/g, '\n');
    const from = current.indexOf(START);
    const to = current.indexOf(END);
    if (from === -1 || to === -1) throw new Error('No se encuentran las marcas <precache> en sw.js');

    const files = collectFiles();
    const swCode = current.slice(0, from) + current.slice(to);
    const version = hashFiles(['index.html', ...files], swCode);

    const block = [
        START,
        `const VERSION = '${version}';`,
        'const PRECACHE_URLS = [',
        // './' es index.html
        ["'./'", ...files.map(file => `'${file}'`)].map(line => `    ${line}`).join(',\n'),
        '];',
        ''
    ].join('\n');

    const updated = current.slice(0, from) + block + current.slice(to);
    const bytes = files.reduce((sum, file) => sum + fs.statSync(path.join(ROOT, file)).size, 0);
    const summary = `${files.length + 1} archivos, ${(bytes / 1024 / 1024).toFixed(2)} MB, versión ${version}`;

    if (updated === current) {
        console.log(`✅ sw.js está al día (${summary})`);
    } else if (process.argv.includes('--check')) {
        console.error('❌ sw.js no está al día. Ejecuta: npm run precache');
        process.exit(1);
    } else {
        fs.writeFileSync(SW_PATH, updated);
        console.log(`✅ sw.js actualizado (${summary})`);
    }
}

main();
