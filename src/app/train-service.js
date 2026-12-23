// ============================================================================
// TRAIN-SERVICE.JS - Tren y número de tren en servicio
// ============================================================================

function selectTrain(trainId) {
    if (trainModels[trainId]) {
        const modeloAnterior = state.selectedTrain;

        // Si no cambia el modelo, no hay nada que borrar ni que confirmar
        if (modeloAnterior === trainId) {
            toggleTrainSelector();
            return;
        }

        // Cambiar de modelo borra la plantilla que se deja: confirmar si hay trabajo hecho
        const asientosMarcados = Object.keys(state.seatData || {}).length;
        const hayTrabajo = asientosMarcados > 0 ||
            (state.serviceNotes && state.serviceNotes.trim() !== '') ||
            Object.keys(state.incidents || {}).length > 0;

        if (hayTrabajo) {
            const nombreAnterior = trainModels[modeloAnterior]
                ? trainModels[modeloAnterior].name
                : modeloAnterior;
            const nombreNuevo = trainModels[trainId].name || trainId;

            let msg = `¿Cambiar al ${nombreNuevo}?\n\n`;
            msg += `⚠️ SE BORRARÁ lo registrado en el ${nombreAnterior}:\n`;
            if (asientosMarcados > 0) msg += `• ${asientosMarcados} asiento(s) registrados\n`;
            if (Object.keys(state.incidents || {}).length > 0) msg += '• Incidencias\n';
            if (state.serviceNotes && state.serviceNotes.trim() !== '') msg += '• Notas del servicio\n';
            msg += '• Backups automáticos\n\n';
            msg += 'ℹ️ El resumen de la jornada se conserva.\n\n';
            msg += '¿Continuar?';

            if (!confirm(msg)) return;
        }

        // Cerrar el tren actual en el historial de jornada antes de cambiar
        if (state.trainNumber && typeof closeCurrentShiftEntry === 'function') {
            closeCurrentShiftEntry();
        }

        // Borrar la plantilla que se deja: no debe reaparecer al volver a este modelo
        if (window.clearTrainData) clearTrainData(modeloAnterior);

        state.selectedTrain = trainId;

        // 🔴 NUEVO: Manejar correctamente el primer coche
        const firstCoach = trainModels[trainId].coaches[0];
        state.selectedCoach = firstCoach.id;

        state.seatData = {};
        state.trainDirection = {};
        state.selectedSeat = null;
        state.searchQuery = "";
        state.coachPositions = {};
        state.incidents = {};
        state.coachNotes = {};
        // Las paradas importantes son globales: no dependen del tren ni del servicio
        state.importantStop = localStorage.getItem('importantStop') || null;
        state.importantStop2 = localStorage.getItem('importantStop2') || null;

        localStorage.setItem("selectedTrain", trainId);

        // Cargar datos del nuevo tren
        const saved = localStorage.getItem(`train${trainId}Data`);
        if (saved) {
            try {
                state.seatData = JSON.parse(saved);
            } catch (e) {
                console.error("Error loading data");
            }
        }

        const savedDirection = localStorage.getItem(`train${trainId}Direction`);
        if (savedDirection) {
            try {
                state.trainDirection = JSON.parse(savedDirection);
            } catch (e) {
                console.error("Error loading direction");
            }
        }

        // El resto de lo guardado para este modelo: hay que leerlo antes de saveData(),
        // que si no lo sobrescribiría vacío
        try {
            state.incidents = JSON.parse(localStorage.getItem(`train${trainId}Incidents`)) || {};
            state.coachNotes = JSON.parse(localStorage.getItem(`train${trainId}CoachNotes`)) || {};
        } catch (e) {
            console.error("Error loading incidents or notes");
        }
        // Las notas son de la plantilla que se deja (lo avisa la confirmación). El número
        // de tren y la parada actual son del servicio: se conservan.
        state.serviceNotes = localStorage.getItem(`train${trainId}ServiceNotes`) || "";

        // Series con variantes: recuperar la variante de cada coche
        if (trainHasVariants(trainId)) {
            let savedVariants = null;
            try {
                savedVariants = JSON.parse(localStorage.getItem(`coach${trainId}Variants`));
            } catch (e) {
                console.error(`Error loading ${trainId} variants`);
            }
            setCoachVariants(trainId, savedVariants || {});

            // Datos guardados antes de que la serie tuviera variantes
            migrateSeatKeysToVariants(trainId);
        }

        // Sin esto, al recargar se perdían el número de tren y la parada actual
        saveData();
        render();
    }
    // Registrar inicio del nuevo modelo en el historial de jornada
    if (state.trainNumber && typeof initShiftEntry === 'function') initShiftEntry();

    // Reiniciar backup automático para el nuevo tren
    if (window.clearUndoStack) clearUndoStack();
    startAutoBackup();
    // Cerrar el menú después de cambiar de tren
    setTimeout(() => {
        const selector = document.getElementById('train-selector');
        if (selector && !selector.classList.contains('hidden')) {
            selector.classList.add('hidden');
        }
    }, 50);
}

function toggleTrainSelector() {
    const selector = document.getElementById("train-selector");
    if (selector) {
        selector.classList.toggle("hidden");
    }
}

function openConfigurationManager() {
    // Cerrar el selector de trenes
    const selector = document.getElementById("train-selector");
    if (selector) {
        selector.classList.add("hidden");
    }

    // Abrir el gestor de configuraciones
    if (window.ConfigurationManagerUI) {
        window.ConfigurationManagerUI.open();
    } else {
        alert('El gestor de configuraciones no está disponible');
    }
}

function showTrainNumberPrompt() {
    const currentNumber = state.trainNumber || '';
    const input = prompt('Introduce el número de tren:', currentNumber);

    if (input === null) return; // canceló

    const trimmed = input.trim();
    if (trimmed === '') {
        alert('Por favor, introduce un número de tren válido');
        return;
    }

    // Verificar si la ruta existe en trainRoutes (rutas visibles)
    const routeExists = trainRoutes && trainRoutes[trimmed];
    const isKnown = trainNumbers[trimmed];

    // Si la ruta no está visible, verificar si está oculta
    if (!routeExists && trimmed !== state.trainNumber) {
        // Verificar si está en las rutas ocultas
        const hiddenRoutes = window.ConfigurationManager
            ? window.ConfigurationManager.getHiddenSystemRoutes()
            : [];
        const isHidden = hiddenRoutes.includes(trimmed);

        // Verificar si existe en las rutas originales (sin filtrar)
        const routeExistsInOriginal = window._originalTrainRoutes && window._originalTrainRoutes[trimmed];

        if (isHidden && routeExistsInOriginal) {
            // CASO 1: La ruta existe pero está oculta
            const restoreRoute = confirm(
                `ℹ️ El trayecto del tren ${trimmed} existe pero está oculto.\n\n` +
                `¿Deseas restaurar este trayecto para poder usarlo?`
            );

            if (restoreRoute) {
                // Restaurar la ruta
                const result = window.ConfigurationManager.showSystemRoute(trimmed);
                if (result.success) {
                    console.log(`✅ Ruta ${trimmed} restaurada`);

                    // Recargar datos para que la ruta aparezca
                    if (window.loadJSONData) {
                        window.loadJSONData().then(() => {
                            // Ahora cambiar al tren con la ruta restaurada
                            changeTrainNumber(trimmed);
                        });
                    } else {
                        changeTrainNumber(trimmed);
                    }
                } else {
                    alert('Error al restaurar la ruta: ' + result.error);
                }
            }
            return;
        } else {
            // CASO 2: La ruta no existe en el sistema
            const createRoute = confirm(
                `⚠️ La ruta del tren ${trimmed} no existe en el sistema.\n\n` +
                `¿Deseas crear un nuevo trayecto personalizado para este tren?`
            );

            if (createRoute) {
                // Abrir el wizard de creación de rutas con el número prellenado
                if (window.RouteWizard) {
                    window.RouteWizard.open({
                        mode: 'create',
                        route: { trainNumber: trimmed },
                        availableStops: stops,
                        onComplete: (savedRoute) => {
                            console.log('Ruta creada:', savedRoute);

                            // Recargar datos para que la nueva ruta aparezca
                            if (window.loadJSONData) {
                                window.loadJSONData().then(() => {
                                    // Ahora sí cambiar al tren con la ruta creada
                                    changeTrainNumber(savedRoute.trainNumber);
                                });
                            } else {
                                changeTrainNumber(savedRoute.trainNumber);
                            }
                        },
                        onCancel: () => {
                            console.log('Creación de ruta cancelada');
                        }
                    });
                } else {
                    alert('Error: El wizard de rutas no está disponible');
                }
                return;
            } else {
                // El usuario no quiere crear la ruta, no continuar
                return;
            }
        }
    }

    // Si el número es distinto del actual, mostrar confirmación
    if (trimmed !== state.trainNumber) {
        let confirmMessage = `¿Cambiar al tren número ${trimmed}?\n\n`;
        confirmMessage += '⚠️ ESTO BORRARÁ:\n';
        confirmMessage += '• Todos los asientos registrados\n';
        confirmMessage += '• Notas del servicio\n';
        confirmMessage += '• Incidencias\n';
        confirmMessage += '• Parada actual\n';
        confirmMessage += '• Direcciones del tren\n';
        confirmMessage += '• Backups automáticos\n';
        confirmMessage += '• Los asientos de TODAS las plantillas\n\n';
        confirmMessage += 'ℹ️ El resumen de la jornada se conserva.\n\n';

        if (!isKnown) {
            confirmMessage += '⚠️ Este número no está en la lista.\n';
            confirmMessage += '(No se aplicará esquina doblada automáticamente)\n\n';
        }

        confirmMessage += '¿Continuar?';

        if (!confirm(confirmMessage)) return;

        pushUndo(`Cambiar número de tren → ${trimmed}`);

        // Cerrar el tren actual en el historial de jornada antes de borrar el state
        if (typeof closeCurrentShiftEntry === 'function') closeCurrentShiftEntry();

        // --- BORRAR TODOS LOS DATOS ---
        state.seatData = {};
        state.trainDirection = {};
        state.serviceNotes = "";
        state.incidents = {};
        state.coachNotes = {};
        state.currentStop = null; // 👈 BORRAR PARADA ACTUAL
        lastCopiedSeatData = null;
        state.lastCopiedSeatData = null;

        // Eliminar de localStorage (todos los modelos: es un servicio nuevo)
        clearAllTrainsData();

        // Guardar estado limpio
        saveData();
    }

    // Actualizar número de tren
    state.trainNumber = trimmed;
    saveTrainNumber();

    // Registrar inicio del tren en el historial de jornada
    if (typeof initShiftEntry === 'function') initShiftEntry();

    // Re-renderizar
    render();
}

/**
 * Función auxiliar para cambiar el número de tren (usado después de crear ruta)
 */
function changeTrainNumber(trainNumber) {
    // Verificar si hay datos que borrar
    const hasData = Object.keys(state.seatData || {}).length > 0 ||
                    state.serviceNotes ||
                    Object.keys(state.incidents || {}).length > 0;

    if (hasData) {
        let confirmMessage = `¿Cambiar al tren número ${trainNumber}?\n\n`;
        confirmMessage += '⚠️ ESTO BORRARÁ:\n';
        confirmMessage += '• Todos los asientos registrados\n';
        confirmMessage += '• Notas del servicio\n';
        confirmMessage += '• Incidencias\n';
        confirmMessage += '• Parada actual\n';
        confirmMessage += '• Direcciones del tren\n';
        confirmMessage += '• Backups automáticos\n';
        confirmMessage += '• Los asientos de TODAS las plantillas\n\n';
        confirmMessage += 'ℹ️ El resumen de la jornada se conserva.\n\n';
        confirmMessage += '¿Continuar?';

        if (!confirm(confirmMessage)) return;
    }

    pushUndo(`Cambiar número de tren → ${trainNumber}`);

    // Cerrar el tren actual en el historial de jornada antes de borrar el state
    if (typeof closeCurrentShiftEntry === 'function') closeCurrentShiftEntry();

    // --- BORRAR TODOS LOS DATOS ---
    state.seatData = {};
    state.trainDirection = {};
    state.serviceNotes = "";
    state.incidents = {};
    state.coachNotes = {};
    state.currentStop = null;
    lastCopiedSeatData = null;
    state.lastCopiedSeatData = null;

    // Eliminar de localStorage (todos los modelos: es un servicio nuevo)
    clearAllTrainsData();

    // Limpiar tripulación del turno anterior
    if (typeof clearCrewContacts === 'function') clearCrewContacts();

    // Actualizar número de tren
    state.trainNumber = trainNumber;
    saveTrainNumber();
    saveData();

    // Registrar inicio del nuevo tren en el historial de jornada
    if (typeof initShiftEntry === 'function') initShiftEntry();

    // Descartar el aviso de parada del tren anterior
    if (typeof resetStopSuggestion === 'function') resetStopSuggestion();

    // Re-renderizar
    render();
}

function getTrainFinalStops() {
    if (!state.trainNumber) return [];
    return trainNumbers[state.trainNumber] || [];
}
