// ============================================================================
// COACH-GENERATOR.JS - Generador rápido de coches y utilidades de layouts
// ============================================================================

/**
 * Genera layouts de coche completos a partir de unos pocos parámetros y
 * ofrece utilidades para clonar/renumerar layouts entre coches.
 */
const CoachGenerator = {
    PATTERNS: ['2+2', '2+1', '1+2', '3+2', '2+3', '1+1', '3+1'],

    /**
     * Genera un layout completo
     * @param {Object} opts - { rows, pattern, startNumber, doorStart, doorEnd, wc, luggage }
     * @returns {Array} Layout
     */
    generate(opts = {}) {
        const rows = Math.max(1, Math.min(40, parseInt(opts.rows, 10) || 1));
        const pattern = this.PATTERNS.includes(opts.pattern) ? opts.pattern : '2+2';
        const [left, right] = pattern.split('+').map(n => parseInt(n, 10));
        let next = opts.startNumber !== undefined ? opts.startNumber : 1;

        const makeRow = () => {
            const row = [];
            for (let i = 0; i < left; i++) row.push(next++);
            row.push(null); // pasillo
            for (let i = 0; i < right; i++) row.push(next++);
            return row;
        };

        const positions = [];
        for (let i = 0; i < rows; i++) positions.push(makeRow());

        // Filas de servicios (sin numerar), con el mismo ancho que las de asientos
        const width = left + right + 1;
        const serviceRow = (label) => {
            const row = new Array(width).fill(null);
            row[0] = label;
            return row;
        };
        if (opts.wc) positions.push(serviceRow('WC'));
        if (opts.luggage) positions.push(serviceRow('EQ'));

        const layout = [];
        if (opts.doorStart) layout.push({ type: 'door', height: 120 });
        layout.push({ type: 'seats', positions });
        if (opts.doorEnd) layout.push({ type: 'door', height: 120 });
        return layout;
    },

    /**
     * Convierte un texto en secciones de layout.
     * Una fila por línea (o separadas por "/"). Tokens separados por espacios o comas:
     *   número o # = asiento · _ - . x = vacío/pasillo · WC EQ MESA PMR MIN = especiales
     * Líneas "puerta" o "espacio [altura]" crean bloques.
     * @param {string} text
     * @param {Function} nextNumber - devuelve un número nuevo para los "#"
     * @returns {Array} secciones
     */
    parseText(text, nextNumber = () => 0) {
        const sections = [];
        const lines = String(text || '').split(/\r?\n|\//).map(l => l.trim()).filter(Boolean);

        lines.forEach(line => {
            const lower = line.toLowerCase();
            const block = lower.match(/^(puerta|door|espacio|space)(?:[\s:]+(\d+))?$/);
            if (block) {
                const isDoor = block[1] === 'puerta' || block[1] === 'door';
                const h = block[2] ? parseInt(block[2], 10) : (isDoor ? 120 : 80);
                sections.push({ type: isDoor ? 'door' : 'space', height: h });
                return;
            }

            const row = line.split(/[\s,;]+/).filter(Boolean).map(tok => {
                const t = tok.toLowerCase();
                if (/^\d+$/.test(t)) return parseInt(t, 10);
                if (t === '#') return nextNumber();
                if (['_', '-', '.', 'x', 'null', '|'].includes(t)) return null;
                return tok.toUpperCase();
            });
            if (row.length) sections.push({ type: 'seats', positions: [row] });
        });

        return sections;
    },

    /**
     * Devuelve un clon del layout con los asientos renumerados desde startNumber
     * @returns {{layout: Array, next: number}} Layout nuevo y siguiente número libre
     */
    renumberLayout(layout, startNumber = 1) {
        const clone = JSON.parse(JSON.stringify(layout || []));
        let n = startNumber;
        clone.forEach(section => {
            if (section.type === 'seats' && Array.isArray(section.positions)) {
                section.positions.forEach(row => {
                    for (let i = 0; i < row.length; i++) {
                        if (typeof row[i] === 'number') row[i] = n++;
                    }
                });
            }
        });
        return { layout: clone, next: n };
    },

    /**
     * Cuenta los asientos numerados de un layout
     */
    countSeats(layout) {
        let count = 0;
        (layout || []).forEach(section => {
            if (section.type === 'seats' && Array.isArray(section.positions)) {
                section.positions.forEach(row => row.forEach(p => {
                    if (typeof p === 'number') count++;
                }));
            }
        });
        return count;
    },

    /**
     * Crea el panel plegable del generador rápido
     * @param {Object} config - { startNumber, onGenerate(layout) }
     * @returns {HTMLElement}
     */
    createPanel({ startNumber = 1, onGenerate } = {}) {
        const details = document.createElement('details');
        details.className = 'coach-generator';
        details.innerHTML = `
            <summary>⚡ Generador rápido</summary>
            <div class="coach-generator-body">
                <label>Filas
                    <input type="number" class="cg-rows form-input" min="1" max="40" value="12">
                </label>
                <label>Disposición
                    <select class="cg-pattern form-input">
                        ${this.PATTERNS.map(p => `<option value="${p}"${p === '2+2' ? ' selected' : ''}>${p}</option>`).join('')}
                    </select>
                </label>
                <label class="cg-check"><input type="checkbox" class="cg-door-start" checked> Puerta al inicio</label>
                <label class="cg-check"><input type="checkbox" class="cg-door-end" checked> Puerta al final</label>
                <label class="cg-check"><input type="checkbox" class="cg-wc"> Fila de WC</label>
                <label class="cg-check"><input type="checkbox" class="cg-luggage"> Fila de equipaje</label>
                <button type="button" class="editor-action-btn editor-action-btn-primary cg-apply">Generar coche</button>
                <small>Sustituye el diseño actual de este coche. Después puedes retocarlo.</small>
            </div>
        `;

        details.querySelector('.cg-apply').addEventListener('click', () => {
            if (!confirm('Se reemplazará el diseño actual de este coche. ¿Continuar?')) return;
            const q = (s) => details.querySelector(s);
            const layout = this.generate({
                rows: q('.cg-rows').value,
                pattern: q('.cg-pattern').value,
                startNumber,
                doorStart: q('.cg-door-start').checked,
                doorEnd: q('.cg-door-end').checked,
                wc: q('.cg-wc').checked,
                luggage: q('.cg-luggage').checked
            });
            if (onGenerate) onGenerate(layout);
        });

        return details;
    }
};

window.CoachGenerator = CoachGenerator;
