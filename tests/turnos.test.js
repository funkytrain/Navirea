const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readJson, loadScripts, plain } = require('./helpers');

const { TurnData } = loadScripts(['src/utils/turn-data.js']);
const models = { 463: readJson('data/trains/train-463.json') };

test('un turno importado solo conserva campos conocidos y claves seguras', () => {
    const raw = JSON.parse(`{
        "trainModel": "463", "trainNumber": "<b>1</b>", "extra": 1,
        "seatData": {
            "C1-10": { "stop": { "full": "Tafalla" }, "enlace": true, "otro": 1 },
            "C1-<img>": { "enlace": true },
            "__proto__": { "enlace": true }
        },
        "incidents": { "C1-D1-L": { "type": "<x>", "note": 5 } }
    }`);
    const turn = plain(TurnData.sanitize(raw, models));

    assert.equal(turn.trainNumber, null);
    assert.equal('extra' in turn, false);
    assert.deepEqual(turn.seatData, {
        'C1-10': { stop: { full: 'Tafalla', abbr: 'TAF' }, enlace: true }
    });
    assert.deepEqual(turn.incidents, { 'C1-D1-L': { type: 'wc', broken: true, note: '5' } });
});

test('un turno de un modelo desconocido se rechaza', () => {
    assert.throws(() => TurnData.sanitize({ trainModel: 'constructor' }, models), /no reconocido/);
    assert.throws(() => TurnData.sanitize([], models));
});
