// ============================================================================
// TRAIN-MODEL-WIZARD.JS - Wizard para crear modelos de tren personalizados
// ============================================================================

/**
 * TrainModelWizard - Asistente paso a paso para crear modelos de tren
 */
const TrainModelWizard = {
    /**
     * Abre el wizard para crear un nuevo modelo de tren
     * @param {Object} options - { onComplete, onCancel, editModel }
     */
    open(options = {}) {
        // Crear overlay
        const overlay = document.createElement('div');
        overlay.className = 'wizard-overlay';
        overlay.id = 'train-wizard-overlay';

        // Configurar wizard
        const wizardConfig = {
            title: options.editModel ? 'Editar Modelo de Tren' : 'Crear Nuevo Modelo de Tren',
            steps: this.createSteps(options.editModel),
            onComplete: (data) => {
                // Si no se puede guardar, el asistente sigue abierto con los datos
                if (!this.handleComplete(data, options)) return;
                this.clearDraft();
                overlay.remove();
            },
            onCancel: () => {
                this.clearDraft();
                if (window.NavireaWizardTour && window.NavireaWizardTour.isActive()) {
                    window.NavireaWizardTour.stop();
                }
                if (options.onCancel) options.onCancel();
                overlay.remove();
            }
        };

        // Crear wizard
        const wizard = window.WizardCore.create(wizardConfig);
        overlay.appendChild(wizard);

        // Agregar al body
        document.body.appendChild(overlay);

        // Prevenir scroll del body
        document.body.style.overflow = 'hidden';

        // La cabecera nunca debe quedar desplazada (foco en inputs, teclado, etc.)
        [overlay, wizard].forEach(el => el.addEventListener('scroll', () => {
            if (el.scrollTop !== 0) el.scrollTop = 0;
        }));

        // Ayuda, borrador automático y guía de primera vez
        const wiz = wizard.__wizard;
        this.addHelpButton(wizard, wiz);
        if (!options.editModel && wiz) {
            const restored = this.setupDraft(wiz, overlay);
            if (!restored && window.NavireaWizardTour) {
                setTimeout(() => {
                    if (document.body.contains(overlay)) window.NavireaWizardTour.maybeAutoStart(wiz);
                }, 400);
            }
        }

        // Restaurar scroll al cerrar
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                mutation.removedNodes.forEach((node) => {
                    if (node === overlay) {
                        document.body.style.overflow = '';
                        observer.disconnect();
                    }
                });
            });
        });
        observer.observe(document.body, { childList: true });
    },

    // ========================================================================
    // AYUDA Y BORRADOR
    // ========================================================================

    DRAFT_KEY: 'navireaTrainWizardDraft',

    addHelpButton(wizardEl, wiz) {
        const header = wizardEl.querySelector('.wizard-header');
        const closeBtn = header && header.querySelector('.wizard-close-btn');
        if (!header || !closeBtn) return;
        const help = document.createElement('button');
        help.type = 'button';
        help.className = 'wizard-help-btn';
        help.textContent = '?';
        help.title = 'Guía del asistente';
        help.setAttribute('aria-label', 'Guía del asistente');
        help.addEventListener('click', () => {
            if (window.NavireaWizardTour) window.NavireaWizardTour.start(wiz);
        });
        header.insertBefore(help, closeBtn);
    },

    loadDraft() {
        try {
            const raw = localStorage.getItem(this.DRAFT_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    },

    saveDraft(wiz) {
        if (window.NavireaWizardTour && window.NavireaWizardTour.isActive()) return;
        const d = wiz.data || {};
        if (!d.modelName && !(d.coaches && d.coaches.length)) return;
        try {
            localStorage.setItem(this.DRAFT_KEY, JSON.stringify({
                data: d,
                step: wiz.currentStepIndex,
                savedAt: Date.now()
            }));
        } catch (e) { /* sin almacenamiento */ }
    },

    clearDraft() {
        try { localStorage.removeItem(this.DRAFT_KEY); } catch (e) { /* noop */ }
    },

    /**
     * Ofrece recuperar un borrador y guarda el progreso periódicamente
     * @returns {boolean} true si se restauró un borrador
     */
    setupDraft(wiz, overlay) {
        let restored = false;
        const draft = this.loadDraft();
        if (draft && draft.data) {
            const name = draft.data.modelName ? ` («${draft.data.modelName}»)` : '';
            if (confirm(`Tienes un modelo sin terminar${name}. ¿Quieres continuarlo?`)) {
                Object.assign(wiz.data, draft.data);
                const last = wiz.config.steps.length - 1;
                window.WizardCore.renderStep(wiz, Math.max(0, Math.min(draft.step || 0, last)));
                restored = true;
            } else {
                this.clearDraft();
            }
        }

        const timer = setInterval(() => {
            if (!document.body.contains(overlay)) {
                clearInterval(timer);
                return;
            }
            this.saveDraft(wiz);
        }, 3000);

        return restored;
    },

    /**
     * Define los pasos del wizard
     * @param {Object} editModel - Modelo a editar (null para crear nuevo)
     * @returns {Array} Definiciones de pasos
     */
    createSteps(editModel = null) {
        // Si estamos editando, precargar datos
        if (editModel) {
            this.initialData = {
                modelId: editModel.id,
                modelName: editModel.name,
                modelDescription: editModel.description || '',
                coaches: editModel.coaches || [],
                custom: true,
                createdAt: editModel.createdAt || new Date().toISOString()
            };
        }

        return [
            {
                title: 'Información Básica',
                description: 'Información general del modelo de tren',
                showTitle: true,
                render: (data) => this.renderStep1_BasicInfo(data, editModel),
                validate: (data) => this.validateStep1(data),
                onNext: (data) => this.saveStep1(data, editModel)
            },
            {
                title: 'Configuración de Coches',
                description: 'Define cuántos coches tiene el tren y sus nombres',
                showTitle: true,
                render: (data) => this.renderStep2_Coaches(data, editModel),
                validate: (data) => this.validateStep2(data),
                onNext: (data) => this.saveStep2(data)
            },
            {
                title: 'Editor de Layouts',
                description: 'Diseña la disposición de asientos de cada coche',
                showTitle: true,
                render: (data) => this.renderStep3_Layouts(data),
                validate: (data) => this.validateStep3(data),
                onNext: (data) => this.saveStep3(data)
            },
            {
                title: 'Vista Previa',
                description: 'Revisa tu modelo antes de guardarlo',
                showTitle: true,
                render: (data) => this.renderStep4_Preview(data),
                validate: (data) => true
            }
        ];
    },

    // ========================================================================
    // PASO 1: INFORMACIÓN BÁSICA
    // ========================================================================

    /**
     * Renderiza el paso 1
     */
    renderStep1_BasicInfo(data, editModel) {
        console.log('[TrainModelWizard] Renderizando paso 1 - Información Básica');
        console.log('[TrainModelWizard] Data recibida:', data);
        console.log('[TrainModelWizard] EditModel:', editModel);

        const container = document.createElement('div');
        container.className = 'wizard-form';
        console.log('[TrainModelWizard] Container creado:', container);

        // Prellenar datos si estamos editando
        if (editModel && !data.modelName) {
            data.modelId = editModel.id;
            data.modelName = editModel.name;
            data.modelDescription = editModel.description || '';
            console.log('[TrainModelWizard] Datos prellenados desde editModel');
        }

        // Templates - Solo mostrar si NO estamos editando
        if (!editModel && window.TrainTemplates) {
            const templatesGroup = document.createElement('div');
            templatesGroup.className = 'form-group';
            templatesGroup.innerHTML = `
                <label class="form-label">
                    <span class="tooltip-wrapper">
                        Comenzar desde una plantilla
                        <span class="tooltip-icon" title="Selecciona una plantilla predefinida para comenzar más rápido o crea un modelo desde cero">?</span>
                    </span>
                </label>
                <div id="template-selector" class="template-grid">
                </div>
                <small class="form-help">Selecciona una plantilla o comienza desde cero</small>
            `;
            container.appendChild(templatesGroup);

            const templateGrid = templatesGroup.querySelector('#template-selector');
            const templates = window.TrainTemplates.getAll();

            templates.forEach(template => {
                const templateCard = document.createElement('div');
                templateCard.className = 'template-card';
                templateCard.dataset.templateId = template.id;
                templateCard.innerHTML = `
                    <div class="template-icon">${template.icon}</div>
                    <div class="template-name">${template.name}</div>
                    <div class="template-description">${template.description}</div>
                `;

                // Marcar como seleccionado si es el actual
                if (data.selectedTemplate === template.id) {
                    templateCard.classList.add('selected');
                }

                templateCard.addEventListener('click', () => {
                    // Deseleccionar todos
                    templateGrid.querySelectorAll('.template-card').forEach(card => {
                        card.classList.remove('selected');
                    });
                    // Seleccionar este
                    templateCard.classList.add('selected');
                    data.selectedTemplate = template.id;
                    data.baseModelId = null;
                    const baseSel = container.querySelector('#base-model-select');
                    if (baseSel) baseSel.value = '';

                    // Autocompletar nombre si está vacío
                    const nameInput = container.querySelector('#model-name');
                    if (!nameInput.value.trim()) {
                        nameInput.value = template.name;
                        data.modelName = template.name;
                    }
                });

                templateGrid.appendChild(templateCard);
            });
        }

        // Partir de un tren que ya existe
        const existingModels = Object.values(window.trainModels || {}).filter(m => m && m.coaches && m.coaches.length);
        if (!editModel && existingModels.length) {
            const baseGroup = document.createElement('div');
            baseGroup.className = 'form-group base-model-group';
            baseGroup.innerHTML = `
                <label for="base-model-select" class="form-label">
                    <span class="tooltip-wrapper">
                        O partir de un tren existente
                        <span class="tooltip-icon" title="Copia los coches de un modelo ya existente para modificar solo las diferencias">?</span>
                    </span>
                </label>
                <select id="base-model-select" class="form-input">
                    <option value="">— Ninguno —</option>
                    ${existingModels.map(m => `<option value="${window.escapeHtml(m.id)}">${window.escapeHtml(m.name || m.id)}</option>`).join('')}
                </select>
                <small class="form-help">Se copiarán sus coches y podrás ajustarlos después</small>
            `;
            container.appendChild(baseGroup);

            const baseSel = baseGroup.querySelector('#base-model-select');
            baseSel.value = data.baseModelId || '';
            baseSel.addEventListener('change', () => {
                data.baseModelId = baseSel.value || null;
                if (data.baseModelId) {
                    data.selectedTemplate = null;
                    container.querySelectorAll('.template-card').forEach(c => c.classList.remove('selected'));
                    const nameInput = container.querySelector('#model-name');
                    const base = window.trainModels[data.baseModelId];
                    if (nameInput && !nameInput.value.trim() && base) {
                        nameInput.value = `${base.name || base.id} (copia)`;
                        data.modelName = nameInput.value;
                    }
                }
            });
        }

        // Campo: Nombre del Modelo
        const nameGroup = document.createElement('div');
        nameGroup.className = 'form-group';
        nameGroup.innerHTML = `
            <label for="model-name" class="form-label">
                <span class="tooltip-wrapper">
                    Nombre del Modelo <span class="required">*</span>
                    <span class="tooltip-icon" title="Un nombre descriptivo que te ayude a identificar este modelo de tren">?</span>
                </span>
            </label>
            <input
                type="text"
                id="model-name"
                class="form-input"
                placeholder="Ej: Tren Regional 3 Coches"
                value="${window.escapeHtml(data.modelName)}"
            />
            <small class="form-help">Nombre descriptivo para identificar este modelo</small>
        `;
        container.appendChild(nameGroup);

        // Campo: Descripción (opcional)
        const descGroup = document.createElement('div');
        descGroup.className = 'form-group';
        descGroup.innerHTML = `
            <label for="model-description" class="form-label">
                <span class="tooltip-wrapper">
                    Descripción (opcional)
                    <span class="tooltip-icon" title="Información adicional sobre las características de este modelo">?</span>
                </span>
            </label>
            <textarea
                id="model-description"
                class="form-input"
                rows="3"
                placeholder="Ej: Modelo para trayectos cortos con 3 coches"
            >${window.escapeHtml(data.modelDescription)}</textarea>
            <small class="form-help">Información adicional sobre este modelo</small>
        `;
        container.appendChild(descGroup);

        // Escuchar cambios
        const nameInput = nameGroup.querySelector('#model-name');
        const descInput = descGroup.querySelector('#model-description');

        nameInput.addEventListener('input', (e) => {
            data.modelName = e.target.value.trim();
        });

        descInput.addEventListener('input', (e) => {
            data.modelDescription = e.target.value.trim();
        });

        console.log('[TrainModelWizard] Container HTML:', container.innerHTML.substring(0, 200));
        console.log('[TrainModelWizard] Retornando container con', container.children.length, 'hijos');
        return container;
    },

    /**
     * Valida el paso 1
     */
    validateStep1(data) {
        if (!data.modelName || data.modelName.trim() === '') {
            return 'Por favor, ingresa un nombre para el modelo.';
        }
        return true;
    },

    /**
     * Guarda datos del paso 1
     */
    saveStep1(data, editModel) {
        // Generar ID si no existe (nuevo modelo)
        if (!data.modelId) {
            data.modelId = window.IdGenerator.generateCustomId('custom');
        }
        data.custom = true;
        data.createdAt = data.createdAt || new Date().toISOString();

        // Copiar coches de un tren existente si se eligió como base
        if (!editModel && data.baseModelId && !data.coaches) {
            const base = (window.trainModels || {})[data.baseModelId];
            if (base && base.coaches) {
                let flattened = false;
                data.coaches = base.coaches.map(c => {
                    const copy = JSON.parse(JSON.stringify(c));
                    // Los modelos con variantes (464, 470) se copian con su primera variante
                    if (!copy.layout && copy.variants) {
                        const first = Object.values(copy.variants)[0];
                        copy.layout = (first && first.layout) || [];
                        flattened = true;
                    }
                    delete copy.variants;
                    return copy;
                });
                if (flattened && window.CoachGenerator) {
                    let n = 1;
                    data.coaches.forEach(c => {
                        const r = window.CoachGenerator.renumberLayout(c.layout, n);
                        c.layout = r.layout;
                        n = r.next;
                    });
                }
            }
        }

        // Aplicar template si fue seleccionado y no estamos editando
        if (!editModel && data.selectedTemplate && window.TrainTemplates && !data.coaches) {
            const template = window.TrainTemplates.getTemplate(data.selectedTemplate);
            if (template && template.coaches) {
                // Clonar coaches del template
                data.coaches = JSON.parse(JSON.stringify(template.coaches));
                console.log('[TrainModelWizard] Template aplicado:', data.selectedTemplate);
            }
        }
    },

    // ========================================================================
    // PASO 2: CONFIGURACIÓN DE COCHES
    // ========================================================================

    /**
     * Renderiza el paso 2
     */
    renderStep2_Coaches(data, editModel = null) {
        const container = document.createElement('div');
        container.className = 'wizard-form';

        // Inicializar coches si no existen
        if (!data.coaches || data.coaches.length === 0) {
            if (editModel && editModel.coaches && editModel.coaches.length > 0) {
                // Cargar coches del modelo a editar
                data.coaches = JSON.parse(JSON.stringify(editModel.coaches)); // Deep copy
            } else {
                // Crear coche por defecto
                data.coaches = [
                    { id: 'C1', name: 'Coche 1', layout: [] }
                ];
            }
        }

        // Campo: Número de coches
        const countGroup = document.createElement('div');
        countGroup.className = 'form-group';
        countGroup.innerHTML = `
            <label for="coach-count" class="form-label">
                <span class="tooltip-wrapper">
                    Número de Coches <span class="required">*</span>
                    <span class="tooltip-icon" title="Define cuántos coches tendrá tu tren. Puedes aumentar o reducir este número más tarde, pero se perderán los layouts al eliminar coches">?</span>
                </span>
            </label>
            <input
                type="number"
                id="coach-count"
                class="form-input"
                min="1"
                max="20"
                value="${data.coaches.length}"
            />
            <small class="form-help">Cantidad de coches que tendrá el tren (1-20)</small>
        `;
        container.appendChild(countGroup);

        // Lista de coches
        const coachesListContainer = document.createElement('div');
        coachesListContainer.className = 'form-group';
        coachesListContainer.innerHTML = `
            <label class="form-label">
                <span class="tooltip-wrapper">
                    Nombres de los Coches
                    <span class="tooltip-icon" title="Asigna un nombre identificativo a cada coche. Estos nombres te ayudarán a reconocerlos al diseñar los layouts">?</span>
                </span>
            </label>
        `;

        const coachesList = document.createElement('div');
        coachesList.id = 'coaches-list';
        coachesList.className = 'coaches-list';
        coachesListContainer.appendChild(coachesList);

        container.appendChild(coachesListContainer);

        // Renderizar lista de coches
        const renderCoachesList = () => {
            coachesList.innerHTML = '';
            data.coaches.forEach((coach, index) => {
                const coachItem = document.createElement('div');
                coachItem.className = 'coach-item';
                coachItem.innerHTML = `
                    <div class="coach-number">${index + 1}</div>
                    <input
                        type="text"
                        class="form-input coach-name-input"
                        data-index="${index}"
                        placeholder="Nombre del coche"
                        value="${window.escapeHtml(coach.name || `Coche ${index + 1}`)}"
                    />
                `;

                const input = coachItem.querySelector('.coach-name-input');
                input.addEventListener('input', (e) => {
                    data.coaches[index].name = e.target.value.trim() || `Coche ${index + 1}`;
                });

                coachesList.appendChild(coachItem);
            });
        };

        renderCoachesList();

        // Escuchar cambios en número de coches
        const countInput = countGroup.querySelector('#coach-count');
        countInput.addEventListener('change', (e) => {
            const newCount = parseInt(e.target.value, 10);
            if (isNaN(newCount) || newCount < 1) {
                e.target.value = data.coaches.length;
                return;
            }

            const currentCount = data.coaches.length;

            if (newCount > currentCount) {
                // Agregar coches
                for (let i = currentCount; i < newCount; i++) {
                    data.coaches.push({
                        id: `C${i + 1}`,
                        name: `Coche ${i + 1}`,
                        layout: []
                    });
                }
            } else if (newCount < currentCount) {
                // Eliminar coches
                if (confirm(`¿Estás seguro de eliminar ${currentCount - newCount} coche(s)? Se perderán sus layouts.`)) {
                    data.coaches = data.coaches.slice(0, newCount);
                } else {
                    e.target.value = currentCount;
                    return;
                }
            }

            renderCoachesList();
        });

        return container;
    },

    /**
     * Valida el paso 2
     */
    validateStep2(data) {
        if (!data.coaches || data.coaches.length === 0) {
            return 'Debe haber al menos 1 coche.';
        }

        for (let i = 0; i < data.coaches.length; i++) {
            if (!data.coaches[i].name || data.coaches[i].name.trim() === '') {
                return `Por favor, ingresa un nombre para el Coche ${i + 1}.`;
            }
        }

        return true;
    },

    /**
     * Guarda datos del paso 2
     */
    saveStep2(data) {
        // Asegurar que cada coche tenga un ID único
        data.coaches.forEach((coach, index) => {
            if (!coach.id) {
                coach.id = `C${index + 1}`;
            }
            if (!coach.layout) {
                coach.layout = [];
            }
        });
    },

    // ========================================================================
    // PASO 3: EDITOR DE LAYOUTS
    // ========================================================================

    /**
     * Renderiza el paso 3
     */
    renderStep3_Layouts(data) {
        const container = document.createElement('div');
        container.className = 'wizard-layouts-editor';

        // Selector de coche
        const coachSelector = document.createElement('div');
        coachSelector.className = 'coach-selector';
        coachSelector.innerHTML = `
            <div class="coach-tabs" role="tablist" aria-label="Coches"></div>
            <input type="text" class="form-input coach-rename" placeholder="Nombre del coche" aria-label="Nombre del coche" />
            <select id="coach-selector" class="form-input" hidden>
                ${data.coaches.map((coach, index) => `
                    <option value="${index}">${window.escapeHtml(coach.name)}</option>
                `).join('')}
            </select>
        `;
        container.appendChild(coachSelector);

        // Contenedor del editor
        const editorContainer = document.createElement('div');
        editorContainer.id = 'layout-editor-container';
        container.appendChild(editorContainer);

        // Variable para mantener el índice actual
        let currentCoachIndex = 0;

        // Función para calcular el siguiente número de asiento basado en coches anteriores
        const getNextSeatNumber = (upToCoachIndex) => {
            let maxSeat = 0;

            // Recorrer todos los coches anteriores al actual
            for (let i = 0; i < upToCoachIndex; i++) {
                const coach = data.coaches[i];
                if (coach.layout) {
                    coach.layout.forEach(section => {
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
                }
            }

            return maxSeat + 1;
        };

        // Función para renderizar el editor del coche actual
        const renderEditor = (coachIndex) => {
            editorContainer.innerHTML = '';
            const coach = data.coaches[coachIndex];

            // Calcular el siguiente número de asiento basado en coches anteriores
            const startNumber = getNextSeatNumber(coachIndex);

            // Crear editor de layout
            const editor = window.SeatLayoutEditor.init({
                layout: coach.layout.length > 0 ? coach.layout : undefined,
                coachName: coach.name,
                startNumber: startNumber, // Pasar número inicial
                onChange: (newLayout) => {
                    // Guardar layout en el coche
                    coach.layout = newLayout;
                }
            });

            editorContainer.appendChild(editor);
        };

        // Renderizar editor inicial
        renderEditor(currentCoachIndex);

        // Barra de acciones rápidas entre coches
        const saveCurrent = () => {
            const ed = window.SeatLayoutEditor;
            if (ed && ed.state) {
                data.coaches[currentCoachIndex].layout = ed.getLayout();
            }
        };

        const toolbar = document.createElement('div');
        toolbar.className = 'coach-quick-actions';
        toolbar.innerHTML = `
            <select class="form-input qa-source" aria-label="Coche origen"></select>
            <button type="button" class="editor-action-btn qa-copy-from">📋 Copiar diseño de este coche aquí</button>
            <button type="button" class="editor-action-btn qa-copy-next">⏩ Copiar este coche a los siguientes</button>
            <button type="button" class="editor-action-btn qa-renumber">🔢 Renumerar todo el tren</button>
        `;
        coachSelector.after(toolbar);

        const sourceSelect = toolbar.querySelector('.qa-source');
        const fillSources = () => {
            sourceSelect.innerHTML = data.coaches
                .map((c, i) => i === currentCoachIndex ? '' : `<option value="${i}">${window.escapeHtml(c.name)}</option>`)
                .join('');
            sourceSelect.style.display = data.coaches.length < 2 ? 'none' : '';
            toolbar.querySelector('.qa-copy-from').disabled = data.coaches.length < 2;
            toolbar.querySelector('.qa-copy-next').disabled = currentCoachIndex >= data.coaches.length - 1;
        };

        // Renumera los asientos de todos los coches de forma continua
        const renumberTrain = () => {
            let n = 1;
            data.coaches.forEach(c => {
                const r = window.CoachGenerator.renumberLayout(c.layout, n);
                c.layout = r.layout;
                n = r.next;
            });
        };

        toolbar.querySelector('.qa-copy-from').addEventListener('click', () => {
            const src = data.coaches[parseInt(sourceSelect.value, 10)];
            if (!src || !src.layout || src.layout.length === 0) {
                alert('El coche origen no tiene diseño todavía.');
                return;
            }
            if (!confirm(`Se reemplazará el diseño de "${data.coaches[currentCoachIndex].name}" por el de "${src.name}". ¿Continuar?`)) return;
            saveCurrent();
            data.coaches[currentCoachIndex].layout = JSON.parse(JSON.stringify(src.layout));
            renumberTrain();
            renderEditor(currentCoachIndex);
        });

        toolbar.querySelector('.qa-copy-next').addEventListener('click', () => {
            const count = data.coaches.length - currentCoachIndex - 1;
            if (!confirm(`Se copiará el diseño de "${data.coaches[currentCoachIndex].name}" a los ${count} coche(s) siguientes, reemplazando su diseño. ¿Continuar?`)) return;
            saveCurrent();
            const base = data.coaches[currentCoachIndex].layout;
            for (let i = currentCoachIndex + 1; i < data.coaches.length; i++) {
                data.coaches[i].layout = JSON.parse(JSON.stringify(base));
            }
            renumberTrain();
            renderEditor(currentCoachIndex);
        });

        toolbar.querySelector('.qa-renumber').addEventListener('click', () => {
            saveCurrent();
            renumberTrain();
            renderEditor(currentCoachIndex);
        });

        fillSources();

        // Pestañas de coches + renombrar + añadir coche
        const selector = coachSelector.querySelector('#coach-selector');
        const tabsEl = coachSelector.querySelector('.coach-tabs');
        const renameInput = coachSelector.querySelector('.coach-rename');

        const syncSelectorOptions = () => {
            selector.innerHTML = data.coaches
                .map((c, i) => `<option value="${i}">${window.escapeHtml(c.name)}</option>`).join('');
            selector.value = String(currentCoachIndex);
        };

        const renderTabs = () => {
            tabsEl.innerHTML = '';
            data.coaches.forEach((coach, i) => {
                const tab = document.createElement('button');
                tab.type = 'button';
                tab.className = 'coach-tab' + (i === currentCoachIndex ? ' active' : '');
                tab.setAttribute('role', 'tab');
                tab.textContent = coach.name;
                tab.addEventListener('click', () => {
                    if (i === currentCoachIndex) return;
                    selector.value = String(i);
                    selector.dispatchEvent(new Event('change'));
                });
                tabsEl.appendChild(tab);
            });
            if (data.coaches.length < 20) {
                const add = document.createElement('button');
                add.type = 'button';
                add.className = 'coach-tab coach-tab-add';
                add.textContent = '+ Coche';
                add.addEventListener('click', () => {
                    saveCurrent();
                    const n = data.coaches.length + 1;
                    data.coaches.push({ id: `C${n}`, name: `Coche ${n}`, layout: [] });
                    currentCoachIndex = n - 1;
                    syncSelectorOptions();
                    renderTabs();
                    fillSources();
                    renderEditor(currentCoachIndex);
                });
                tabsEl.appendChild(add);
            }
            renameInput.value = data.coaches[currentCoachIndex].name;
            const activeTab = tabsEl.querySelector('.coach-tab.active');
            if (activeTab) {
                tabsEl.scrollLeft = activeTab.offsetLeft - (tabsEl.clientWidth - activeTab.offsetWidth) / 2;
            }
        };

        renameInput.addEventListener('input', () => {
            const name = renameInput.value.trim() || `Coche ${currentCoachIndex + 1}`;
            data.coaches[currentCoachIndex].name = name;
            const tab = tabsEl.querySelectorAll('.coach-tab:not(.coach-tab-add)')[currentCoachIndex];
            if (tab) tab.textContent = name;
            syncSelectorOptions();
            fillSources();
        });

        // Escuchar cambios en el selector (lo dispara también cada pestaña)
        selector.addEventListener('change', (e) => {
            // Guardar el layout del coche actual antes de cambiar
            const editor = window.SeatLayoutEditor;
            if (editor && editor.state) {
                data.coaches[currentCoachIndex].layout = editor.getLayout();
            }

            currentCoachIndex = parseInt(e.target.value, 10);
            renderTabs();
            fillSources();
            renderEditor(currentCoachIndex);
        });

        renderTabs();

        return container;
    },

    /**
     * Valida el paso 3
     */
    validateStep3(data) {
        // Guardar el layout actual antes de validar
        const editor = window.SeatLayoutEditor;
        if (editor && editor.state) {
            const currentCoachIndex = parseInt(
                document.getElementById('coach-selector')?.value || '0',
                10
            );
            data.coaches[currentCoachIndex].layout = editor.getLayout();
        }

        // Recopilar todos los números de asientos del tren completo
        const seatNumbers = {}; // { number: coachName }

        // Validar que cada coche tenga al menos un layout
        for (let i = 0; i < data.coaches.length; i++) {
            const coach = data.coaches[i];
            if (!coach.layout || coach.layout.length === 0) {
                return `El ${coach.name} no tiene ningún layout definido. Por favor, agrega al menos una sección.`;
            }

            // Validar que haya al menos una sección de asientos
            const hasSeats = coach.layout.some(section => section.type === 'seats');
            if (!hasSeats) {
                return `El ${coach.name} debe tener al menos una sección de asientos.`;
            }

            // Recopilar números de asientos para detectar duplicados
            coach.layout.forEach(section => {
                if (section.type === 'seats' && section.positions) {
                    section.positions.forEach(row => {
                        row.forEach(pos => {
                            if (typeof pos === 'number') {
                                if (seatNumbers[pos]) {
                                    // Número duplicado encontrado!
                                    return `❌ Error: El número de asiento ${pos} está duplicado.\n\nSe encuentra en:\n• ${seatNumbers[pos]}\n• ${coach.name}\n\nPor favor, corrige los números duplicados antes de continuar.`;
                                }
                                seatNumbers[pos] = coach.name;
                            }
                        });
                    });
                }
            });
        }

        // Hacer una segunda pasada para detectar duplicados que puedan haberse saltado
        for (const seatNum in seatNumbers) {
            let count = 0;
            let coaches = [];

            data.coaches.forEach(coach => {
                coach.layout.forEach(section => {
                    if (section.type === 'seats' && section.positions) {
                        section.positions.forEach(row => {
                            row.forEach(pos => {
                                if (pos == seatNum) {
                                    count++;
                                    if (!coaches.includes(coach.name)) {
                                        coaches.push(coach.name);
                                    }
                                }
                            });
                        });
                    }
                });
            });

            if (count > 1) {
                return `❌ Error: El número de asiento ${seatNum} está duplicado.\n\nSe encuentra en:\n${coaches.map(c => `• ${c}`).join('\n')}\n\nPor favor, corrige los números duplicados antes de continuar.`;
            }
        }

        return true;
    },

    /**
     * Guarda datos del paso 3
     */
    saveStep3(data) {
        // Guardar el layout del coche actual
        const editor = window.SeatLayoutEditor;
        if (editor && editor.state) {
            const currentCoachIndex = parseInt(
                document.getElementById('coach-selector')?.value || '0',
                10
            );
            data.coaches[currentCoachIndex].layout = editor.getLayout();
        }

        // Validar layouts con el validador
        data.coaches.forEach(coach => {
            const validation = window.ConfigValidator.validateTrainModel({
                id: data.modelId,
                name: data.modelName,
                custom: true,
                coaches: [coach]
            });

            if (!validation.valid && validation.errors.length > 0) {
                console.warn(`Advertencia en ${coach.name}:`, validation.errors);
            }
        });
    },

    // ========================================================================
    // PASO 4: VISTA PREVIA
    // ========================================================================

    /**
     * Renderiza el paso 4
     */
    renderStep4_Preview(data) {
        const container = document.createElement('div');
        container.className = 'wizard-preview';

        // Información del modelo
        const infoSection = document.createElement('div');
        infoSection.className = 'preview-section';
        infoSection.innerHTML = `
            <h3 class="preview-section-title">Información del Modelo</h3>
            <div class="preview-info">
                <div class="preview-info-item">
                    <strong>Nombre:</strong> ${window.escapeHtml(data.modelName)}
                </div>
                ${data.modelDescription ? `
                    <div class="preview-info-item">
                        <strong>Descripción:</strong> ${window.escapeHtml(data.modelDescription)}
                    </div>
                ` : ''}
                <div class="preview-info-item">
                    <strong>Número de Coches:</strong> ${data.coaches.length}
                </div>
                <div class="preview-info-item">
                    <strong>ID:</strong> <code>${window.escapeHtml(data.modelId)}</code>
                </div>
            </div>
        `;
        container.appendChild(infoSection);

        // Vista previa de coches
        const coachesSection = document.createElement('div');
        coachesSection.className = 'preview-section';
        coachesSection.innerHTML = `
            <h3 class="preview-section-title">Vista Previa de Coches</h3>
        `;

        data.coaches.forEach((coach, index) => {
            const coachPreview = document.createElement('div');
            coachPreview.className = 'preview-coach';

            const coachTitle = document.createElement('h4');
            coachTitle.className = 'preview-coach-title';
            coachTitle.textContent = coach.name;
            coachPreview.appendChild(coachTitle);

            const preview = window.LayoutPreview.createPreview(coach.layout, coach.name);
            coachPreview.appendChild(preview);

            coachesSection.appendChild(coachPreview);
        });

        container.appendChild(coachesSection);

        // Mensaje de confirmación
        const confirmSection = document.createElement('div');
        confirmSection.className = 'preview-section preview-confirm';
        confirmSection.innerHTML = `
            <p class="preview-confirm-text">
                ¿Todo se ve correcto? Haz clic en <strong>Finalizar</strong> para guardar este modelo.
            </p>
        `;
        container.appendChild(confirmSection);

        return container;
    },

    // ========================================================================
    // COMPLETAR WIZARD
    // ========================================================================

    /**
     * Maneja la finalización del wizard
     * @returns {boolean} true si el modelo se ha guardado
     */
    handleComplete(data, options) {
        try {
            // Crear objeto del modelo
            const trainModel = {
                id: data.modelId,
                name: data.modelName,
                description: data.modelDescription,
                custom: true,
                createdAt: data.createdAt,
                coaches: data.coaches,
                _isEdit: !!options.editModel
            };

            // Guardar en ConfigurationManager
            const result = window.ConfigurationManager.saveCustomTrainModel(trainModel);

            if (result.success) {
                alert(`✅ Modelo "${data.modelName}" guardado exitosamente.`);

                if (options.onComplete) {
                    options.onComplete(trainModel);
                }
                return true;
            } else {
                alert(`❌ Error al guardar: ${result.error}`);
            }
        } catch (error) {
            console.error('Error al completar wizard:', error);
            alert(`❌ Error: ${error.message}`);
        }
        return false;
    }
};

// Exportar a window
window.TrainModelWizard = TrainModelWizard;
