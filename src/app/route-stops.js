// ============================================================================
// ROUTE-STOPS.JS - Ruta del tren: parada actual, paradas importantes y lista de paradas
// ============================================================================

// Devuelve true si la parada ya ha sido superada por la parada actual
function isStopPassed(stopName) {
    if (!stopName || !state.currentStop) return false;
    const route = getCurrentRoute();
    const currentIdx = route.indexOf(state.currentStop);
    const stopIdx = route.indexOf(stopName);
    if (currentIdx === -1 || stopIdx === -1) return false;
    return stopIdx <= currentIdx;
}

function openImportantStopSelector() {
    // Cerrar el selector de trenes
    const selector = document.getElementById("train-selector");
    if (selector) {
        selector.classList.add("hidden");
    }

    // Obtener las paradas del trayecto actual
    const route = getCurrentRoute();

    if (!route || route.length === 0) {
        alert('No hay un trayecto configurado para este tren');
        return;
    }

    // Crear modal para seleccionar paradas importantes
    const modalHTML = `
        <div class="modal-overlay" onclick="closeImportantStopSelector(event)">
            <div class="modal important-stop-modal" onclick="event.stopPropagation()">
                <div class="modal-header">
                    <h2>⭐ Configurar Paradas Importantes</h2>
                    <button class="modal-close-btn" onclick="closeImportantStopSelector()">×</button>
                </div>
                <div class="modal-body">
                    <div class="important-stop-legend">
                        <span class="important-stop-legend-item"><span class="legend-badge badge-1">⭐</span> Parada 1</span>
                        <span class="important-stop-legend-item"><span class="legend-badge badge-2">⭐⭐</span> Parada 2</span>
                    </div>
                    <div class="important-stop-list">
                        ${route.map(stop => {
                            const passed = isStopPassed(stop);
                            return `
                            <div class="stop-row ${state.importantStop === stop ? 'selected-1' : ''} ${state.importantStop2 === stop ? 'selected-2' : ''} ${passed ? 'stop-passed' : ''}"
                                 data-stop="${escapeHtml(stop)}">
                                <span class="stop-row-name">${escapeHtml(stop)}</span>
                                <div class="stop-row-badges">
                                    <button class="stop-badge-btn badge-1 ${state.importantStop === stop ? 'active' : ''}"
                                            data-stop="${escapeHtml(stop)}"
                                            onclick="toggleImportantStop(this.dataset.stop, 1)"
                                            ${passed ? 'disabled' : ''}>⭐</button>
                                    <button class="stop-badge-btn badge-2 ${state.importantStop2 === stop ? 'active' : ''}"
                                            data-stop="${escapeHtml(stop)}"
                                            onclick="toggleImportantStop(this.dataset.stop, 2)"
                                            ${passed ? 'disabled' : ''}>⭐⭐</button>
                                </div>
                            </div>`;
                        }).join('')}
                    </div>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHTML);

    // Agregar clase modal-open al body para mostrar el overlay
    document.body.classList.add('modal-open');
    lockBodyScroll();
}

function setImportantStop(stopName, slot) {
    pushUndo('Parada importante');
    if (slot === 2) {
        state.importantStop2 = stopName;
    } else {
        state.importantStop = stopName;
    }
    saveData();

    // Actualizar visualmente sin cerrar el modal
    document.querySelectorAll('.stop-row').forEach(row => {
        const stop = row.dataset.stop;
        row.classList.toggle('selected-1', state.importantStop === stop);
        row.classList.toggle('selected-2', state.importantStop2 === stop);
    });
    document.querySelectorAll('.stop-badge-btn.badge-1').forEach(btn => {
        btn.classList.toggle('active', state.importantStop === btn.dataset.stop);
    });
    document.querySelectorAll('.stop-badge-btn.badge-2').forEach(btn => {
        btn.classList.toggle('active', state.importantStop2 === btn.dataset.stop);
    });
}

function toggleImportantStop(stopName, slot) {
    // Si ya está seleccionada esa parada en ese slot, la deselecciona
    const current = slot === 2 ? state.importantStop2 : state.importantStop;
    setImportantStop(current === stopName ? null : stopName, slot);
}

function closeImportantStopSelector(event) {
    if (!event || event.target === event.currentTarget || event.target.classList.contains('modal-close-btn')) {
        const modal = document.querySelector('.important-stop-modal');
        if (modal) {
            modal.closest('.modal-overlay').remove();
        }
        // Remover clase modal-open y desbloquear scroll
        document.body.classList.remove('modal-open');
        unlockBodyScroll();
    }
}

function applyCurrentStopChange(stopName, route, stopIndex, scrollPosition) {
    pushUndo(`Parada actual → ${stopName}`);
    // Guardar parada actual
    state.currentStop = stopName;
    saveCurrentStop();

    // Obtener todas las paradas hasta la actual (inclusive)
    const routeData = state.trainNumber && trainRoutes[state.trainNumber];
    const isCustom = routeData && routeData.custom === true;
    const adifMetadata = isCustom ? (routeData.adifStopsMetadata || {}) : {};
    const stopsToDelete = route.slice(0, stopIndex + 1);

    // Recorrer todos los asientos y borrar los que tengan paradas anteriores
    let deletedCount = 0;
    const releasedByStop = {}; // { "Parada X": 3, ... } para el historial de jornada
    Object.keys(state.seatData)
        .forEach(key => {
            const seatInfo = state.seatData[key];
            if (seatInfo && seatInfo.stop) {
                const seatStopName = seatInfo.stop.full;

                // Verificar si la parada del asiento está en la lista de paradas a eliminar
                const isInDeleteList = stopsToDelete.some(stopId => {
                    if (isCustom) {
                        if (adifMetadata[stopId]) {
                            return adifMetadata[stopId].name === seatStopName;
                        } else if (window.adifStations && window.adifStations[stopId]) {
                            return window.adifStations[stopId].name === seatStopName;
                        }
                    }
                    return stopId === seatStopName;
                });

                if (isInDeleteList) {
                    // Guardar en historial antes de borrar
                    if (!seatInfo.historial) {
                        seatInfo.historial = [];
                    }
                    // 🔴 NUEVO: Evitar duplicados en el historial
                    if (!seatInfo.historial.includes(seatInfo.stop.full)) {
                        seatInfo.historial.push(seatInfo.stop.full);
                    }

                    // Acumular bajadas por parada para el historial de jornada
                    releasedByStop[seatStopName] = (releasedByStop[seatStopName] || 0) + 1;

                    // Borrar parada, flags y comentario
                    clearSeatFields(seatInfo);
                    // Mantener: historial

                    deletedCount++;
                }
            }
        });

    // Registrar bajadas en el historial de jornada
    if (typeof recordStopReleases === 'function') {
        Object.entries(releasedByStop).forEach(([stop, count]) => recordStopReleases(stop, count));
    }

    saveData();
    state.currentStopSearch = '';
    render();

    // Restaurar scroll de forma sincrónica antes de mostrar cualquier modal/alert
    // (el RAF llegaría tarde si hay un alert() síncrono o lockBodyScroll() de por medio)
    window.scrollTo(0, scrollPosition);
    savedScrollPosition = scrollPosition;

    if (deletedCount > 0) {
        const undoMsg = `Parada actual: <strong>${escapeHtml(stopName)}</strong><br>${deletedCount} asiento(s) liberado(s).<br><br>¿Deshacer este cambio y restaurar los asientos?`;
        window._stopChangeUndoCallback = {
            onConfirm: () => {
                undo();
                requestAnimationFrame(() => { window.scrollTo(0, scrollPosition); });
            },
            onCancel: null
        };
        const modalHTML = `
            <div class="modal-overlay" onclick="closeStopResultModal(false, event)">
                <div class="modal confirm-modal" onclick="event.stopPropagation()">
                    <div class="modal-header">
                        <h3 class="modal-title">Parada cambiada</h3>
                    </div>
                    <div class="confirm-content">
                        <p>${undoMsg}</p>
                    </div>
                    <div class="modal-footer" style="display: flex; flex-direction: column; gap: 0.5rem;">
                        <button class="clear-btn" style="width: 100%; background-color: #4f46e5;" onclick="closeStopResultModal(false)">Aceptar</button>
                        <button class="clear-btn" style="width: 100%;" onclick="closeStopResultModal(true)">Deshacer (restaurar ${deletedCount} asiento(s))</button>
                    </div>
                </div>
            </div>`;
        showModal(modalHTML);
    } else {
        alert(`Parada actual: ${stopName}\n0 asientos liberados`);
    }
}

function closeStopResultModal(doUndo, event) {
    if (event && event.target !== event.currentTarget) return;
    const modal = document.querySelector('.confirm-modal')?.closest('.modal-overlay');
    if (modal) modal.remove();
    if (!document.querySelector('.modal-overlay')) {
        window.unlockBodyScroll();
        // Restaurar scroll tras quitar position:fixed del body
        window.scrollTo(0, savedScrollPosition);
    }
    if (doUndo && window._stopChangeUndoCallback?.onConfirm) {
        window._stopChangeUndoCallback.onConfirm();
    }
    delete window._stopChangeUndoCallback;
}

function setCurrentStop(stopName) {
    if (!state.trainNumber || !trainRoutes[state.trainNumber]) {
        alert('Primero debes seleccionar un número de tren válido');
        return;
    }

    const routeData = trainRoutes[state.trainNumber];
    const route = getCurrentRoute();
    const isCustom = routeData.custom === true;
    const adifMetadata = isCustom ? (routeData.adifStopsMetadata || {}) : {};

    // Para rutas custom, necesitamos buscar por nombre
    let stopIndex = -1;
    if (isCustom) {
        stopIndex = route.findIndex(stopId => {
            if (adifMetadata[stopId]) {
                return adifMetadata[stopId].name === stopName;
            } else if (window.adifStations && window.adifStations[stopId]) {
                return window.adifStations[stopId].name === stopName;
            }
            return stopId === stopName;
        });
    } else {
        stopIndex = route.indexOf(stopName);
    }

    if (stopIndex === -1) {
        alert('Esta parada no está en la ruta del tren ' + state.trainNumber);
        return;
    }

    // Calcular cuántos asientos se liberarán
    const stopsToDelete = route.slice(0, stopIndex + 1);
    let seatsToDelete = 0;

    Object.keys(state.seatData).forEach(key => {
        const seatInfo = state.seatData[key];
        if (seatInfo && seatInfo.stop) {
            // Verificar si la parada del asiento está en la lista de paradas a eliminar
            const seatStopName = seatInfo.stop.full;
            const isInDeleteList = stopsToDelete.some(stopId => {
                if (isCustom) {
                    if (adifMetadata[stopId]) {
                        return adifMetadata[stopId].name === seatStopName;
                    } else if (window.adifStations && window.adifStations[stopId]) {
                        return window.adifStations[stopId].name === seatStopName;
                    }
                }
                return stopId === seatStopName;
            });
            if (isInDeleteList) {
                seatsToDelete++;
            }
        }
    });

    // Verificar si estamos yendo hacia una parada anterior
    const previousStop = state.currentStop || null;
    let previousStopIndex = -1;
    if (previousStop) {
        if (isCustom) {
            previousStopIndex = route.findIndex(stopId => {
                if (adifMetadata[stopId]) {
                    return adifMetadata[stopId].name === previousStop;
                } else if (window.adifStations && window.adifStations[stopId]) {
                    return window.adifStations[stopId].name === previousStop;
                }
                return stopId === previousStop;
            });
        } else {
            previousStopIndex = route.indexOf(previousStop);
        }
    }
    const isGoingBackwards = previousStopIndex !== -1 && previousStopIndex > stopIndex;

    // Construir mensaje de confirmación
    let confirmMessage = `¿Cambiar parada actual a "${stopName}"?\n\n`;

    if (isGoingBackwards) {
        confirmMessage += `⚠️ Esta parada es ANTERIOR a la actual ("${previousStop}").\n\n`;
    }

    if (seatsToDelete > 0) {
        confirmMessage += `Se liberarán ${seatsToDelete} asiento(s) de paradas anteriores.\n\n`;
    } else {
        confirmMessage += `No se liberarán asientos.\n\n`;
    }

    confirmMessage += '¿Continuar?';

    // Capturar posición del scroll ANTES de abrir el modal
    const scrollPosition = window.scrollY || document.documentElement.scrollTop;

    // Mostrar confirmación SIEMPRE
    showConfirmModal(
        confirmMessage,
        () => {
            // ACEPTAR → aplicar el cambio
            applyCurrentStopChange(stopName, route, stopIndex, scrollPosition);
        },
        () => {
            // CANCELAR → no hacer nada
            state.currentStopSearch = '';
            render();
            // Restaurar scroll después del render
            requestAnimationFrame(() => {
                window.scrollTo(0, scrollPosition);
            });
        }
    );
}

function getCurrentRoute() {
    if (!state.trainNumber) return [];
    const route = trainRoutes[state.trainNumber];

    // Debug: ver qué tipo de ruta tenemos
    console.log('[getCurrentRoute] trainNumber:', state.trainNumber);
    console.log('[getCurrentRoute] route:', route);
    console.log('[getCurrentRoute] typeof route:', typeof route);
    console.log('[getCurrentRoute] isArray:', Array.isArray(route));

    // Si no existe la ruta, retornar array vacío
    if (!route) {
        console.log('[getCurrentRoute] ❌ No se encontró ruta');
        return [];
    }

    // Si ya es un array, retornarlo directamente
    if (Array.isArray(route)) {
        console.log('[getCurrentRoute] ✅ Ruta es array, length:', route.length);
        return route;
    }

    // Si es un objeto con propiedad stops, retornar stops
    if (route.stops && Array.isArray(route.stops)) {
        console.log('[getCurrentRoute] ✅ Ruta es objeto con stops, length:', route.stops.length);
        return route.stops;
    }

    // Fallback: array vacío
    console.log('[getCurrentRoute] ❌ Formato desconocido');
    return [];
}

function filterCurrentStops() {
    const query = normalizeText(state.currentStopSearch);
    const route = getCurrentRoute();
    const routeData = state.trainNumber && trainRoutes[state.trainNumber];
    const isCustom = routeData && routeData.custom === true;
    const adifMetadata = isCustom ? (routeData.adifStopsMetadata || {}) : {};

    // Índice de la parada actual para excluir las ya superadas
    let currentIdx = -1;
    if (state.currentStop) {
        if (isCustom) {
            currentIdx = route.findIndex(stopId => {
                const name = adifMetadata[stopId]?.name
                    || window.adifStations?.[stopId]?.name
                    || stopId;
                return name === state.currentStop;
            });
        } else {
            currentIdx = route.indexOf(state.currentStop);
        }
    }

    return route
        .map((stopId, idx) => {
            const name = isCustom
                ? (adifMetadata[stopId]?.name || window.adifStations?.[stopId]?.name || stopId)
                : stopId;
            return { name, idx };
        })
        // Ocultar las paradas ya superadas: retroceder no tiene sentido en
        // un trayecto y liberaría asientos que siguen ocupados. Si la parada
        // actual no se localiza en la ruta (currentIdx === -1) no se filtra
        // nada, para no dejar el selector vacío.
        .filter(({ idx }) => currentIdx === -1 || idx > currentIdx)
        .filter(({ name }) => normalizeText(name).includes(query))
        .map(({ name }) => name);
}

function updateCurrentStopSearch(value) {
    state.currentStopSearch = value;

    // Buscar el contenedor del selector
    const container = document.querySelector('.current-stop-selector');
    if (!container) return;

    // Eliminar dropdown anterior si existe
    const oldDropdown = container.querySelector('.current-stop-dropdown');
    if (oldDropdown) {
        oldDropdown.remove();
    }

    // Si hay texto y resultados, crear nuevo dropdown
    const filtered = filterCurrentStops();

    // Sin resultados pero con texto: si lo escrito es una parada ya superada,
    // explicarlo. Antes un desplegable vacío solo podía ser una errata; ahora
    // también puede ser una parada oculta a propósito.
    if (value && filtered.length === 0) {
        const route = getCurrentRoute();
        const query = normalizeText(value);
        const esPasada = route.some(stop =>
            normalizeText(stop).includes(query) && isStopPassed(stop)
        );
        if (esPasada) {
            container.insertAdjacentHTML('beforeend', `
                <div class="current-stop-dropdown">
                    <div class="stop-option-note">Parada ya superada</div>
                </div>
            `);
        }
        return;
    }

    if (value && filtered.length > 0) {
        const dropdownHTML = `
            <div class="current-stop-dropdown">
                ${filtered.slice(0, 5).map(stop => `
                    <button class="stop-option" data-stop="${escapeHtml(stop)}" onclick="setCurrentStop(this.dataset.stop)">
                        ${escapeHtml(stop)}
                    </button>
                `).join('')}
            </div>
        `;
        container.insertAdjacentHTML('beforeend', dropdownHTML);
        const dd = container.querySelector('.current-stop-dropdown');
        if (dd) {
            // Bloquea propagación normal
            dd.addEventListener(
                'wheel',
                (e) => {
                    // Lógica para evitar scroll “de fuga” al llegar al borde
                    const atTop = dd.scrollTop === 0;
                    const atBottom =
                        dd.scrollHeight - dd.clientHeight === Math.ceil(dd.scrollTop);

                    if ((atTop && e.deltaY < 0) || (atBottom && e.deltaY > 0)) {
                        e.preventDefault();      // Evitar desplazamiento de fondo
                    }
                    e.stopPropagation();
                },
                { passive: false }
            );

            dd.addEventListener(
                'touchmove',
                (e) => {
                    const atTop = dd.scrollTop === 0;
                    const atBottom =
                        dd.scrollHeight - dd.clientHeight === Math.ceil(dd.scrollTop);

                    const touch = e.touches[0];
                    const deltaY = (dd._lastTouchY || touch.clientY) - touch.clientY;
                    dd._lastTouchY = touch.clientY;

                    if ((atTop && deltaY < 0) || (atBottom && deltaY > 0)) {
                        e.preventDefault();
                    }
                    e.stopPropagation();
                },
                { passive: false }
            );
        }


    }
}

/**
 * Genera una abreviatura única de 3 letras para un nombre de estación
 * @param {string} name - Nombre de la estación
 * @param {Set} usedAbbrs - Set de abreviaturas ya usadas
 * @returns {string} Abreviatura única de 3 letras
 */
function generateUniqueAbbr(name, usedAbbrs) {
    // Limpiar el nombre: eliminar caracteres especiales y convertir a mayúsculas
    const cleanName = name.toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '') // Eliminar acentos
        .replace(/[^A-Z\s]/g, ''); // Solo letras y espacios

    // Estrategia 1: Primeras 3 letras de palabras significativas
    const words = cleanName.split(/\s+/).filter(w => w.length > 0);

    // Filtrar palabras no significativas
    const meaningfulWords = words.filter(w =>
        !['DE', 'DEL', 'LA', 'EL', 'LOS', 'LAS'].includes(w)
    );

    // Si hay palabras significativas, usar sus iniciales
    if (meaningfulWords.length >= 2) {
        // Tomar primera letra de las primeras 3 palabras significativas
        let abbr = meaningfulWords.slice(0, 3).map(w => w[0]).join('');
        if (abbr.length === 3 && !usedAbbrs.has(abbr)) {
            return abbr;
        }
    }

    // Estrategia 2: Primera palabra significativa (3 primeras letras)
    if (meaningfulWords.length > 0) {
        const firstWord = meaningfulWords[0];
        if (firstWord.length >= 3) {
            let abbr = firstWord.substring(0, 3);
            if (!usedAbbrs.has(abbr)) {
                return abbr;
            }

            // Si está ocupada, probar con variaciones
            for (let i = 1; i < firstWord.length - 1; i++) {
                abbr = firstWord[0] + firstWord[i] + firstWord[i + 1];
                if (!usedAbbrs.has(abbr)) {
                    return abbr;
                }
            }
        }
    }

    // Estrategia 3: Combinación de primera y segunda palabra
    if (meaningfulWords.length >= 2) {
        const w1 = meaningfulWords[0];
        const w2 = meaningfulWords[1];

        // Probar: 2 letras primera + 1 letra segunda
        if (w1.length >= 2 && w2.length >= 1) {
            let abbr = w1.substring(0, 2) + w2[0];
            if (!usedAbbrs.has(abbr)) {
                return abbr;
            }
        }

        // Probar: 1 letra primera + 2 letras segunda
        if (w1.length >= 1 && w2.length >= 2) {
            let abbr = w1[0] + w2.substring(0, 2);
            if (!usedAbbrs.has(abbr)) {
                return abbr;
            }
        }
    }

    // Estrategia 4: Usar todas las letras disponibles (primeras 3)
    const allLetters = cleanName.replace(/\s/g, '');
    if (allLetters.length >= 3) {
        let abbr = allLetters.substring(0, 3);
        if (!usedAbbrs.has(abbr)) {
            return abbr;
        }

        // Probar con diferentes posiciones
        for (let i = 0; i < allLetters.length - 2; i++) {
            abbr = allLetters.substring(i, i + 3);
            if (!usedAbbrs.has(abbr)) {
                return abbr;
            }
        }
    }

    // Estrategia 5: Agregar números si todo lo demás falla
    const baseAbbr = allLetters.substring(0, 2);
    for (let num = 1; num <= 99; num++) {
        const abbr = baseAbbr + num;
        if (!usedAbbrs.has(abbr)) {
            return abbr;
        }
    }

    // Último recurso: primeras 3 letras con sufijo aleatorio
    return cleanName.substring(0, 3);
}

// Paradas de una ruta personalizada con su abreviatura, única dentro de la ruta
function getCustomRouteStops(routeStops) {
    const usedAbbrs = new Set();
    return routeStops.map(full => {
        const abbr = generateUniqueAbbr(full, usedAbbrs);
        usedAbbrs.add(abbr);
        return { full, abbr };
    });
}

// Filtrar paradas
function getFilteredStops() {
    const query = normalizeText(state.searchQuery);

    // Si hay número de tren, filtrar solo las paradas de esa ruta
    let availableStops = stops;
    if (state.trainNumber && trainRoutes[state.trainNumber]) {
        const route = trainRoutes[state.trainNumber];
        const isCustomRoute = route && (route.custom === true || (Array.isArray(route) && route.custom === true));
        const routeStops = getCurrentRoute();

        console.log('[getFilteredStops] trainNumber:', state.trainNumber);
        console.log('[getFilteredStops] isCustomRoute:', isCustomRoute);
        console.log('[getFilteredStops] routeStops:', routeStops);

        if (isCustomRoute) {
            // Para rutas personalizadas: crear objetos de parada dinámicamente
            // desde los nombres/códigos de las paradas en la ruta custom
            console.log('[getFilteredStops] 🟢 Ruta CUSTOM detectada - creando paradas dinámicamente');

            availableStops = getCustomRouteStops(routeStops);

            console.log('[getFilteredStops] availableStops creadas:', availableStops);
        } else {
            // Para rutas del sistema: filtrar contra stops.json
            console.log('[getFilteredStops] 🔵 Ruta del SISTEMA - filtrando contra stops.json');

            availableStops = stops.filter(stop => routeStops.includes(stop.full));

            console.log('[getFilteredStops] availableStops filtradas:', availableStops.length);
        }
    }

    const filtered = availableStops.filter(
        (stop) =>
            normalizeText(stop.full).includes(query) ||
            normalizeText(stop.abbr).includes(query)
    );

    // Ordenar SIEMPRE siguiendo el orden de trainRoutes
    const route = getCurrentRoute();
    const routeData = state.trainNumber && trainRoutes[state.trainNumber];
    const isCustom = routeData && routeData.custom === true;
    const adifMetadata = isCustom ? (routeData.adifStopsMetadata || {}) : {};

    // Si hay búsqueda activa, excluir paradas ya superadas del resultado
    const currentRouteIndex = state.currentStop ? route.indexOf(state.currentStop) : -1;
    const toSort = (query && currentRouteIndex !== -1)
        ? filtered.filter(stop => {
            const idx = isCustom
                ? route.findIndex(stopId =>
                    (adifMetadata[stopId]?.name || window.adifStations?.[stopId]?.name || stopId) === stop.full)
                : route.indexOf(stop.full);
            return idx === -1 || idx > currentRouteIndex;
        })
        : filtered;

    toSort.sort((a, b) => {
        // Para rutas custom con ADIF, necesitamos buscar por nombre o código
        let indexA, indexB;

        if (isCustom) {
            // Buscar índice por nombre o por código (en abbr para ADIF)
            indexA = route.findIndex(stopId => {
                if (adifMetadata[stopId]) {
                    return adifMetadata[stopId].name === a.full;
                } else if (window.adifStations && window.adifStations[stopId]) {
                    return window.adifStations[stopId].name === a.full;
                }
                return stopId === a.full;
            });

            indexB = route.findIndex(stopId => {
                if (adifMetadata[stopId]) {
                    return adifMetadata[stopId].name === b.full;
                } else if (window.adifStations && window.adifStations[stopId]) {
                    return window.adifStations[stopId].name === b.full;
                }
                return stopId === b.full;
            });
        } else {
            indexA = route.indexOf(a.full);
            indexB = route.indexOf(b.full);
        }

        return indexA - indexB;
    });

    console.log('[getFilteredStops] filtered:', toSort.length);
    return toSort;

}

function scrollToCurrentStop() {
    // Esperar a que el DOM esté listo
    requestAnimationFrame(() => {
        const currentStopElement = document.getElementById('current-stop-item');
        const modalList = document.querySelector('.modal-list');

        if (currentStopElement && modalList) {
            // Calcular posición para centrar el elemento
            const elementTop = currentStopElement.offsetTop;
            const elementHeight = currentStopElement.offsetHeight;
            const listHeight = modalList.clientHeight;

            // Ajuste: restar altura de ~2 elementos para subir el centrado
            const offsetAdjustment = elementHeight * 2; // Altura aproximada de 2 paradas

            // Centrar el elemento en la lista con ajuste
            const scrollPosition = elementTop - (listHeight / 2) + (elementHeight / 2) - offsetAdjustment;

            // Hacer scroll suave
            modalList.scrollTo({
                top: Math.max(0, scrollPosition),
                behavior: 'smooth'
            });
        }
    });
}
