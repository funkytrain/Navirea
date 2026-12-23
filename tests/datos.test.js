const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT, readJson, loadScripts, plain } = require('./helpers');

const { ConfigValidator, SeatQuery } = loadScripts([
    'src/utils/config-validator.js', 'src/utils/seat-query.js'
]);

const trains = fs.readdirSync(path.join(ROOT, 'data/trains')).map(f => readJson(`data/trains/${f}`));

test('los trenes de serie se pueden dibujar y tienen identificadores seguros', () => {
    assert.ok(trains.length >= 6);
    trains.forEach(train => {
        assert.ok(ConfigValidator.isUsableTrainModel(train), train.name);
        assert.ok(ConfigValidator.hasSafeIds(train), train.name);
    });
});

test('las paradas de cada ruta existen en stops.json', () => {
    const names = new Set(readJson('data/stops.json').map(s => s.full));
    const missing = Object.entries(readJson('data/train-routes.json'))
        .flatMap(([n, stops]) => stops.filter(s => !names.has(s)).map(s => `${n}: ${s}`));
    assert.deepEqual(missing, []);
});

test('un modelo propio admite 20 coches y rechaza 21', () => {
    const model = n => ({
        id: 'custom_1', name: 'Prueba',
        coaches: Array.from({ length: n }, (_, i) => ({
            id: `C${i + 1}`, name: `C${i + 1}`, layout: [{ type: 'seats', positions: [[1, 2]] }]
        }))
    });
    assert.equal(ConfigValidator.validateTrainModel(model(20)).valid, true);
    assert.equal(ConfigValidator.validateTrainModel(model(21)).valid, false);
});

test('parseKey separa coche, variante y asiento aunque lleven guion', () => {
    const cases = [
        ['C1-12', false, { coach: 'C1', variant: null, seat: '12' }],
        ['C1-PMR-97', false, { coach: 'C1', variant: null, seat: 'PMR-97' }],
        ['C1-A-12', true, { coach: 'C1', variant: 'A', seat: '12' }],
        ['C1-A-PMR-126', true, { coach: 'C1', variant: 'A', seat: 'PMR-126' }],
        ['C1-A-D1-L', true, { coach: 'C1', variant: 'A', seat: 'D1-L' }]
    ];
    cases.forEach(([key, variants, expected]) =>
        assert.deepEqual(plain(SeatQuery.parseKey(key, variants)), expected));
});

test('un asiento PMR se encuentra por su número', () => {
    const found = SeatQuery.seatByNumber({ 'C2-PMR-97': { enlace: true } }, '97');
    assert.equal(found.key, 'C2-PMR-97');
});
