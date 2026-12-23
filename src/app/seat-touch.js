// ============================================================================
// SEAT-TOUCH.JS - Toques sobre los asientos, pulsación larga y menú de paradas rápidas
// ============================================================================

// Variables para long tap en asientos
let seatHoldTimer = null;
let seatHoldTriggered = false;
// Variables para detectar scroll vs tap
let touchStartX = 0;
let touchStartY = 0;
let isScrolling = false;

function handleSeatPress(coach, num, event) {
    const key = getSeatKey(coach, num);
    if (filterState.active && filterState.data && !filterState.data.includes(key)) {
        return;
    }

    const seatInfo = state.seatData[key];

    // Guardar posición inicial del toque
    if (event.type === 'touchstart') {
        const touch = event.touches[0];
        touchStartX = touch.clientX;
        touchStartY = touch.clientY;
        isScrolling = false;
    } else if (event.type === 'mousedown') {
        touchStartX = event.clientX;
        touchStartY = event.clientY;
        isScrolling = false;
    }

    seatHoldTriggered = false;
    clearTimeout(seatHoldTimer);

    // Iniciar timer para long press
    seatHoldTimer = setTimeout(() => {
        if (!isScrolling) {
            const scrollBeforeLongPress = window.scrollY || document.documentElement.scrollTop;
            seatHoldTriggered = true;
            if (navigator.vibrate) navigator.vibrate(40);

            const key = getSeatKey(coach, num);
            const seatInfo = state.seatData[key];

            // 🔴 NUEVO: Verificar si tiene PARADA ACTIVA (no solo datos en general)
            const hasActiveStop = seatInfo && seatInfo.stop;

            // 🔴 Long press: solo borrar si tiene parada ACTIVA
            if (hasActiveStop) {
                // Guardar TODO lo que tenía el asiento antes de borrarlo
                const previousSeat = JSON.parse(JSON.stringify(seatInfo));
                const undoStep = pushUndo(`Liberar asiento ${key}`);

                // Añadir parada al historial solo si es anterior o igual a la parada actual del tren
                if (seatInfo.stop && seatInfo.stop.full) {
                    const route = getCurrentRoute();
                    const routeData = state.trainNumber && trainRoutes[state.trainNumber];
                    const isCustom = routeData && routeData.custom === true;
                    const adifMetadata = isCustom ? (routeData.adifStopsMetadata || {}) : {};
                    const currentRouteStop = state.currentStop || null;

                    // Obtener índice de la parada del asiento
                    let seatStopIndex = -1;
                    if (isCustom) {
                        seatStopIndex = route.findIndex(stopId => {
                            if (adifMetadata[stopId]) return adifMetadata[stopId].name === seatInfo.stop.full;
                            if (window.adifStations && window.adifStations[stopId]) return window.adifStations[stopId].name === seatInfo.stop.full;
                            return stopId === seatInfo.stop.full;
                        });
                    } else {
                        seatStopIndex = route.indexOf(seatInfo.stop.full);
                    }

                    // Obtener índice de la parada actual del tren
                    let currentRouteIndex = -1;
                    if (currentRouteStop) {
                        if (isCustom) {
                            currentRouteIndex = route.findIndex(stopId => {
                                if (adifMetadata[stopId]) return adifMetadata[stopId].name === currentRouteStop;
                                if (window.adifStations && window.adifStations[stopId]) return window.adifStations[stopId].name === currentRouteStop;
                                return stopId === currentRouteStop;
                            });
                        } else {
                            currentRouteIndex = route.indexOf(currentRouteStop);
                        }
                    }

                    // Solo guardar en historial si la parada del asiento es anterior o igual a la actual
                    // (o si no hay parada actual definida, tampoco guardar)
                    const shouldAddToHistory = currentRouteIndex !== -1 && seatStopIndex !== -1 && seatStopIndex <= currentRouteIndex;

                    if (shouldAddToHistory) {
                        if (!seatInfo.historial) {
                            seatInfo.historial = [];
                        }
                        if (!seatInfo.historial.includes(seatInfo.stop.full)) {
                            seatInfo.historial.push(seatInfo.stop.full);
                        }
                    }
                }

                // 🔴 NUEVO: Borrar parada, flags Y comentarios (mantener solo historial)
                clearSeatFields(seatInfo);
                // Mantener SOLO: historial

                // 🔴 NUEVO: Si después de borrar no queda nada útil, eliminar la key
                if (!seatInfo.historial || seatInfo.historial.length === 0) {
                    delete state.seatData[key];
                }

                saveData();

// Capturar scroll antes de render
                const scrollPosition = window.scrollY || document.documentElement.scrollTop;

                render();

// Restaurar scroll después de render
                requestAnimationFrame(() => {
                    window.scrollTo(0, scrollPosition);
                });

                showUndoBanner(
                    `Parada eliminada: ${previousSeat.stop.full}`,
                    () => restoreReleasedSeat(key, previousSeat, undoStep)
                );
            }
            else {
                // 🔴 NO tiene parada activa

                // Primero verificar si tiene SOLO checkboxes/comentario (sin parada)
                const hasOnlyMetadata = seatInfo && (
                    seatInfo.enlace ||
                    seatInfo.seguir ||
                    seatInfo.comentarioFlag ||
                    seatInfo.comentario ||
                    seatInfo.pmrFlag
                );

                if (hasOnlyMetadata) {
                    // BORRAR checkboxes y comentarios
                    const previousSeat = JSON.parse(JSON.stringify(seatInfo));
                    const undoStep = pushUndo(`Borrar información de ${key}`);

                    clearSeatFields(seatInfo);

                    // Si no queda historial, eliminar key completa
                    if (!seatInfo.historial || seatInfo.historial.length === 0) {
                        delete state.seatData[key];
                    }

                    saveData();

                    // Capturar scroll antes de render
                    const scrollPosition = window.scrollY || document.documentElement.scrollTop;
                    isLongPressActive = false;
                    render();
                    requestAnimationFrame(() => {
                        window.scrollTo(0, scrollPosition);
                    });

                    showUndoBanner(
                        `Información borrada del asiento ${num}`,
                        () => restoreReleasedSeat(key, previousSeat, undoStep)
                    );

                    // IMPORTANTE: Salir aquí para no continuar con asignar parada
                    return;
                }

                // Si llegamos aquí: NO tiene parada NI metadata

                // 🚫 Si el modo copiado rápido está activo → copiar toda la información
                if (state.copyMode && lastCopiedSeatData) {
                    const key = getSeatKey(coach, num);
                    pushUndo(`Pegar en ${key}`);

                    // Copiar toda la información
                    pasteCopiedSeat(key);

                    saveData();
                    render();
                    return;
                }

                // 🔴 NUEVO: Mostrar menú flotante con opciones de paradas
                showQuickStopMenu(coach, num);
                return;
            }
        }
    }, SEAT_LONG_PRESS_DURATION);
}

// Función para mostrar menú flotante de paradas rápidas
function showQuickStopMenu(coach, num) {
    // Obtener coordenadas guardadas (ya fueron capturadas en handleSeatPress)
    let clientX = touchStartX || 100;
    let clientY = touchStartY || 100;

    // Obtener información de la ruta
    const routeData = state.trainNumber && trainRoutes[state.trainNumber];
    const isCustomRoute = routeData && (routeData.custom === true || (Array.isArray(routeData) && routeData.custom === true));
    const route = getCurrentRoute();

    if (!route || route.length === 0) {
        // No hay ruta configurada, no mostrar menú
        return;
    }

    // Obtener parada final
    let finalStopName = route[route.length - 1];

    // Ajustes de parada efectiva (solo para rutas del sistema)
    if (!isCustomRoute) {
        if (finalStopName === 'Miranda') {
            finalStopName = 'Vitoria Gasteiz';
        } else if (finalStopName === 'Logroño') {
            finalStopName = 'Castejón';
        }
    }

    // Filtrar paradas importantes que ya han sido superadas por la parada actual
    const activeStop1 = state.importantStop && !isStopPassed(state.importantStop) ? state.importantStop : null;
    const activeStop2 = state.importantStop2 && !isStopPassed(state.importantStop2) ? state.importantStop2 : null;

    // Si no hay parada importante activa, asignar directamente la parada final
    if (!activeStop1 && !activeStop2) {
        assignQuickStop(coach, num, finalStopName, isCustomRoute);
        return;
    }

    // Crear menú flotante
    const menuHTML = `
        <div class="quick-stop-menu-overlay" onclick="closeQuickStopMenu()">
            <div class="quick-stop-menu" style="left: ${clientX}px; top: ${clientY}px;" onclick="event.stopPropagation();">
                <button class="quick-stop-option final-stop"
                        data-coach="${escapeHtml(coach)}" data-num="${escapeHtml(String(num))}"
                        data-stop="${escapeHtml(finalStopName)}" data-custom="${isCustomRoute}"
                        onclick="assignQuickStop(this.dataset.coach, this.dataset.num, this.dataset.stop, this.dataset.custom === 'true')">
                    <span class="stop-icon">🏁</span>
                    <span class="stop-name">${escapeHtml(finalStopName)}</span>
                </button>
                ${activeStop1 ? `
                    <button class="quick-stop-option important-stop"
                            data-coach="${escapeHtml(coach)}" data-num="${escapeHtml(String(num))}"
                            data-stop="${escapeHtml(activeStop1)}" data-custom="${isCustomRoute}"
                            onclick="assignQuickStop(this.dataset.coach, this.dataset.num, this.dataset.stop, this.dataset.custom === 'true')">
                        <span class="stop-icon">⭐</span>
                        <span class="stop-name">${escapeHtml(activeStop1)}</span>
                    </button>
                ` : ''}
                ${activeStop2 ? `
                    <button class="quick-stop-option important-stop-2"
                            data-coach="${escapeHtml(coach)}" data-num="${escapeHtml(String(num))}"
                            data-stop="${escapeHtml(activeStop2)}" data-custom="${isCustomRoute}"
                            onclick="assignQuickStop(this.dataset.coach, this.dataset.num, this.dataset.stop, this.dataset.custom === 'true')">
                        <span class="stop-icon">⭐⭐</span>
                        <span class="stop-name">${escapeHtml(activeStop2)}</span>
                    </button>
                ` : ''}
            </div>
        </div>
    `;

    // Eliminar menú anterior si existe
    const existingMenu = document.querySelector('.quick-stop-menu-overlay');
    if (existingMenu) {
        existingMenu.remove();
    }

    // Insertar menú
    document.body.insertAdjacentHTML('beforeend', menuHTML);

    // Ajustar posición si se sale de la pantalla
    requestAnimationFrame(() => {
        const menu = document.querySelector('.quick-stop-menu');
        if (menu) {
            const rect = menu.getBoundingClientRect();
            const windowWidth = window.innerWidth;
            const windowHeight = window.innerHeight;

            let adjustedLeft = clientX;
            let adjustedTop = clientY;

            // Ajustar horizontalmente
            if (rect.right > windowWidth) {
                adjustedLeft = windowWidth - rect.width - 10;
            }
            if (adjustedLeft < 10) {
                adjustedLeft = 10;
            }

            // Ajustar verticalmente
            if (rect.bottom > windowHeight) {
                adjustedTop = windowHeight - rect.height - 10;
            }
            if (adjustedTop < 10) {
                adjustedTop = 10;
            }

            menu.style.left = `${adjustedLeft}px`;
            menu.style.top = `${adjustedTop}px`;
        }
    });
}

// Asignar parada desde el menú rápido
function assignQuickStop(coach, num, stopName, isCustomRoute) {
    // Obtener objeto de parada
    let stopObj;
    if (isCustomRoute) {
        // Para rutas custom: la misma abreviatura que ofrece la lista de paradas
        stopObj = getCustomRouteStops(getCurrentRoute()).find(s => s.full === stopName);
    } else {
        // Para rutas del sistema: buscar en stops.json
        stopObj = stops.find(s => s.full === stopName);
    }

    if (stopObj) {
        // Capturar scroll ANTES de cualquier operación
        const scrollPosition = window.scrollY || document.documentElement.scrollTop;

        // Asignar parada sin abrir modal
        const key = getSeatKey(coach, num);
        pushUndo(`Asignar parada ${stopObj.abbr || stopObj.full} → ${key}`);

        if (!state.seatData[key]) {
            state.seatData[key] = {};
        }

        state.seatData[key].stop = stopObj;

        // Guardar datos copiados
        rememberSeatForCopy(key);

        saveData();

        if (navigator.vibrate) {
            navigator.vibrate(30);
        }

        // Cerrar menú
        closeQuickStopMenu();

        // Renderizar y restaurar scroll
        render();
        requestAnimationFrame(() => {
            window.scrollTo(0, scrollPosition);
        });
    }
}

// Cerrar menú flotante
function closeQuickStopMenu() {
    const menu = document.querySelector('.quick-stop-menu-overlay');
    if (menu) {
        menu.remove();
    }
}

function handleSeatMove(coach, num, event) {
    // Calcular distancia del movimiento
    let currentX, currentY;

    if (event.type === 'touchmove') {
        const touch = event.touches[0];
        currentX = touch.clientX;
        currentY = touch.clientY;
    } else if (event.type === 'mousemove') {
        currentX = event.clientX;
        currentY = event.clientY;
    } else {
        return;
    }

    const deltaX = Math.abs(currentX - touchStartX);
    const deltaY = Math.abs(currentY - touchStartY);

    // Si el movimiento supera el umbral, es scroll
    if (deltaX > 18 || deltaY > 18) {
        isScrolling = true;
        clearTimeout(seatHoldTimer);
        seatHoldTriggered = false;
        // NO prevenir aquí - dejar que el scroll funcione naturalmente
    }
}

function handleSeatRelease(coach, num, event) {
    clearTimeout(seatHoldTimer);

    // Si NO fue long press Y NO estamos haciendo scroll, abrir modal
    if (!seatHoldTriggered && !isScrolling) {
        // Solo prevenir si vamos a abrir el modal
        event.preventDefault();
        selectSeat(coach, num);
    }

    // Resetear estados
    seatHoldTriggered = false;
    isScrolling = false;
}

function handleSeatCancel() {
    clearTimeout(seatHoldTimer);
    seatHoldTriggered = false;
    isScrolling = false;
}

function showUndoBanner(message, onUndo) {
    const banner = document.createElement('div');
    banner.className = 'undo-banner';
    banner.innerHTML = `
        <span>${escapeHtml(message)}</span>
        <button class="undo-btn">Deshacer</button>
    `;

    document.body.appendChild(banner);

    const timeout = setTimeout(() => {
        banner.style.animation = 'undoBannerFadeOut 0.35s ease forwards';
        setTimeout(() => banner.remove(), 350);
    }, 5000);

    banner.querySelector('.undo-btn').addEventListener('click', () => {
        clearTimeout(timeout);
        banner.style.animation = 'undoBannerFadeOut 0.35s ease forwards';
        setTimeout(() => banner.remove(), 350);
        onUndo();
    });
}
