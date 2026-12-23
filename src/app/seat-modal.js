// ============================================================================
// SEAT-MODAL.JS - Ventana del asiento: contenido, scroll, búsqueda y cierre deslizando
// ============================================================================

// Variables para mantener scroll del modal
let modalScrollPosition = 0;

// Renderizar modal
function renderModal() {
    if (!state.selectedSeat) return "";

    const key = getSeatKey(state.selectedSeat.coach, state.selectedSeat.num);
    const currentStop = state.seatData[key]?.stop;
    const filteredStops = getFilteredStops();

    // Ruta completa y parada actual del tren (usar getCurrentRoute para manejar rutas custom)
    const route = getCurrentRoute();
    const currentRouteStop = state.currentStop || null;
    const currentRouteIndex = currentRouteStop ? route.indexOf(currentRouteStop) : -1;

    return `
        <div class="modal-overlay" 
             onclick="closeModal(event)"
             onmousedown="handleModalOverlayInteraction(event)"
             ontouchstart="handleModalOverlayInteraction(event)"
             ontouchend="closeModal(event)">
            <div class="modal"
                 onclick="event.stopPropagation()"
                 onmousedown="event.stopPropagation()">
                <div class="modal-header">
                    <div class="modal-header-top">
                        <h3 class="modal-title">Asiento ${
        escapeHtml(state.selectedSeat.num)
    } - ${escapeHtml(state.selectedSeat.coach)}</h3>
                    </div>
                    ${
        state.seatData[key]?.historial && state.seatData[key].historial.length > 0
            ? `
                        <div class="seat-history">
                            Asiento liberado en: ${state.seatData[key].historial.map(h => escapeHtml(h)).join(' → ')}
                        </div>`
            : ""
    }
                    <button class="close-btn" onclick="closeModal()">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <line x1="18" y1="6" x2="6" y2="18"/>
                            <line x1="6" y1="6" x2="18" y2="18"/>
                        </svg>
                    </button>
                </div>
                ${
        currentStop
            ? `<div class="current-stop">Se baja en: ${escapeHtml(currentStop.full)}</div>`
            : ""
    }
                ${(() => {
        const ed = state.seatData[key]?.enlaceData;
        if (!state.seatData[key]?.enlace || !ed) return "";
        const parts = [];
        if (ed.tren) parts.push(`<span>Tren ${escapeHtml(ed.tren)}</span>`);
        if (ed.destino) parts.push(`<span>${escapeHtml(ed.destino)}</span>`);
        if (ed.hora) parts.push(`<span>${escapeHtml(ed.hora)}</span>`);
        if (!parts.length) return "";
        return `<div class="enlace-info">Enlace: ${parts.join(' · ')}</div>`;
    })()}
                <div class="checkbox-group">
                    <div class="checkbox-item">
                        <input
                            type="checkbox"
                            id="enlace-check"
                            ${state.seatData[key]?.enlace ? "checked" : ""}
                            onchange="toggleFlag(state.selectedSeat.coach, state.selectedSeat.num, 'enlace'); render();"
                        />
                        <label for="enlace-check">Enlace</label>
                    </div>
                    ${
        state.seatData[key]?.enlace
            ? (() => {
                const ed = state.seatData[key]?.enlaceData || {};
                const hasData = ed.tren || ed.destino || ed.hora;
                return `
                        <div class="enlace-box">
                            <div class="enlace-fields">
                                <div class="enlace-field">
                                    <label>Nº tren enlace</label>
                                    <input type="text" inputmode="numeric" class="enlace-input" placeholder="Ej: 18021"
                                        value="${escapeHtml(ed.tren || '')}"
                                        oninput="updateEnlaceData(state.selectedSeat.coach, state.selectedSeat.num, 'tren', this.value)"
                                        readonly onfocus="this.removeAttribute('readonly'); saveModalScrollPosition();"
                                    />
                                </div>
                                <div class="enlace-field">
                                    <label>Destino</label>
                                    <input type="text" class="enlace-input" placeholder="Ej: Madrid Atocha"
                                        value="${escapeHtml(ed.destino || '')}"
                                        oninput="updateEnlaceData(state.selectedSeat.coach, state.selectedSeat.num, 'destino', this.value)"
                                        readonly onfocus="this.removeAttribute('readonly'); saveModalScrollPosition();"
                                    />
                                </div>
                                <div class="enlace-field">
                                    <label>Hora de salida</label>
                                    <input type="text" inputmode="numeric" class="enlace-input" placeholder="Ej: 14:35"
                                        value="${escapeHtml(ed.hora || '')}"
                                        oninput="updateEnlaceData(state.selectedSeat.coach, state.selectedSeat.num, 'hora', this.value)"
                                        readonly onfocus="this.removeAttribute('readonly'); saveModalScrollPosition();"
                                    />
                                </div>
                            </div>
                            ${hasData ? `<button class="delete-comment-btn" onclick="clearEnlaceData(state.selectedSeat.coach, state.selectedSeat.num)">Borrar datos enlace</button>` : ''}
                        </div>`;
              })()
            : ""
    }
                    <div class="checkbox-item">
                        <input
                            type="checkbox"
                            id="comentario-check"
                            ${state.seatData[key]?.comentarioFlag ? "checked" : ""}
                            onchange="toggleFlag(state.selectedSeat.coach, state.selectedSeat.num, 'comentarioFlag'); render();"
                        />
                        <label for="comentario-check">Comentario</label>
                    </div>
                    ${
        state.seatData[key]?.comentarioFlag
            ? `
                        <div class="comment-box">
                            <textarea
                                class="comment-input"
                                rows="3"
                                placeholder="Escribe un comentario."
                                oninput="saveModalScrollPosition(); updateComment(state.selectedSeat.coach, state.selectedSeat.num, this.value)"
                                onfocus="saveModalScrollPosition()"
                            >${escapeHtml(state.seatData[key]?.comentario)}</textarea>
                            <button class="delete-comment-btn" onclick="deleteComment(state.selectedSeat.coach, state.selectedSeat.num)">
                                Borrar comentario
                            </button>
                        </div>
                    `
            : ""
    }
                    <div class="checkbox-item">
                        <input
                            type="checkbox"
                            id="seguir-check"
                            ${state.seatData[key]?.seguir ? "checked" : ""}
                            onchange="toggleFlag(state.selectedSeat.coach, state.selectedSeat.num, 'seguir'); render();"
                        />
                        <label for="seguir-check">Seguir por aquí</label>
                    </div>
                    <div class="checkbox-item">
                        <input
                            type="checkbox"
                            id="pmr-check"
                            ${state.seatData[key]?.pmrFlag ? "checked" : ""}
                            onchange="toggleFlag(state.selectedSeat.coach, state.selectedSeat.num, 'pmrFlag'); render();"
                        />
                        <label for="pmr-check">PMR</label>
                        ${
        state.seatData[key]?.pmrFlag
            ? `
                        <select
                            class="pmr-select"
                            aria-label="Tipo de viajero PMR"
                            onchange="updatePMRType(state.selectedSeat.coach, state.selectedSeat.num, this.value); render();"
                        >
                            <option value="" ${!state.seatData[key]?.pmrTipo ? "selected" : ""}>Selecciona tipo.</option>
                            ${(window.PMR_TYPES || [])
                    .map((t) => `<option value="${escapeHtml(t.code)}" ${state.seatData[key]?.pmrTipo === t.code ? "selected" : ""}>${escapeHtml(t.code)}. ${escapeHtml(t.label)}</option>`)
                    .join("")}
                        </select>
                        `
            : ""
    }
                    </div>
                </div>
                <div class="modal-search">
                    <input
                        type="text"
                        class="search-input"
                        placeholder="Buscar parada."
                        value="${escapeHtml(state.searchQuery)}"
                        oninput="updateSearch(this.value)"
                        readonly onfocus="this.removeAttribute('readonly')"
                    />
                </div>
<div class="modal-list">
    ${filteredStops
        .map((stop) => {
            const stopIndex = route.indexOf(stop.full);
            const isPassed =
                currentRouteIndex !== -1 &&
                stopIndex !== -1 &&
                stopIndex < currentRouteIndex;
            const isCurrent =
                currentRouteIndex !== -1 &&
                stopIndex === currentRouteIndex;

            return `
                <button
                    class="stop-item ${isPassed ? 'passed' : ''} ${isCurrent ? 'current' : ''}"
                    ${isCurrent ? 'id="current-stop-item"' : ''}
                    ${isPassed ? 'disabled' : ''}
                    data-abbr="${escapeHtml(stop.abbr)}"
                    onclick="updateSeatFromList(this.dataset.abbr)"
                >
                    <span class="stop-name">${escapeHtml(stop.full)}</span>
                    <span class="stop-abbr">${escapeHtml(stop.abbr)}</span>
                </button>
            `;
        })
        .join("")}
</div>

                ${
        currentStop
            ? `
                <div class="modal-footer">
                    <button class="clear-btn" data-coach="${escapeHtml(state.selectedSeat.coach)}" data-num="${escapeHtml(String(state.selectedSeat.num))}" onclick="clearSeat(this.dataset.coach, this.dataset.num)">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <line x1="3" y1="6" x2="21" y2="6"/>
                            <line x1="10" y1="11" x2="10" y2="17"/>
                            <line x1="14" y1="11" x2="14" y2="17"/>
                        </svg>
                        Liberar asiento
                    </button>
                </div>
                `
            : ""
    }
            </div>
        </div>
    `;
}
function saveModalScrollPosition() {
    const modalList = document.querySelector('.modal-list');
    if (modalList) {
        modalScrollPosition = modalList.scrollTop;
    }
}

function restoreModalScrollPosition() {
    // Usar requestAnimationFrame para asegurar que el DOM está actualizado
    requestAnimationFrame(() => {
        const modalList = document.querySelector('.modal-list');
        if (modalList && modalScrollPosition > 0) {
            modalList.scrollTop = modalScrollPosition;
        }
    });
}

// Función helper para prevenir interacciones en overlay
function handleModalOverlayInteraction(e) {
    // Solo actuar si el click/touch es directamente en el overlay
    if (e.target.classList.contains('modal-overlay')) {
        e.preventDefault();
    }
}

function selectSeat(coach, num) {
    // Guardar scroll actual antes de abrir modal
    savedScrollPosition = window.scrollY || document.documentElement.scrollTop;
    endUndoGroup();

    // 🔴 NUEVO: Copiar TODA la información del asiento
    if (state.copyMode && lastCopiedSeatData) {
        const key = getSeatKey(coach, num);
        const seatInfo = state.seatData[key];

        // Solo aplicar si el asiento está vacío (sin parada activa)
        if (!seatInfo || !seatInfo.stop) {
            pushUndo(`Pegar en ${key}`);
            // Copiar toda la información
            pasteCopiedSeat(key);

            saveData();
            render();
            return;
        }
    }

    state.selectedSeat = { coach, num };
    state.searchQuery = "";
    isModalOpen = true;
    lockBodyScroll();
    render();

    // Hacer scroll a la parada actual
    scrollToCurrentStop();
}

function closeModal(event) {
    if (!event || event.target === event.currentTarget) {
        endUndoGroup();
        unlockBodyScroll();

        state.selectedSeat = null;
        state.searchQuery = "";
        modalScrollPosition = 0;
        isModalOpen = false;

        render();

        // ←←← RESTAURAR SCROLL DESPUÉS DE CERRAR
        requestAnimationFrame(() => {
            window.scrollTo(0, savedScrollPosition);
        });
    }
}

// --- Swipe down para cerrar modal con rebote ---
let modalSwipeStartY = 0;
let modalSwipeDeltaY = 0;
let modalSwipeActive = false;

function modalSwipeStart(event) {
    if (!event.touches || event.touches.length === 0) return;

    // Solo activamos el swipe si el gesto empieza en el header del modal
    const header = event.target.closest('.modal-header, .units470-header');
    if (!header) {
        modalSwipeActive = false;
        return;
    }

    modalSwipeActive = true;
    const touch = event.touches[0];
    modalSwipeStartY = touch.clientY;
    modalSwipeDeltaY = 0;

    const modal = document.querySelector('.modal');
    if (modal) {
        modal.style.transition = 'none';
        modal.style.animation = '';
    }
}

function modalSwipeMove(event) {
    if (!modalSwipeActive || !event.touches || event.touches.length === 0) return;

    const touch = event.touches[0];
    const deltaY = touch.clientY - modalSwipeStartY;

    // Solo nos interesa si se mueve hacia abajo
    if (deltaY <= 0) {
        modalSwipeDeltaY = 0;
        return;
    }

    modalSwipeDeltaY = deltaY;

    const modal = document.querySelector('.modal');
    if (modal) {
        const limited = Math.min(deltaY, 200); // límite para que no se vaya a Cuenca
        modal.style.transform = `translateY(${limited}px)`;
    }
}

function modalSwipeEnd(event) {
    if (!modalSwipeActive) return;
    modalSwipeActive = false;

    const modal = document.querySelector('.modal');
    if (!modal) {
        modalSwipeDeltaY = 0;
        return;
    }

    // Si hemos arrastrado suficiente, cerramos el modal deslizando hacia abajo
    if (modalSwipeDeltaY > MODAL_SWIPE_CLOSE_THRESHOLD) {
        // Guardar posición de scroll ANTES de la animación
        const scrollToRestore = savedScrollPosition;

        modal.style.transition = 'transform 0.2s ease-out';
        modal.style.transform = 'translateY(100%)';

        // Una vez termina la animación, cerramos de verdad
        setTimeout(() => {
            modal.style.transition = '';
            modal.style.transform = '';
            // Cerrar el overlay padre (soporta todos los tipos de overlay)
            const overlay = modal.closest('.modal-overlay, .crew-modal-overlay, .units470-overlay');
            if (overlay) overlay.remove();

            // Desbloquear scroll si ya no queda ningún modal abierto
            if (!document.querySelector('.modal-overlay') &&
                !document.querySelector('.crew-modal-overlay') &&
                !document.querySelector('.units470-overlay')) {
                unlockBodyScroll();
                // Restaurar scroll a la posición guardada
                requestAnimationFrame(() => {
                    window.scrollTo(0, scrollToRestore);
                });
            }
        }, 200);
    } else {
        // No llega al umbral → animación de rebote
        modal.style.transition = '';
        modal.style.setProperty('--modal-swipe-distance', `${modalSwipeDeltaY}px`);
        modal.style.animation = 'modalReturnBounce 0.25s ease-out';

        modal.addEventListener(
            'animationend',
            () => {
                modal.style.animation = '';
                modal.style.transform = '';
                modal.style.removeProperty('--modal-swipe-distance');
            },
            { once: true }
        );
    }

    modalSwipeDeltaY = 0;
}

// ===== DELEGACIÓN GLOBAL PARA MODAL SWIPE =====
// Detectar si el touch empieza en un modal (.modal, .crew-modal, .units470-modal)
document.addEventListener('touchstart', function(e) {
    const modal = e.target.closest('.modal, .crew-modal, .units470-modal');
    if (modal) {
        modalSwipeStart(e);
        e.stopPropagation();
    }
}, { passive: true });

document.addEventListener('touchmove', function(e) {
    if (modalSwipeActive) {
        modalSwipeMove(e);
    }
}, { passive: true });

document.addEventListener('touchend', function(e) {
    if (modalSwipeActive) {
        modalSwipeEnd(e);
    }
}, { passive: true });

document.addEventListener('touchcancel', function(e) {
    if (modalSwipeActive) {
        modalSwipeEnd(e);
    }
}, { passive: true });

function updateSearch(value) {
    state.searchQuery = value;
    // Solo actualizar la lista de paradas, no todo
    const modalList = document.querySelector(".modal-list");
    if (modalList) {
        const filteredStops = getFilteredStops();
        modalList.innerHTML = filteredStops
            .map(
                (stop) => `
            <button
                class="stop-item"
                data-abbr="${escapeHtml(stop.abbr)}"
                onclick="updateSeatFromList(this.dataset.abbr)"
            >
                <span class="stop-name">${escapeHtml(stop.full)}</span>
                <span class="stop-abbr">${escapeHtml(stop.abbr)}</span>
            </button>
        `
            )
            .join("");
    }
}
