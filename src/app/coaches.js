// ============================================================================
// COACHES.JS - Coches: cabeza/cola, selección, deslizamiento, estadísticas y ocupación
// ============================================================================

// Función para determinar si un coche es el primero o último visualmente
function getCoachPosition(coachId) {
    // Verificar si ya está en cache
    if (state.coachPositions && state.coachPositions[coachId]) {
        return state.coachPositions[coachId];
    }

    const currentTrain = trainModels[state.selectedTrain];
    if (!currentTrain || !currentTrain.coaches) {
        return { isFirst: false, isLast: false };
    }

    const coaches = currentTrain.coaches;
    const index = coaches.findIndex(c => c.id === coachId);

    const result = {
        isFirst: index === 0,
        isLast: index === coaches.length - 1
    };

    // Guardar en cache
    if (!state.coachPositions) {
        state.coachPositions = {};
    }
    state.coachPositions[coachId] = result;

    return result;
}

// Función para obtener la etiqueta de cabina según dirección
function getCabinaLabel(coachId) {
    const direction = state.trainDirection[coachId] || "up";
    const position = getCoachPosition(coachId);

    // Con flecha hacia arriba: CABEZA al inicio, COLA al final
    // Con flecha hacia abajo: COLA al inicio, CABEZA al final
    if (direction === "up") {
        if (position.isFirst) return "CABEZA";
        if (position.isLast) return "COLA";
    } else {
        if (position.isFirst) return "COLA";
        if (position.isLast) return "CABEZA";
    }

    return "CABINA"; // fallback (no debería usarse)
}

// Función para obtener el símbolo de flecha del pasillo
function getAisleArrow(coachId) {
    const direction = state.trainDirection[coachId] || "up";
    const isRotated = state.rotateSeats;

    // Si está rotado, invertimos la flecha visualmente
    if (isRotated) {
        return direction === "up" ? "↓" : "↑";
    }

    return direction === "up" ? "↑" : "↓";
}
// Variables para doble tap en botones de coche (series con variantes)
let coachTapTimer = null;
let coachLastTapTime = 0;
let coachLastTappedId = null;
let coachTapSessionToken = 0; // Invalida setTimeouts huérfanos al cerrar el selector

function toggleDirection(coachId) {
    // Obtener dirección actual del coche seleccionado
    const current = state.trainDirection[coachId] || "up";
    const newDirection = current === "up" ? "down" : "up";

    pushUndo('Dirección del tren');

    // Aplicar la misma dirección a TODOS los coches del tren actual
    const currentTrain = trainModels[state.selectedTrain];
    currentTrain.coaches.forEach(coach => {
        state.trainDirection[coach.id] = newDirection;
    });

    saveTrainDirection();
    render();
}

// Obtener texto del lado de la puerta según rotación
function getDoorSideText(side) {
    // side puede ser "L" (Left) o "R" (Right)
    // Si los asientos están rotados, invertimos los nombres
    if (state.rotateSeats) {
        return side === 'L' ? 'Derecha' : 'Izquierda';
    } else {
        return side === 'L' ? 'Izquierda' : 'Derecha';
    }
}

function scrollCoachToBottom() {
    const layout = document.querySelector('.seats-layout');
    if (!layout) return;

    // Fondo del bloque de asientos
    const bottom = layout.offsetTop + layout.offsetHeight;
    const target = Math.max(0, bottom - window.innerHeight);

    window.scrollTo({
        top: target,
        behavior: 'smooth'
    });
}

// Funciones globales para eventos
function selectCoach(coachId) {
    const previousCoach = state.selectedCoach;
    state.selectedCoach = coachId;

    render();

    // Solo hacer scroll al fondo SI hemos cambiado realmente de coche
    if (previousCoach !== coachId) {
        requestAnimationFrame(() => {
            scrollCoachToBottom();
        });
    }
    // Si es el mismo coche → no tocamos el scroll (conserva la posición actual)
}

// --- Swipe lateral en la plantilla + cambio de coche con fade --- //
let __touchStartX = 0, __touchStartY = 0, __touchStartTime = 0;

function __getAdjacentCoachId(direction) {
    // Nos basamos en el orden visual de los botones .coach-btn
    const btns = Array.from(document.querySelectorAll('.coach-btn'));
    const i = btns.findIndex(b => b.classList.contains('active'));
    if (i === -1) return null;
    const nextIndex = direction === 'next' ? i + 1 : i - 1;
    const targetBtn = btns[nextIndex];
    return targetBtn ? targetBtn.textContent.trim() : null;
}

function __changeCoachWithFade(direction) {
    const targetId = __getAdjacentCoachId(direction);
    if (!targetId) return;

    const seatMap = document.querySelector('.seats-layout');
    if (seatMap) {
        // Fade out actual
        seatMap.classList.add('fade-out');

        setTimeout(() => {
            // Cambiar de coche (tu función pública ya expuesta)
            selectCoach(targetId);

            // Tras render, quitar fade en el nuevo contenedor
            requestAnimationFrame(() => {
                const newSeatMap = document.querySelector('.seats-layout');
                if (newSeatMap) {
                    // forzamos reflow para asegurar transición
                    void newSeatMap.offsetWidth;
                    newSeatMap.classList.remove('fade-out');
                }
            });
        }, 150); // Igual a .15s del CSS
    } else {
        // Fallback si no se encontró el contenedor
        selectCoach(targetId);
    }
}

function enableSeatmapSwipe() {
    const seatMap = document.querySelector('.seats-layout');
    if (!seatMap || seatMap.dataset.swipeBound === '1') return; // evitas duplicados
    seatMap.dataset.swipeBound = '1';

    seatMap.addEventListener('touchstart', (e) => {
        const t = e.changedTouches[0];
        __touchStartX = t.clientX;
        __touchStartY = t.clientY;
        __touchStartTime = Date.now();
    }, { passive: true });

    seatMap.addEventListener('touchend', (e) => {
        const t = e.changedTouches[0];
        const dx = t.clientX - __touchStartX;
        const dy = t.clientY - __touchStartY;
        const dt = Date.now() - __touchStartTime;

        const isHorizontal = Math.abs(dx) >= __SWIPE_X_THRESHOLD && Math.abs(dy) <= __SWIPE_Y_MAX;
        const isFastEnough = dt <= __SWIPE_TIME_MAX;

        if (isHorizontal && isFastEnough) {
            if (dx < 0) __changeCoachWithFade('next'); // swipe izquierda -> siguiente coche
            else __changeCoachWithFade('prev');        // swipe derecha -> coche anterior
        }
    });
}
// --- fin swipe + fade --- //

// --- PRESIONADO LARGO EN BOTONES DE COCHE (versión corregida) ---
let coachHoldTimer = null;
let coachHoldTriggered = false;

function enableCoachLongPress() {
    const buttons = document.querySelectorAll(".coach-btn");

    buttons.forEach(btn => {
        // Se llama con cada cambio del DOM: enganchar cada botón una sola vez
        if (btn.dataset.longpressBound === '1') return;
        btn.dataset.longpressBound = '1';

        const coachId = btn.dataset.coachId || btn.textContent.trim().replace(/[ABC]$/, ''); // Extraer ID sin variante

        // LONG PRESS (estadísticas) - funciona en todos los trenes
        // El manejo de click/doble-tap se gestiona en la delegación global de document
        btn.addEventListener("mousedown", startPress);
        btn.addEventListener("touchstart", startPress, { passive: true });
        btn.addEventListener("mouseup", endPress);
        btn.addEventListener("touchend", endPress);
        btn.addEventListener("touchcancel", endPress);

        function startPress(e) {
            coachHoldTriggered = false;
            btn.dataset.longpressLock = "0";

            clearTimeout(coachHoldTimer);
            coachHoldTimer = setTimeout(() => {
                coachHoldTriggered = true;
                btn.dataset.longpressLock = "1";

                // Cerrar selector de variantes si está abierto
                const existingSelector = document.querySelector('.variant-selector-popup');
                if (existingSelector) {
                    existingSelector.remove();
                }

                showCoachStats(coachId);
            }, 600);
        }

        function endPress(e) {
            clearTimeout(coachHoldTimer);
            coachHoldTriggered = false;
        }
    });
}

// Muestra la ventanita con número de asientos ocupados/libres (versión corregida)
function showCoachStats(coachId) {
    // 1) Intentar obtener la definición del coche desde trainModels
    const train = trainModels[state.selectedTrain];
    let coachDef = null;
    if (train && Array.isArray(train.coaches)) {
        coachDef = train.coaches.find(c => String(c.id) === String(coachId));
    }

    // 2) Obtén lista de IDs de asiento del layout
    let seatIds = [];

    if (coachDef) {
        // 🔴 NUEVO: Usar getCurrentCoachLayout para obtener el layout correcto
        const layout = getCurrentCoachLayout(coachDef);

        if (Array.isArray(layout)) {
            layout.forEach(block => {
                if (block.type === 'seats' && Array.isArray(block.positions)) {
                    block.positions.forEach(row => {
                        row.forEach(cell => {
                            if (cell === null) return;
                            // Normalizamos a string
                            const sid = String(cell);
                            // Excluir marcadores no-asiento
                            const nonSeatMarkers = ['WC', 'EQ', 'MESA', 'PMR', 'ESPACIO', 'BANO', 'BAÑO', 'MIN', 'S1', 'S2', 'S3', 'S4'];
                            // Verificar si el asiento contiene algún marcador (case insensitive)
                            const isNonSeat = nonSeatMarkers.some(marker =>
                                sid.toUpperCase().includes(marker)
                            );
                            if (isNonSeat) return;
                            seatIds.push(sid);
                        });
                    });
                }
            });
        }
    }

    // Fallback: si no hemos obtenido asientos desde layout, construir lista desde state.seatData keys
    if (seatIds.length === 0) {
        const keys = Object.keys(state.seatData || {});
        const prefix = `${coachId}-`;
        keys.forEach(k => {
            if (k.startsWith(prefix)) {
                // extraer parte posterior (por ejemplo C1-12 -> 12)
                const idPart = k.slice(prefix.length);
                seatIds.push(String(idPart));
            }
        });
    }

    // Evitar duplicados
    seatIds = Array.from(new Set(seatIds));

    const total = seatIds.length;

    // 3) Contar ocupados: existe state.seatData[getSeatKey(coachId, seatId)] con .stop
    let occupied = 0;
    seatIds.forEach(id => {
        try {
            const key = getSeatKey(coachId, id);
            if (state.seatData && state.seatData[key] && state.seatData[key].stop) {
                occupied += 1;
            }
        } catch (e) {
            console.warn('showCoachStats: error comprobando asiento', e);
        }
    });

    const free = Math.max(0, total - occupied);

    // 4) Mostrar popup
    const popup = document.createElement("div");
    popup.className = "coach-popup";
    popup.innerHTML = `
        <div class="coach-popup-content">
            <strong>${escapeHtml(coachId)}</strong><br>
            Ocupados: ${occupied}<br>
            Libres: ${free}<br>
            Porcentaje: ${total > 0 ? Math.round((occupied / total) * 100) : 0}%
        </div>
    `;

    document.body.appendChild(popup);

    popup.style.position = "fixed";
    popup.style.top = "50%";
    popup.style.left = "50%";
    popup.style.transform = "translate(-50%, -50%)";
    popup.style.zIndex = "9999";

    setTimeout(() => popup.remove(), 2500);
}

// Resetear estado de doble tap
function resetCoachDoubleTap() {
    coachLastTapTime = 0;
    coachLastTappedId = null;
    coachTapSessionToken++; // Invalida cualquier setTimeout pendiente
}

// Calcular ocupación total del tren
function getTotalTrainOccupancy() {
    const train = trainModels[state.selectedTrain];
    if (!train || !train.coaches) return { occupied: 0, total: 0, percentage: 0 };

    let totalSeats = 0;
    let occupiedSeats = 0;

    train.coaches.forEach(coach => {
        const coachLayout = getCurrentCoachLayout(coach);

        // Contar asientos totales del coche
        const coachSeats = coachLayout
            .flatMap(block => block.type === "seats" ? block.positions : [])
            .flat()
            .filter(n => {
                if (n === null) return false;
                const str = String(n);
                // Excluir asientos especiales
                const nonSeatMarkers = ['WC', 'EQ', 'MESA', 'MIN', 'S1', 'S2', 'S3', 'S4'];
                return !nonSeatMarkers.some(marker => str.toUpperCase().includes(marker));
            }).length;

        totalSeats += coachSeats;

        // Contar ocupados en este coche
        const prefix = `${coach.id}-`;
        Object.keys(state.seatData || {}).forEach(key => {
            if (key.startsWith(prefix) && state.seatData[key]?.stop) {
                occupiedSeats++;
            }
        });
    });

    const percentage = totalSeats > 0 ? Math.round((occupiedSeats / totalSeats) * 100) : 0;

    return { occupied: occupiedSeats, total: totalSeats, percentage };
}

// Delegación de eventos para botones de coche (evita problemas con re-renders)
document.addEventListener('click', function(e) {
    const coachBtn = e.target.closest('.coach-btn');
    if (coachBtn && coachBtn.dataset.longpressLock !== "1") {
        const coachId = coachBtn.dataset.coachId || coachBtn.textContent.trim();

        // Series con variantes: doble tap abre el selector de variante
        if (trainHasVariants()) {
            const now = Date.now();
            if (coachLastTappedId === coachId && (now - coachLastTapTime) < COACH_DOUBLE_TAP_DELAY) {
                e.stopPropagation();
                e.preventDefault();
                coachLastTapTime = 0;
                coachLastTappedId = null;
                // Solo abrir selector si es el coche actualmente seleccionado
                if (coachId === state.selectedCoach) {
                    showVariantSelector(coachId, coachBtn);
                }
                return;
            }
            coachLastTapTime = now;
            coachLastTappedId = coachId;
            const tapToken = ++coachTapSessionToken;
            setTimeout(() => {
                if (coachLastTappedId === coachId && tapToken === coachTapSessionToken) {
                    selectCoach(coachId);
                    coachLastTapTime = 0;
                    coachLastTappedId = null;
                }
            }, COACH_DOUBLE_TAP_DELAY + 10);
        } else {
            selectCoach(coachId);
        }
    }
});

// Reaplicar después de render (los botones se regeneran)
document.addEventListener("DOMContentLoaded", enableCoachLongPress);
const domObserver = new MutationObserver(() => {
    enableCoachLongPress();
    enableSeatmapSwipe();
});
domObserver.observe(document.body, { childList: true, subtree: true });
