// ============================================================================
// UNITS-470.JS - Unidades guardadas del tren 470
// ============================================================================

// ============================================================
// SISTEMA DE UNIDADES DEL TREN 470
// ============================================================

const TRAIN_470_UNITS_KEY = 'train470Units';

let _470longPressTimer = null;
let _470longPressActivated = false;

function train470LongPressStart(e) {
    e.preventDefault();
    _470longPressActivated = false;
    _470longPressTimer = setTimeout(() => {
        _470longPressActivated = true;
        _470longPressTimer = null;
        const selector = document.getElementById('train-selector');
        if (selector) selector.classList.add('hidden');
        open470UnitsModal();
    }, 500);
}

function train470LongPressEnd(e, wasPointerUp) {
    if (_470longPressTimer) {
        clearTimeout(_470longPressTimer);
        _470longPressTimer = null;
        // Fue tap corto: seleccionar tren normalmente
        if (wasPointerUp && !_470longPressActivated) {
            selectTrain('470');
            toggleTrainSelector();
        }
    }
    _470longPressActivated = false;
}

const DEFAULT_470_UNITS = {
    '470085': { C1: 'A', C2: 'A', C3: 'A' },
    '470094': { C1: 'A', C2: 'A', C3: 'D' },
    '470110': { C1: 'A', C2: 'A', C3: 'D' },
    '470124': { C1: 'A', C2: 'A', C3: 'D' },
    '470140': { C1: 'B', C2: 'A', C3: 'D' },
    '470177': { C1: 'E', C2: 'E', C3: 'E' },
    '470203': { C1: 'E', C2: 'E', C3: 'E' },
    '470238': { C1: 'E', C2: 'B', C3: 'A' },
};

function load470Units() {
    try {
        const raw = localStorage.getItem(TRAIN_470_UNITS_KEY);
        return raw ? JSON.parse(raw) : { ...DEFAULT_470_UNITS };
    } catch (e) {
        return { ...DEFAULT_470_UNITS };
    }
}

function save470Units(units) {
    try {
        localStorage.setItem(TRAIN_470_UNITS_KEY, JSON.stringify(units));
    } catch (e) {
        console.warn('Error al guardar unidades 470', e);
    }
}

function delete470Unit(unitName) {
    const units = load470Units();
    delete units[unitName];
    save470Units(units);
    render470UnitsList();
}

/**
 * Cuenta los asientos registrados bajo una combinación de variantes.
 * Las keys de las series con variantes llevan la variante dentro (C1-A-12), así que los datos de una
 * unidad siguen en seatData aunque dejen de pintarse al cambiar de unidad.
 * @param {Object} variants - { C1: 'A', C2: 'B', ... }
 * @returns {number}
 */
function countSeatsForVariants(variants) {
    return Object.keys(state.seatData || {}).filter(key => {
        const parts = key.split('-');
        if (parts.length < 3) return false;
        return variants[parts[0]] === parts[1];
    }).length;
}

/**
 * Borra de seatData los asientos que pertenecen a la combinación de variantes dada.
 * Se usa al cambiar de unidad: cada unidad es un tren físico distinto y no debe
 * conservar el estado de la anterior.
 * @param {Object} variants - { C1: 'A', C2: 'B', ... }
 */
function clearSeatsForVariants(variants) {
    Object.keys(state.seatData || {}).forEach(key => {
        const parts = key.split('-');
        if (parts.length >= 3 && variants[parts[0]] === parts[1]) {
            delete state.seatData[key];
        }
    });
}

function apply470Unit(unitName) {
    const units = load470Units();
    const variants = units[unitName];
    if (!variants) return;
    if (state.selectedTrain !== "470") {
        selectTrain("470");
    }

    const variantesAnteriores = { ...getCoachVariants("470") };
    const mismaUnidad = Object.keys(variants)
        .every(c => variantesAnteriores[c] === variants[c]);

    if (!mismaUnidad) {
        const marcados = countSeatsForVariants(variantesAnteriores);
        if (marcados > 0) {
            let msg = `¿Cargar la unidad ${unitName}?\n\n`;
            msg += `⚠️ SE BORRARÁN los ${marcados} asiento(s) registrados en la unidad anterior.\n\n`;
            msg += 'ℹ️ El resumen de la jornada se conserva.\n\n';
            msg += '¿Continuar?';
            if (!confirm(msg)) return;
        }
        pushUndo(`Cargar unidad 470 ${unitName}`);
        clearSeatsForVariants(variantesAnteriores);
    }

    setCoachVariants("470", variants);
    saveCoachVariants("470");
    saveData();
    render();
    close470UnitsModal();
    showToast(`Unidad ${unitName} cargada`);
}

function open470UnitsModal() {
    const existing = document.getElementById('modal-470-units');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'modal-470-units';
    modal.className = 'units470-overlay';
    modal.innerHTML = `
        <div class="units470-modal modal">
            <div class="units470-header">
                <h3>Unidades 470</h3>
                <button class="units470-close-btn" onclick="close470UnitsModal()">✕</button>
            </div>
            <div class="units470-search-wrap">
                <input
                    id="units470-search"
                    class="units470-search"
                    type="text"
                    placeholder="Ej: 470.157"
                    oninput="render470UnitsList()"
                    autocomplete="off"
                    autocorrect="off"
                    spellcheck="false"
                />
            </div>
            <div id="units470-list" class="units470-list"></div>
            <div class="units470-io-row">
                <button class="units470-io-btn" onclick="export470Units()" title="Exportar todas las unidades a un fichero JSON">⬆ Exportar</button>
                <button class="units470-io-btn" onclick="document.getElementById('units470-import-input').click()" title="Importar unidades desde un fichero JSON">⬇ Importar</button>
                <input type="file" id="units470-import-input" accept=".json" style="display:none" onchange="import470Units(this)">
            </div>
            <button class="units470-save-btn" onclick="save470CurrentUnit()">
                Guardar configuración actual
            </button>
        </div>
    `;
    modal.addEventListener('click', e => {
        if (e.target === modal) close470UnitsModal();
    });
    document.body.appendChild(modal);
    lockBodyScroll();
    render470UnitsList();
    setTimeout(() => document.getElementById('units470-search')?.focus(), 100);
}

function close470UnitsModal() {
    const modal = document.getElementById('modal-470-units');
    if (modal) modal.remove();
    unlockBodyScroll();
}

function render470UnitsList() {
    const list = document.getElementById('units470-list');
    if (!list) return;

    const query = (document.getElementById('units470-search')?.value || '').trim().toLowerCase();
    const units = load470Units();
    const entries = Object.entries(units).filter(([name]) =>
        !query || name.toLowerCase().includes(query)
    );

    if (entries.length === 0) {
        const msg = query
            ? `<div class="units470-empty">No hay unidades que coincidan con "<strong>${escapeHtml(query)}</strong>".<br>Usa el botón de abajo para guardar la configuración actual con ese nombre.</div>`
            : `<div class="units470-empty">No hay unidades guardadas todavía.<br>Configura las variantes y usa el botón de abajo para guardar.</div>`;
        list.innerHTML = msg;
        return;
    }

    list.innerHTML = entries
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, variants]) => {
            const variantsSummary = Object.entries(variants)
                .map(([c, v]) => `${c}:${v}`)
                .join(' · ');
            const safeId = encodeURIComponent(name);
            const tieneNota = typeof getMaterialNote === 'function' && getMaterialNote(name);
            return `
            <div class="units470-item">
                <button class="units470-item-load" onclick="apply470Unit(decodeURIComponent('${safeId}'))">
                    <span class="units470-item-name">${escapeHtml(name)}${tieneNota ? ' <span class="units470-note-dot" title="Tiene notas">●</span>' : ''}</span>
                    <span class="units470-item-variants">${escapeHtml(variantsSummary)}</span>
                </button>
                <button class="units470-item-note ${tieneNota ? 'has-note' : ''}"
                        onclick="openMaterialNoteEditor(decodeURIComponent('${safeId}'), render470UnitsList)"
                        title="${tieneNota ? 'Editar notas' : 'Añadir notas'}">✎</button>
                <button class="units470-item-delete" onclick="confirm470UnitDelete(decodeURIComponent('${safeId}'))" title="Eliminar">✕</button>
            </div>`;
        })
        .join('');
}

function confirm470UnitDelete(unitName) {
    if (confirm(`¿Eliminar la unidad "${unitName}"?`)) {
        delete470Unit(unitName);
    }
}

function save470CurrentUnit() {
    const input = document.getElementById('units470-search');
    const rawName = (input?.value || '').trim();

    if (!rawName) {
        showToast('Introduce un número de unidad (ej: 470.157)');
        input?.focus();
        return;
    }

    const units = load470Units();
    const variantsCopy = { ...getCoachVariants("470") };

    if (units[rawName]) {
        if (!confirm(`La unidad "${rawName}" ya existe. ¿Sobreescribir?`)) return;
    }

    units[rawName] = variantsCopy;
    save470Units(units);
    render470UnitsList();
    showToast(`Unidad ${rawName} guardada`);
}

function export470Units() {
    const units = load470Units();
    if (Object.keys(units).length === 0) {
        showToast('No hay unidades guardadas para exportar');
        return;
    }
    const json = JSON.stringify(units, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'unidades-470.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast(`${Object.keys(units).length} unidad(es) exportada(s)`);
}

function import470Units(input) {
    const file = input.files[0];
    if (!file) return;
    input.value = '';

    const reader = new FileReader();
    reader.onload = (e) => {
        let imported;
        try {
            imported = JSON.parse(e.target.result);
        } catch {
            showToast('Error: el fichero no es un JSON válido');
            return;
        }

        if (typeof imported !== 'object' || Array.isArray(imported) || imported === null) {
            showToast('Error: formato de fichero incorrecto');
            return;
        }

        // Validar que cada entrada tiene la forma { C1: string, C2: string, ... }
        const invalid = Object.entries(imported).find(([, v]) =>
            typeof v !== 'object' || Array.isArray(v) ||
            Object.values(v).some(x => typeof x !== 'string')
        );
        if (invalid) {
            showToast('Error: alguna entrada no tiene el formato correcto');
            return;
        }

        const existing = load470Units();
        const newKeys = Object.keys(imported);
        const overwritten = newKeys.filter(k => existing[k]);

        if (overwritten.length > 0) {
            if (!confirm(`Las siguientes unidades ya existen y serán sobreescritas:\n${overwritten.join(', ')}\n\n¿Continuar?`)) return;
        }

        const merged = { ...existing, ...imported };
        save470Units(merged);
        render470UnitsList();
        showToast(`${newKeys.length} unidad(es) importada(s)`);
    };
    reader.readAsText(file);
}
