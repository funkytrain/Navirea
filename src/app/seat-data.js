// ============================================================================
// SEAT-DATA.JS - Datos de cada asiento: parada, marcas, comentario, enlace y copiado rápido
// ============================================================================

// ============================================

function toggleCopyMode() {
    state.copyMode = !state.copyMode;

    let bannerText = state.copyMode ? "Copiado activado" : "Copiado desactivado";

    // Si está activando y hay datos copiados, mostrar resumen
    if (state.copyMode && lastCopiedSeatData) {
        const flags = [];
        if (lastCopiedSeatData.enlace) flags.push("Enlace");
        if (lastCopiedSeatData.seguir) flags.push("Seguir");
        if (lastCopiedSeatData.comentarioFlag) flags.push("Comentario");
        if (lastCopiedSeatData.pmrFlag) flags.push(lastCopiedSeatData.pmrTipo ? `PMR ${lastCopiedSeatData.pmrTipo}` : "PMR");

        if (lastCopiedSeatData.stop) {
            const flagsText = flags.length > 0 ? ` (${flags.join(", ")})` : "";
            bannerText = `Copiado: ${lastCopiedSeatData.stop.abbr}${flagsText}`;
        } else {
            bannerText = `Copiado: ${flags.join(", ")} (sin parada)`;
        }
    }

    showCopyBanner(bannerText);
    render();
}

function showCopyBanner(text) {
    const banner = document.createElement("div");
    banner.className = "copy-banner";
    banner.textContent = text;
    document.body.appendChild(banner);

    setTimeout(() => banner.classList.add("show"), 10);
    setTimeout(() => banner.classList.remove("show"), 900);
    setTimeout(() => banner.remove(), 1200);
}
// Última información copiada (para el modo copiar) - ahora copia TODO
let lastCopiedSeatData = null;

// ---- Copiado rápido ----
// Lo que se copia es el último asiento editado, tenga o no parada: enlace,
// seguir, comentario o PMR sueltos también se pueden repartir.

function rememberSeatForCopy(key) {
    const seat = state.seatData[key] || {};
    const snapshot = {
        stop: seat.stop || null,
        enlace: seat.enlace || false,
        seguir: seat.seguir || false,
        comentarioFlag: seat.comentarioFlag || false,
        comentario: seat.comentario || "",
        pmrFlag: seat.pmrFlag || false,
        pmrTipo: seat.pmrTipo || "",
        enlaceData: seat.enlaceData ? { ...seat.enlaceData } : null
    };
    // Un asiento que se queda vacío no pisa lo que ya estaba copiado
    const hayAlgo = snapshot.stop || snapshot.enlace || snapshot.seguir ||
        snapshot.comentarioFlag || snapshot.comentario || snapshot.pmrFlag;
    if (!hayAlgo) return;

    lastCopiedSeatData = snapshot;
    state.lastCopiedSeatData = { ...snapshot };
}

function pasteCopiedSeat(key) {
    if (!state.seatData[key]) {
        state.seatData[key] = {};
    }
    const seat = state.seatData[key];
    if (lastCopiedSeatData.stop) seat.stop = lastCopiedSeatData.stop;
    seat.enlace = lastCopiedSeatData.enlace;
    seat.seguir = lastCopiedSeatData.seguir;
    seat.comentarioFlag = lastCopiedSeatData.comentarioFlag;
    seat.comentario = lastCopiedSeatData.comentario;
    seat.pmrFlag = lastCopiedSeatData.pmrFlag;
    seat.pmrTipo = lastCopiedSeatData.pmrTipo;
    if (lastCopiedSeatData.enlaceData) {
        seat.enlaceData = { ...lastCopiedSeatData.enlaceData };
    } else {
        delete seat.enlaceData;
    }
}

function updateSeat(coachId, seatNum, stop) {
    const key = getSeatKey(coachId, String(seatNum));
    pushUndo(`Asignar parada ${stop.abbr || stop.full} → ${key}`);

    if (!state.seatData[key]) {
        state.seatData[key] = {};
    }

    // Guardar la parada en el asiento
    state.seatData[key].stop = stop;

    // Guardar TODA la información del asiento (no solo la parada)
    rememberSeatForCopy(key);

    saveData();

    // Cerrar modal
    state.selectedSeat = null;
    state.searchQuery = "";

    // IMPORTANTE: Guardar scroll ANTES de unlock
    const scrollToRestore = savedScrollPosition;

    unlockBodyScroll();
    render();

    // Restaurar el scroll que teníamos guardado del modal
    requestAnimationFrame(() => {
        window.scrollTo(0, scrollToRestore);
    });
}

function updateSeatFromList(abbr) {
    // Buscar en las paradas filtradas (incluye tanto sistema como custom)
    const filteredStops = getFilteredStops();
    const stop = filteredStops.find((s) => s.abbr === abbr);

    console.log('[updateSeatFromList] abbr:', abbr);
    console.log('[updateSeatFromList] stop encontrada:', stop);

    if (stop && state.selectedSeat) {
        updateSeat(state.selectedSeat.coach, state.selectedSeat.num, stop);

        // ❌ NO usar closeModal() (provoca scroll)
        // ✅ Cerrar modal sin mover pantalla
        const modal = document.querySelector('.modal-overlay');
        if (modal) modal.remove();

        // Quitar estado del seat seleccionado
        state.selectedSeat = null;
    } else {
        console.log('[updateSeatFromList] ❌ No se encontró la parada o no hay asiento seleccionado');
    }
}

// Borra lo registrado en un asiento, salvo el historial de paradas
function clearSeatFields(seatInfo) {
    ['stop', 'enlace', 'enlaceData', 'seguir', 'comentarioFlag', 'comentario', 'pmrFlag', 'pmrTipo']
        .forEach(field => delete seatInfo[field]);
}

// Borrar asiento
function clearSeat(coachId, seatNum) {
    const key = getSeatKey(coachId, String(seatNum));
    pushUndo(`Limpiar asiento ${key}`);
    const seatInfo = state.seatData[key];

    if (seatInfo) {
        // 🔴 NUEVO: Añadir parada actual al historial antes de borrar
        if (seatInfo.stop && seatInfo.stop.full) {
            if (!seatInfo.historial) {
                seatInfo.historial = [];
            }
            // Evitar duplicados
            if (!seatInfo.historial.includes(seatInfo.stop.full)) {
                seatInfo.historial.push(seatInfo.stop.full);
            }
        }

        // Borrar parada, flags y comentarios
        clearSeatFields(seatInfo);

        // Si no queda historial, eliminar la key completamente
        if (!seatInfo.historial || seatInfo.historial.length === 0) {
            delete state.seatData[key];
        }
    }

// Capturar scroll antes de operaciones
    const scrollBeforeClear = window.scrollY || document.documentElement.scrollTop;

    saveData();
    state.selectedSeat = null;
    unlockBodyScroll();
    render();

// Restaurar scroll después
    requestAnimationFrame(() => {
        window.scrollTo(0, scrollBeforeClear);
    });
}

function toggleFlag(coachId, seatNum, flagName) {
    const key = getSeatKey(coachId, seatNum);
    const flagLabels = { enlace: 'Enlace', seguir: 'Seguir', comentarioFlag: 'Comentario', pmrFlag: 'PMR' };
    pushUndo(`Toggle ${flagLabels[flagName] || flagName} en ${key}`);
    if (!state.seatData[key]) {
        state.seatData[key] = {};
    }
    state.seatData[key][flagName] = !state.seatData[key][flagName];

// Si desmarca comentarioFlag, borrar el comentario
    if (flagName === "comentarioFlag" && !state.seatData[key][flagName]) {
        delete state.seatData[key].comentario;
    }

// Si desmarca enlace, borrar los datos extra del enlace
    if (flagName === "enlace" && !state.seatData[key][flagName]) {
        delete state.seatData[key].enlaceData;
    }

// Si desmarca PMR, borrar el tipo de viajero
    if (flagName === "pmrFlag" && !state.seatData[key][flagName]) {
        delete state.seatData[key].pmrTipo;
    }

    // El asiento editado pasa a ser lo que copia el copiado rápido
    // (antes del return: seatHoldTimer nunca vuelve a null tras la primera pulsación)
    rememberSeatForCopy(key);

    saveData();

// NO renderizar si estamos en medio de un long press
    if (seatHoldTimer) {
        return;
    }

// Si hay modal abierto, guardar su scroll
    if (state.selectedSeat) {
        saveModalScrollPosition();
    } else {
        // Si no hay modal, guardar scroll de página
        const pageScroll = window.scrollY || document.documentElement.scrollTop;
        window._pageScrollBeforeRender = pageScroll;
    }

    render();

// Restaurar scroll apropiado
    if (state.selectedSeat) {
        restoreModalScrollPosition();
    } else if (window._pageScrollBeforeRender !== undefined) {
        requestAnimationFrame(() => {
            window.scrollTo(0, window._pageScrollBeforeRender);
        });
    }
}

function updateComment(coachId, seatNum, comment) {
    const key = getSeatKey(coachId, seatNum);
    // Agrupado: escribir un comentario es un solo paso, no uno por letra
    pushUndo(`Comentario en ${key}`, `comentario:${key}`);
    if (!state.seatData[key]) {
        state.seatData[key] = {};
    }
    state.seatData[key].comentario = comment;

    // El asiento editado pasa a ser lo que copia el copiado rápido
    rememberSeatForCopy(key);

    saveData();
}

function updatePMRType(coachId, seatNum, tipo) {
    const key = getSeatKey(coachId, seatNum);
    pushUndo(`Tipo PMR en ${key}`);
    if (!state.seatData[key]) {
        state.seatData[key] = {};
    }
    if (tipo) {
        state.seatData[key].pmrTipo = tipo;
    } else {
        delete state.seatData[key].pmrTipo;
    }

    // El asiento editado pasa a ser lo que copia el copiado rápido
    rememberSeatForCopy(key);

    saveData();
}

function deleteComment(coachId, seatNum) {
    const key = getSeatKey(coachId, seatNum);
    pushUndo(`Borrar comentario en ${key}`);
    if (state.seatData[key]) {
        delete state.seatData[key].comentario;
        state.seatData[key].comentarioFlag = false;
    }
    saveData();

    // Guardar posición del scroll antes de renderizar
    saveModalScrollPosition();
    render();
    // Restaurar posición del scroll después de renderizar
    restoreModalScrollPosition();
}

function updateEnlaceData(coachId, seatNum, field, value) {
    const key = getSeatKey(coachId, seatNum);
    pushUndo(`Datos enlace en ${key}`, `enlace:${key}`);
    if (!state.seatData[key]) state.seatData[key] = {};
    if (!state.seatData[key].enlaceData) state.seatData[key].enlaceData = {};
    if (value.trim() === '') {
        delete state.seatData[key].enlaceData[field];
    } else {
        state.seatData[key].enlaceData[field] = value.trim();
    }
    rememberSeatForCopy(key);
    saveData();
}

function clearEnlaceData(coachId, seatNum) {
    const key = getSeatKey(coachId, seatNum);
    pushUndo(`Borrar datos enlace en ${key}`);
    if (state.seatData[key]) {
        delete state.seatData[key].enlaceData;
    }
    saveData();
    saveModalScrollPosition();
    render();
    restoreModalScrollPosition();
}

/**
 * "Deshacer" del aviso que sale al liberar un asiento con pulsación larga.
 * Si desde entonces se ha hecho otra cosa, repone solo ese asiento.
 */
function restoreReleasedSeat(key, previousSeat, undoStep) {
    const scrollPosition = window.scrollY || document.documentElement.scrollTop;
    if (!undoIfLast(undoStep)) {
        pushUndo(`Recuperar asiento ${key}`);
        state.seatData[key] = previousSeat;
        saveData();
        render();
    }
    requestAnimationFrame(() => {
        window.scrollTo(0, scrollPosition);
    });
}
