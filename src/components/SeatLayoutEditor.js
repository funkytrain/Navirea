// ============================================================================
// SEAT-LAYOUT-EDITOR.JS - Editor principal de layouts de asientos
// ============================================================================

/**
 * Editor completo de layouts de asientos con vista previa en tiempo real
 */
const SeatLayoutEditor = {
    // Estado interno del editor
    state: {
        layout: [],
        coachName: 'Coche 1',
        autoNumber: true,
        nextSeatNumber: 1,
        startNumber: 1,
        tool: null,
        painting: false,
        paintDirty: false,
        onChange: null
    },

    /**
     * Inicializa el editor
     * @param {Object} options - { layout, coachName, onChange, startNumber }
     * @returns {HTMLElement} Contenedor del editor
     */
    init(options = {}) {
        // Establecer número inicial ANTES de crear el layout
        const startNumber = options.startNumber !== undefined ? options.startNumber : 1;
        this.state.startNumber = startNumber;
        this.state.tool = null;
        this.state.painting = false;
        this.state.paintDirty = false;

        // Inicializar estado
        this.state.layout = options.layout || this.createDefaultLayout(startNumber);
        this.state.coachName = options.coachName || 'Coche 1';
        this.state.onChange = options.onChange || null;
        this.state.autoNumber = options.autoNumber !== false;

        // Establecer número inicial
        if (options.startNumber !== undefined) {
            this.state.nextSeatNumber = options.startNumber;
            // Recalcular basándose en el layout que acabamos de crear
            this.recalculateNextSeatNumber();
        } else {
            // Calcular próximo número de asiento basándose en el layout existente
            this.recalculateNextSeatNumber();
        }

        this.resetHistory();

        // Crear contenedor principal
        const container = document.createElement('div');
        container.className = 'seat-layout-editor';

        // Panel izquierdo: Controles y editor
        const leftPanel = this.createLeftPanel();
        container.appendChild(leftPanel);

        // Panel derecho: Vista previa
        const rightPanel = this.createRightPanel();
        container.appendChild(rightPanel);

        // Botón flotante (solo móvil/tablet) para ver la vista previa en una hoja inferior
        const fab = document.createElement('button');
        fab.type = 'button';
        fab.className = 'preview-fab';
        fab.textContent = '👁️ Vista previa';
        fab.addEventListener('click', () => {
            const open = rightPanel.classList.toggle('preview-open');
            fab.textContent = open ? '✖ Cerrar vista previa' : '👁️ Vista previa';
        });
        container.appendChild(fab);

        return container;
    },

    /**
     * Crea el panel izquierdo con controles
     * @returns {HTMLElement} Panel izquierdo
     */
    createLeftPanel() {
        const panel = document.createElement('div');
        panel.className = 'editor-panel editor-left-panel';

        // Título
        const title = document.createElement('h2');
        title.className = 'editor-title';
        title.textContent = 'Editor de Layout';
        panel.appendChild(title);

        // Generador rápido de coche
        if (window.CoachGenerator) {
            panel.appendChild(window.CoachGenerator.createPanel({
                startNumber: this.state.startNumber,
                onGenerate: (layout) => this.setLayout(layout)
            }));
        }

        // Pegar patrón de texto
        panel.appendChild(this.createPastePanel());

        // Herramientas para pintar celdas
        panel.appendChild(this.createToolbar());

        // Controles generales
        const controls = this.createGeneralControls();
        panel.appendChild(controls);

        // Lista de secciones
        const sectionsList = this.createSectionsList();
        panel.appendChild(sectionsList);

        // Botones de acción
        const actions = this.createActionButtons();
        panel.appendChild(actions);

        return panel;
    },

    /**
     * Crea el panel derecho con vista previa
     * @returns {HTMLElement} Panel derecho
     */
    createRightPanel() {
        const panel = document.createElement('div');
        panel.className = 'editor-panel editor-right-panel';

        const preview = window.LayoutPreview.createPreview(
            this.state.layout,
            this.state.coachName
        );
        preview.id = 'layout-preview-container';
        panel.appendChild(preview);

        return panel;
    },

    /**
     * Crea controles generales
     * @returns {HTMLElement} Controles
     */
    createGeneralControls() {
        const container = document.createElement('div');
        container.className = 'editor-controls';

        // Auto-numeración
        const autoNumberLabel = document.createElement('label');
        autoNumberLabel.className = 'editor-control-label';

        const autoNumberCheckbox = document.createElement('input');
        autoNumberCheckbox.type = 'checkbox';
        autoNumberCheckbox.checked = this.state.autoNumber;
        autoNumberCheckbox.addEventListener('change', (e) => {
            this.state.autoNumber = e.target.checked;
            if (this.state.autoNumber) {
                this.renumberSeats();
            }
        });

        autoNumberLabel.appendChild(autoNumberCheckbox);
        autoNumberLabel.appendChild(document.createTextNode(' Numeración automática'));
        container.appendChild(autoNumberLabel);

        // Deshacer / rehacer
        const history = document.createElement('div');
        history.className = 'history-buttons';
        history.innerHTML = `
            <button type="button" class="paint-tool history-undo" title="Deshacer" disabled>↶ <small>Deshacer</small></button>
            <button type="button" class="paint-tool history-redo" title="Rehacer" disabled>↷ <small>Rehacer</small></button>`;
        history.querySelector('.history-undo').addEventListener('click', () => this.undo());
        history.querySelector('.history-redo').addEventListener('click', () => this.redo());
        container.appendChild(history);

        return container;
    },

    /**
     * Crea la lista de secciones
     * @returns {HTMLElement} Lista de secciones
     */
    createSectionsList() {
        const container = document.createElement('div');
        container.className = 'sections-list';
        container.id = 'sections-list';

        this.renderSections(container);
        this.attachPaintListeners(container);
        this.attachDragListeners(container);

        return container;
    },

    /**
     * Renderiza todas las secciones
     * @param {HTMLElement} container - Contenedor
     */
    renderSections(container) {
        container.innerHTML = '';

        this.state.layout.forEach((section, index) => {
            const sectionElement = this.createSectionElement(section, index);
            container.appendChild(sectionElement);
        });

        this.applyToolMode(container);
    },

    // ========================================================================
    // PINTAR CELDAS CON HERRAMIENTAS
    // ========================================================================

    TOOLS: [
        { id: 'seat', icon: '💺', label: 'Asiento' },
        { id: 'empty', icon: '⚪', label: 'Vacío', value: null },
        { id: 'wc', icon: '🚽', label: 'WC', value: 'WC' },
        { id: 'eq', icon: '🧳', label: 'Equipaje', value: 'EQ' },
        { id: 'mesa', icon: '🪑', label: 'Mesa', value: 'MESA' },
        { id: 'pmr', icon: '♿', label: 'PMR', value: 'PMR' },
        { id: 'min', icon: '🦽', label: 'Silla ruedas', value: 'MIN' }
    ],

    /**
     * Barra de herramientas de pintado
     */
    createToolbar() {
        const bar = document.createElement('div');
        bar.className = 'paint-toolbar';
        bar.innerHTML = '<div class="paint-toolbar-title">🖌️ Pintar celdas <small>Elige una herramienta y toca (o arrastra con el ratón) sobre las celdas</small></div>';

        const row = document.createElement('div');
        row.className = 'paint-toolbar-buttons';

        const makeBtn = (id, icon, label) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'paint-tool';
            b.dataset.tool = id;
            b.innerHTML = `<span>${icon}</span><small>${label}</small>`;
            b.addEventListener('click', () => {
                const next = (this.state.tool === id || id === 'text') ? null : id;
                this.setTool(next, bar);
            });
            return b;
        };

        row.appendChild(makeBtn('text', '✏️', 'Escribir'));
        this.TOOLS.forEach(t => row.appendChild(makeBtn(t.id, t.icon, t.label)));
        bar.appendChild(row);

        this.setTool(this.state.tool, bar);
        return bar;
    },

    setTool(toolId, bar) {
        this.state.tool = toolId;
        const toolbar = bar || document.querySelector('.paint-toolbar');
        if (toolbar) {
            toolbar.querySelectorAll('.paint-tool').forEach(b => {
                const active = toolId ? b.dataset.tool === toolId : b.dataset.tool === 'text';
                b.classList.toggle('active', active);
            });
        }
        this.applyToolMode(document.getElementById('sections-list'));
    },

    /**
     * Con una herramienta activa, las celdas dejan de ser editables por teclado
     */
    applyToolMode(container) {
        if (!container) return;
        const painting = !!this.state.tool;
        container.classList.toggle('painting', painting);
        container.querySelectorAll('.seat-position-input').forEach(input => {
            input.readOnly = painting;
        });
    },

    attachPaintListeners(list) {
        const cellFrom = (el) => {
            if (!el || !el.closest) return null;
            if (el.closest('.seat-position-delete')) return null;
            return el.closest('.seat-position-cell');
        };

        list.addEventListener('pointerdown', (e) => {
            if (!this.state.tool || e.pointerType !== 'mouse' || e.button !== 0) return;
            const cell = cellFrom(e.target);
            if (!cell) return;
            e.preventDefault();
            this.state.painting = true;
            this.paintCell(cell);
        });

        list.addEventListener('pointermove', (e) => {
            if (!this.state.painting || e.pointerType !== 'mouse') return;
            const cell = cellFrom(document.elementFromPoint(e.clientX, e.clientY));
            if (cell) this.paintCell(cell);
        });

        const end = () => {
            if (!this.state.painting) return;
            this.state.painting = false;
            this.finishPaint();
        };
        list.addEventListener('pointercancel', end);
        if (this._paintCleanup) this._paintCleanup();
        document.addEventListener('pointerup', end);
        this._paintCleanup = () => document.removeEventListener('pointerup', end);

        // Toque en pantallas táctiles (y clic normal)
        list.addEventListener('click', (e) => {
            if (!this.state.tool) return;
            const cell = cellFrom(e.target);
            if (!cell) return;
            this.paintCell(cell);
            this.finishPaint();
        });
    },

    /**
     * Aplica la herramienta activa a una celda (sin redibujar hasta soltar)
     */
    paintCell(cell) {
        const section = cell.closest('.section-item');
        if (!section || !this.state.tool) return;

        const sectionIndex = parseInt(section.dataset.sectionIndex, 10);
        const rowIndex = parseInt(cell.dataset.rowIndex, 10);
        const posIndex = parseInt(cell.dataset.posIndex, 10);
        const row = this.state.layout[sectionIndex]?.positions?.[rowIndex];
        if (!row || posIndex >= row.length) return;

        const tool = this.TOOLS.find(t => t.id === this.state.tool);
        if (!tool) return;

        const current = row[posIndex];

        if (tool.id === 'seat') {
            if (typeof current === 'number') return;
            row[posIndex] = this.state.nextSeatNumber++;
        } else {
            if (current === tool.value) return;
            row[posIndex] = tool.value;
        }

        this.state.paintDirty = true;

        // Reflejo visual inmediato
        const input = cell.querySelector('.seat-position-input');
        if (input) {
            input.value = window.SeatRowEditor.formatPositionValue(row[posIndex]);
            input.dataset.positionType = window.SeatRowEditor.detectPositionType(row[posIndex]);
        }
    },

    finishPaint() {
        if (!this.state.paintDirty) return;
        this.state.paintDirty = false;
        if (this.state.autoNumber) {
            this.renumberSeats(); // renumera y refresca
        } else {
            this.refresh();
        }
    },

    /**
     * Crea un elemento de sección
     * @param {Object} section - Datos de la sección
     * @param {number} index - Índice de la sección
     * @returns {HTMLElement} Elemento de sección
     */
    createSectionElement(section, index) {
        const container = document.createElement('div');
        container.className = 'section-item';
        container.dataset.sectionIndex = index;
        if (section.type !== 'seats') container.dataset.kind = 'block';

        if (section.type === 'seats') {
            // Sección de asientos
            container.appendChild(this.createSeatsSection(section, index));
        } else if (section.type === 'space') {
            // Espacio
            container.appendChild(this.createSpaceSection(section, index));
        } else if (section.type === 'door') {
            // Puerta
            container.appendChild(this.createDoorSection(section, index));
        } else if (section.type === 'pmr-bathroom') {
            // Baño PMR
            container.appendChild(this.createPMRBathroomSection(section, index));
        } else {
            // Sección desconocida (p. ej. 'special'): se muestra para que se pueda mover o borrar
            const box = document.createElement('div');
            box.className = 'space-section-editor';
            box.innerHTML = `
                <div class="section-header">
                    <span class="drag-handle" title="Arrastra para reordenar">⠿</span>
                    <span class="section-title">Sección «${window.escapeHtml(section.type)}» (no editable aquí)</span>
                    <button class="section-delete-btn">🗑️</button>
                </div>`;
            box.querySelector('.section-delete-btn').addEventListener('click', () => this.deleteSection(index));
            container.appendChild(box);
        }

        return container;
    },

    /**
     * Crea una sección de asientos
     * @param {Object} section - Sección
     * @param {number} sectionIndex - Índice
     * @returns {HTMLElement} Elemento
     */
    createSeatsSection(section, sectionIndex) {
        const container = document.createElement('div');
        container.className = 'seats-section-editor';

        // Header
        const header = document.createElement('div');
        header.className = 'section-header';
        header.innerHTML = `
            <span class="section-title">Asientos</span>
            <button class="section-delete-btn" data-section="${sectionIndex}">🗑️</button>
        `;
        header.querySelector('.section-delete-btn').addEventListener('click', () => {
            this.deleteSection(sectionIndex);
        });
        container.appendChild(header);

        // Filas
        section.positions.forEach((row, rowIndex) => {
            const rowEditor = window.SeatRowEditor.createRowEditor(
                row,
                rowIndex,
                {
                    onUpdate: (rIdx, posIdx, value, isDelete, isAdd) => {
                        this.updatePosition(sectionIndex, rIdx, posIdx, value, isDelete, isAdd);
                    },
                    onDelete: (rIdx) => {
                        this.deleteRow(sectionIndex, rIdx);
                    },
                    onMirror: (rIdx) => {
                        this.mirrorRow(sectionIndex, rIdx);
                    },
                    onDuplicate: (rIdx) => {
                        this.duplicateRow(sectionIndex, rIdx);
                    }
                }
            );
            container.appendChild(rowEditor);
        });

        // Botón agregar fila
        const addRowBtn = document.createElement('button');
        addRowBtn.className = 'add-row-btn';
        addRowBtn.textContent = '+ Agregar Fila de Asientos';
        addRowBtn.addEventListener('click', () => {
            this.addRow(sectionIndex);
        });
        container.appendChild(addRowBtn);

        return container;
    },

    /**
     * Crea una sección de espacio
     * @param {Object} section - Sección
     * @param {number} sectionIndex - Índice
     * @returns {HTMLElement} Elemento
     */
    createSpaceSection(section, sectionIndex) {
        const container = document.createElement('div');
        container.className = 'space-section-editor';
        container.innerHTML = `
            <div class="section-header">
                <span class="drag-handle" title="Arrastra para reordenar">⠿</span>
                <span class="section-title">Espacio</span>
                <button class="section-delete-btn" data-section="${sectionIndex}">🗑️</button>
            </div>
            <div class="section-content">
                <label>
                    Altura (px):
                    <input type="number" class="space-height-input" value="${Number(section.height) || 0}" min="20" max="500" />
                </label>
            </div>
        `;

        container.querySelector('.section-delete-btn').addEventListener('click', () => {
            this.deleteSection(sectionIndex);
        });

        container.querySelector('.space-height-input').addEventListener('change', (e) => {
            this.updateSpaceHeight(sectionIndex, parseInt(e.target.value, 10));
        });

        return container;
    },

    /**
     * Crea una sección de puerta
     * @param {Object} section - Sección
     * @param {number} sectionIndex - Índice
     * @returns {HTMLElement} Elemento
     */
    createDoorSection(section, sectionIndex) {
        const container = document.createElement('div');
        container.className = 'door-section-editor';
        container.innerHTML = `
            <div class="section-header">
                <span class="drag-handle" title="Arrastra para reordenar">⠿</span>
                <span class="section-title">Puerta</span>
                <button class="section-delete-btn" data-section="${sectionIndex}">🗑️</button>
            </div>
            <div class="section-content">
                <label>
                    Altura (px):
                    <input type="number" class="door-height-input" value="${Number(section.height) || 120}" min="80" max="300" />
                </label>
            </div>
        `;

        container.querySelector('.section-delete-btn').addEventListener('click', () => {
            this.deleteSection(sectionIndex);
        });

        container.querySelector('.door-height-input').addEventListener('change', (e) => {
            this.updateDoorHeight(sectionIndex, parseInt(e.target.value, 10));
        });

        return container;
    },

    /**
     * Crea una sección de baño PMR
     * @param {Object} section - Sección
     * @param {number} sectionIndex - Índice
     * @returns {HTMLElement} Elemento
     */
    createPMRBathroomSection(section, sectionIndex) {
        const container = document.createElement('div');
        container.className = 'pmr-bathroom-section-editor';
        container.innerHTML = `
            <div class="section-header">
                <span class="drag-handle" title="Arrastra para reordenar">⠿</span>
                <span class="section-title">Baño PMR</span>
                <button class="section-delete-btn" data-section="${sectionIndex}">🗑️</button>
            </div>
            <div class="section-content">
                <label>
                    Altura (px):
                    <input type="number" class="pmr-height-input" value="${Number(section.height) || 100}" min="80" max="300" />
                </label>
                <label>
                    Etiqueta:
                    <input type="text" class="pmr-label-input" value="${window.escapeHtml(section.label || 'BAÑO PMR')}" />
                </label>
            </div>
        `;

        container.querySelector('.section-delete-btn').addEventListener('click', () => {
            this.deleteSection(sectionIndex);
        });

        container.querySelector('.pmr-height-input').addEventListener('change', (e) => {
            this.updatePMRHeight(sectionIndex, parseInt(e.target.value, 10));
        });

        container.querySelector('.pmr-label-input').addEventListener('change', (e) => {
            this.updatePMRLabel(sectionIndex, e.target.value);
        });

        return container;
    },

    /**
     * Crea botones de acción
     * @returns {HTMLElement} Botones
     */
    createActionButtons() {
        const container = document.createElement('div');
        container.className = 'editor-actions';

        // Botón para agregar fila de asientos con numeración continua
        const addSeatRowBtn = document.createElement('button');
        addSeatRowBtn.className = 'editor-action-btn editor-action-btn-primary';
        addSeatRowBtn.textContent = '+ Agregar Fila de Asientos';
        addSeatRowBtn.addEventListener('click', () => {
            this.addSeatRowToLastSection();
        });
        container.appendChild(addSeatRowBtn);

        const addSeatSectionBtn = document.createElement('button');
        addSeatSectionBtn.className = 'editor-action-btn';
        addSeatSectionBtn.textContent = '+ Agregar Sección de Asientos';
        addSeatSectionBtn.addEventListener('click', () => {
            this.addSeatsSection();
        });
        container.appendChild(addSeatSectionBtn);

        const addSpaceBtn = document.createElement('button');
        addSpaceBtn.className = 'editor-action-btn';
        addSpaceBtn.textContent = '+ Agregar Espacio';
        addSpaceBtn.addEventListener('click', () => {
            this.addSpaceSection();
        });
        container.appendChild(addSpaceBtn);

        const addDoorBtn = document.createElement('button');
        addDoorBtn.className = 'editor-action-btn';
        addDoorBtn.textContent = '+ Agregar Puerta';
        addDoorBtn.addEventListener('click', () => {
            this.addDoorSection();
        });
        container.appendChild(addDoorBtn);

        return container;
    },

    /**
     * Crea un layout por defecto
     * @returns {Array} Layout vacío
     */
    createDefaultLayout(startNumber = 1) {
        return [
            {
                type: 'seats',
                positions: [
                    [startNumber, startNumber + 1, null, startNumber + 2, startNumber + 3]
                ]
            }
        ];
    },

    /**
     * Recalcula el próximo número de asiento
     */
    recalculateNextSeatNumber() {
        let maxSeat = 0;

        this.state.layout.forEach(section => {
            if (section.type === 'seats' && section.positions) {
                section.positions.forEach(row => {
                    row.forEach(pos => {
                        if (typeof pos === 'number' && pos > maxSeat) {
                            maxSeat = pos;
                        }
                    });
                });
            }
        });

        this.state.nextSeatNumber = maxSeat + 1;
    },

    /**
     * Renumera todos los asientos
     */
    renumberSeats() {
        let currentNumber = this.state.startNumber || 1;

        this.state.layout.forEach(section => {
            if (section.type === 'seats' && section.positions) {
                section.positions.forEach(row => {
                    for (let i = 0; i < row.length; i++) {
                        if (typeof row[i] === 'number') {
                            row[i] = currentNumber++;
                        }
                    }
                });
            }
        });

        this.state.nextSeatNumber = currentNumber;
        this.refresh();
    },

    /**
     * Actualiza una posición
     */
    updatePosition(sectionIndex, rowIndex, posIndex, value, isDelete = false, isAdd = false) {
        const section = this.state.layout[sectionIndex];
        if (!section || section.type !== 'seats') return;

        const row = section.positions[rowIndex];
        if (!row) return;

        const wasSeat = typeof row[posIndex] === 'number';
        let seatChanged = false;

        if (isDelete) {
            // Eliminar posición
            row.splice(posIndex, 1);
            seatChanged = wasSeat;
        } else if (isAdd) {
            // Agregar nueva posición
            row.push(null);
        } else {
            // Actualizar valor
            row[posIndex] = value;
            seatChanged = wasSeat !== (typeof value === 'number');
        }

        // Numeración automática: si aparece o desaparece un asiento, renumerar todo
        if (this.state.autoNumber && seatChanged) {
            this.renumberSeats();
            return;
        }

        this.refresh();
    },

    /**
     * Agrega una fila de asientos
     */
    addRow(sectionIndex) {
        const section = this.state.layout[sectionIndex];
        if (!section || section.type !== 'seats') return;

        // Si la autonumeración está activa, recalcular el siguiente número basándose en los asientos existentes
        if (this.state.autoNumber) {
            this.recalculateNextSeatNumber();
        }

        // Crear fila con 4 asientos por defecto
        const newRow = this.state.autoNumber
            ? [
                this.state.nextSeatNumber++,
                this.state.nextSeatNumber++,
                null,
                this.state.nextSeatNumber++,
                this.state.nextSeatNumber++
            ]
            : [null, null, null, null, null];

        section.positions.push(newRow);
        this.refresh();
    },

    /**
     * Elimina una fila
     */
    deleteRow(sectionIndex, rowIndex) {
        const section = this.state.layout[sectionIndex];
        if (!section || section.type !== 'seats') return;

        section.positions.splice(rowIndex, 1);

        // Renumerar todos los asientos para que sean consecutivos
        if (this.state.autoNumber) {
            this.renumberSeats();
        } else {
            this.refresh();
        }
    },

    /**
     * Mueve una fila
     */
    moveRow(sectionIndex, rowIndex, direction) {
        const section = this.state.layout[sectionIndex];
        if (!section || section.type !== 'seats') return;

        const newIndex = rowIndex + direction;
        if (newIndex < 0 || newIndex >= section.positions.length) return;

        const temp = section.positions[rowIndex];
        section.positions[rowIndex] = section.positions[newIndex];
        section.positions[newIndex] = temp;

        this.refresh();
    },

    /**
     * Agrega una sección de asientos
     */
    addSeatsSection() {
        this.state.layout.push({
            type: 'seats',
            positions: [
                [null, null, null, null]
            ]
        });
        this.refresh();
    },

    /**
     * Agrega una fila de asientos al final del layout
     * Si el último elemento es una sección de asientos, agrega la fila ahí
     * Si no, crea una nueva sección de asientos al final
     */
    addSeatRowToLastSection() {
        const lastIndex = this.state.layout.length - 1;

        // Si el último elemento es una sección de asientos, agregar fila ahí
        if (lastIndex >= 0 && this.state.layout[lastIndex].type === 'seats') {
            this.addRow(lastIndex);
            return;
        }

        // Si no hay secciones o el último elemento no es de asientos,
        // crear nueva sección de asientos al final
        this.state.layout.push({
            type: 'seats',
            positions: []
        });

        // Agregar fila a la nueva sección
        const newSectionIndex = this.state.layout.length - 1;
        this.addRow(newSectionIndex);
    },

    /**
     * Agrega una sección de espacio
     */
    addSpaceSection() {
        this.state.layout.push({
            type: 'space',
            height: 80
        });
        this.refresh();
    },

    /**
     * Agrega una sección de puerta
     */
    addDoorSection() {
        this.state.layout.push({
            type: 'door',
            height: 120
        });
        this.refresh();
    },

    /**
     * Elimina una sección
     */
    deleteSection(sectionIndex) {
        this.state.layout.splice(sectionIndex, 1);
        this.refresh();
    },

    /**
     * Actualiza altura de espacio
     */
    updateSpaceHeight(sectionIndex, height) {
        const section = this.state.layout[sectionIndex];
        if (!section || section.type !== 'space') return;

        section.height = height;
        this.refreshPreview();
    },

    /**
     * Actualiza altura de puerta
     */
    updateDoorHeight(sectionIndex, height) {
        const section = this.state.layout[sectionIndex];
        if (!section || section.type !== 'door') return;

        section.height = height;
        this.refreshPreview();
    },

    /**
     * Actualiza altura de baño PMR
     */
    updatePMRHeight(sectionIndex, height) {
        const section = this.state.layout[sectionIndex];
        if (!section || section.type !== 'pmr-bathroom') return;

        section.height = height;
        this.refreshPreview();
    },

    /**
     * Actualiza label de baño PMR
     */
    updatePMRLabel(sectionIndex, label) {
        const section = this.state.layout[sectionIndex];
        if (!section || section.type !== 'pmr-bathroom') return;

        section.label = label;
        this.refreshPreview();
    },

    // ========================================================================
    // ACCIONES RÁPIDAS DE FILA
    // ========================================================================

    mirrorRow(sectionIndex, rowIndex) {
        const row = this.state.layout[sectionIndex]?.positions?.[rowIndex];
        if (!row) return;
        row.reverse();
        if (this.state.autoNumber) this.renumberSeats(); else this.refresh();
    },

    duplicateRow(sectionIndex, rowIndex) {
        const section = this.state.layout[sectionIndex];
        const row = section?.positions?.[rowIndex];
        if (!row) return;
        const copy = JSON.parse(JSON.stringify(row));
        if (!this.state.autoNumber) {
            this.recalculateNextSeatNumber();
            for (let i = 0; i < copy.length; i++) {
                if (typeof copy[i] === 'number') copy[i] = this.state.nextSeatNumber++;
            }
        }
        section.positions.splice(rowIndex + 1, 0, copy);
        if (this.state.autoNumber) this.renumberSeats(); else this.refresh();
    },

    // ========================================================================
    // ARRASTRAR Y SOLTAR (filas y bloques: espacio / puerta / baño PMR)
    // ========================================================================

    ITEM_SELECTOR: '.seat-row-editor, .section-item[data-kind="block"]',

    /** Lista plana: cada fila de asientos y cada bloque no-asientos es un elemento */
    flattenLayout(layout) {
        const items = [];
        layout.forEach(section => {
            if (section.type === 'seats' && Array.isArray(section.positions)) {
                section.positions.forEach(row => items.push({ kind: 'row', row }));
            } else {
                items.push({ kind: 'block', section });
            }
        });
        return items;
    },

    /** Reconstruye el layout agrupando filas consecutivas en una sección de asientos */
    rebuildLayout(items) {
        const out = [];
        let current = null;
        items.forEach(item => {
            if (item.kind === 'row') {
                if (!current) {
                    current = { type: 'seats', positions: [] };
                    out.push(current);
                }
                current.positions.push(item.row);
            } else {
                current = null;
                out.push(item.section);
            }
        });
        return out;
    },

    attachDragListeners(list) {
        const drag = { active: false, idx: -1, timer: null, pointerId: null, startX: 0, startY: 0, lastY: 0, raf: null };
        this.dragState = drag;

        const itemEls = () => Array.from(list.querySelectorAll(this.ITEM_SELECTOR));

        const markActive = () => {
            itemEls().forEach((el, i) => el.classList.toggle('drag-active', drag.active && i === drag.idx));
        };

        const begin = () => {
            drag.active = true;
            this.state.historyPaused = true;
            list.classList.add('dragging-mode');
            if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) { /* noop */ } }
            markActive();
            loop();
        };

        const finish = () => {
            clearTimeout(drag.timer);
            drag.timer = null;
            if (drag.raf) { cancelAnimationFrame(drag.raf); drag.raf = null; }
            if (!drag.active) return;
            drag.active = false;
            list.classList.remove('dragging-mode');
            itemEls().forEach(el => el.classList.remove('drag-active'));
            this.state.historyPaused = false;
            this.recordHistory();
        };

        const scrollParent = () => {
            let el = list.parentElement;
            while (el && el !== document.body) {
                const oy = getComputedStyle(el).overflowY;
                if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) return el;
                el = el.parentElement;
            }
            return document.scrollingElement;
        };

        // Reordena según la posición del puntero
        const reorder = (clientX, clientY) => {
            const el = document.elementFromPoint(clientX, clientY);
            const target = el && el.closest ? el.closest(this.ITEM_SELECTOR) : null;
            if (!target || !list.contains(target)) return;
            const els = itemEls();
            const targetIdx = els.indexOf(target);
            if (targetIdx < 0 || targetIdx === drag.idx) return;

            const r = target.getBoundingClientRect();
            const mid = r.top + r.height / 2;
            if (targetIdx > drag.idx && clientY < mid) return;
            if (targetIdx < drag.idx && clientY > mid) return;

            const items = this.flattenLayout(this.state.layout);
            if (drag.idx >= items.length || targetIdx >= items.length) return;
            const [moved] = items.splice(drag.idx, 1);
            items.splice(targetIdx, 0, moved);
            this.state.layout = this.rebuildLayout(items);
            drag.idx = targetIdx;

            // La numeración se actualiza en directo
            if (this.state.autoNumber) this.renumberSeats(); else this.refresh();
            markActive();
        };

        // Bucle: autoscroll cerca de los bordes + reordenar mientras se desplaza
        let lastX = 0;
        const loop = () => {
            if (!drag.active) return;
            const sp = scrollParent();
            if (sp) {
                const rect = sp === document.scrollingElement
                    ? { top: 0, bottom: window.innerHeight }
                    : sp.getBoundingClientRect();
                const top = Math.max(rect.top, 0);
                const bottom = Math.min(rect.bottom, window.innerHeight);
                const zone = 70;
                let dy = 0;
                if (drag.lastY < top + zone) dy = -Math.ceil((top + zone - drag.lastY) / 6);
                else if (drag.lastY > bottom - zone) dy = Math.ceil((drag.lastY - (bottom - zone)) / 6);
                if (dy) {
                    sp.scrollTop += dy;
                    reorder(lastX, drag.lastY);
                }
            }
            drag.raf = requestAnimationFrame(loop);
        };

        const startFrom = (e, immediate) => {
            if (drag.active || drag.timer) return;
            const item = e.target.closest(this.ITEM_SELECTOR);
            if (!item) return;
            drag.idx = itemEls().indexOf(item);
            drag.pointerId = e.pointerId;
            drag.startX = lastX = e.clientX;
            drag.startY = drag.lastY = e.clientY;
            if (immediate) {
                begin();
            } else {
                // Pulsación larga en pantallas táctiles
                drag.timer = setTimeout(() => { drag.timer = null; begin(); }, 350);
            }
        };

        list.addEventListener('pointerdown', (e) => {
            if (this.state.tool) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (e.target.closest('button, input, select, textarea, label')) return;

            if (e.target.closest('.drag-handle')) {
                e.preventDefault();
                startFrom(e, true);
                return;
            }
            // Fila: cabecera; bloques: cabecera. Con ratón solo desde el asa.
            const header = e.target.closest('.seat-row-header, .section-item[data-kind="block"] .section-header');
            if (header && e.pointerType !== 'mouse') startFrom(e, false);
        });

        const onDocMove = (e) => {
            if (drag.timer) {
                // Si se mueve antes de tiempo, es un scroll: cancelar la pulsación larga
                if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 8) {
                    clearTimeout(drag.timer);
                    drag.timer = null;
                }
                return;
            }
            if (!drag.active) return;
            lastX = e.clientX;
            drag.lastY = e.clientY;
            reorder(e.clientX, e.clientY);
        };

        const end = () => finish();
        if (this._dragCleanup) this._dragCleanup();
        document.addEventListener('pointermove', onDocMove);
        document.addEventListener('pointerup', end);
        document.addEventListener('pointercancel', end);
        this._dragCleanup = () => {
            finish();
            document.removeEventListener('pointermove', onDocMove);
            document.removeEventListener('pointerup', end);
            document.removeEventListener('pointercancel', end);
        };

        // Evita que el navegador haga scroll / menú contextual mientras se arrastra
        list.addEventListener('touchmove', (e) => {
            if (drag.active) e.preventDefault();
        }, { passive: false });
        list.addEventListener('contextmenu', (e) => {
            if (e.target.closest('.seat-row-header, .section-header, .drag-handle')) e.preventDefault();
        });
    },

    // ========================================================================
    // HISTORIAL (deshacer / rehacer)
    // ========================================================================

    resetHistory() {
        this.state.history = [JSON.stringify(this.state.layout)];
        this.state.historyPos = 0;
        this.state.historyPaused = false;
    },

    recordHistory() {
        if (this.state.historyPaused) return;
        const snap = JSON.stringify(this.state.layout);
        const h = this.state.history;
        if (!h || h[this.state.historyPos] === snap) return;
        h.length = this.state.historyPos + 1;
        h.push(snap);
        if (h.length > 100) h.shift();
        this.state.historyPos = h.length - 1;
        this.updateHistoryButtons();
    },

    undo() { this.stepHistory(-1); },
    redo() { this.stepHistory(1); },

    stepHistory(dir) {
        const pos = this.state.historyPos + dir;
        if (!this.state.history || pos < 0 || pos >= this.state.history.length) return;
        this.state.historyPos = pos;
        this.state.historyPaused = true;
        this.state.layout = JSON.parse(this.state.history[pos]);
        this.recalculateNextSeatNumber();
        this.refresh();
        this.state.historyPaused = false;
        this.updateHistoryButtons();
    },

    updateHistoryButtons() {
        const undo = document.querySelector('.history-undo');
        const redo = document.querySelector('.history-redo');
        if (undo) undo.disabled = !(this.state.historyPos > 0);
        if (redo) redo.disabled = !(this.state.history && this.state.historyPos < this.state.history.length - 1);
    },

    // ========================================================================
    // PEGAR UN PATRÓN DE TEXTO
    // ========================================================================

    createPastePanel() {
        const details = document.createElement('details');
        details.className = 'coach-generator paste-pattern';
        details.innerHTML = `
            <summary>📋 Pegar patrón de texto</summary>
            <div class="paste-pattern-body">
                <textarea class="form-input paste-text" rows="5" placeholder="1 2 _ 3 4&#10;5 6 _ 7 8&#10;puerta&#10;WC _ _ EQ"></textarea>
                <small>Una fila por línea (o separadas por «/»). Números = asientos, «_» = pasillo, y WC, EQ, MESA, PMR, MIN. Las líneas «puerta» y «espacio» añaden esos bloques. Se añade al final del coche.</small>
                <button type="button" class="editor-action-btn editor-action-btn-primary paste-apply">Añadir al coche</button>
            </div>`;
        details.querySelector('.paste-apply').addEventListener('click', () => {
            const text = details.querySelector('.paste-text').value;
            this.appendFromText(text);
        });
        return details;
    },

    appendFromText(text) {
        if (!window.CoachGenerator) return;
        this.recalculateNextSeatNumber();
        const sections = window.CoachGenerator.parseText(text, () => this.state.nextSeatNumber++);
        if (!sections.length) {
            alert('No se ha reconocido ninguna fila en el texto.');
            return;
        }
        sections.forEach(sec => this.state.layout.push(sec));
        if (this.state.autoNumber) this.renumberSeats(); else this.refresh();
    },

    /**
     * Refresca el editor completo
     */
    refresh() {
        // Refrescar lista de secciones
        const sectionsList = document.getElementById('sections-list');
        if (sectionsList) {
            this.renderSections(sectionsList);
        }

        // Refrescar vista previa
        this.refreshPreview();

        // Llamar callback
        if (this.state.onChange) {
            this.state.onChange(this.state.layout);
        }
    },

    /**
     * Refresca solo la vista previa
     */
    refreshPreview() {
        this.recordHistory();

        const preview = document.getElementById('layout-preview-container');
        if (preview) {
            window.LayoutPreview.updatePreview(
                preview,
                this.state.layout,
                this.state.coachName
            );
        }

        // Llamar callback
        if (this.state.onChange) {
            this.state.onChange(this.state.layout);
        }
    },

    /**
     * Obtiene el layout actual
     * @returns {Array} Layout
     */
    getLayout() {
        return JSON.parse(JSON.stringify(this.state.layout)); // Deep clone
    },

    /**
     * Establece un nuevo layout
     * @param {Array} layout - Nuevo layout
     */
    setLayout(layout) {
        this.state.layout = JSON.parse(JSON.stringify(layout)); // Deep clone
        this.recalculateNextSeatNumber();
        this.refresh();
    }
};

// Exportar a window
window.SeatLayoutEditor = SeatLayoutEditor;
