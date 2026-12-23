// Arranque de la app. El resto del código está en src/app/, que index.html carga
// antes: son scripts clásicos y comparten el mismo ámbito global.

// Renderizar asientos
// Ahora usa el módulo src/renderers/seats-renderer.js
function renderSeats() {
    return renderSeatsLayout();
}

// Renderizar todo
function render() {
    // Registrar como renderer en AppState la primera vez que se ejecuta
    if (window.AppState && window.AppState._renderer !== render) {
        window.AppState.setRenderer(render);
    }

    // El coche seleccionado debe existir en el modelo: los importados no siempre
    // empiezan en "C1" y sin esto la app se quedaba en blanco
    const coaches = trainModels[state.selectedTrain]?.coaches;
    if (coaches?.length && !coaches.some(c => c.id === state.selectedCoach)) {
        state.selectedCoach = coaches[0].id;
    }

    // --- evitar flash en modo oscuro durante el render inicial ---
    const body = document.body;
    body.style.transition = "none";

    // reactivar transición tras el primer frame (una vez pintado)
    requestAnimationFrame(() => {
        body.style.transition = "";
    });
    // Aplicar modo oscuro al body
    document.body.classList.toggle("dark-mode", state.darkMode);
    const app = document.getElementById("app");
    app.innerHTML = `
    ${renderHeader()}
    <div class="seats-container ${state.rotateSeats ? 'rotated' : ''}">
            ${renderSeats()}
            <div class="legend">
    <div class="legend-content">
        <div class="legend-item">
            <div class="legend-box free"></div>
            <span>Libre</span>
        </div>
        <div class="legend-item">
            <div class="legend-box checked"></div>
            <span>Revisado</span>
        </div>
        <div class="legend-item">
            <div class="legend-box blue"></div>
            <span>Enlace</span>
        </div>
        <div class="legend-item">
            <div class="legend-box orange"></div>
            <span>Comentario</span>
        </div>
        <div class="legend-item">
            <div class="legend-box yellow"></div>
            <span>Continuar</span>
        </div>
        <div class="legend-item">
            <div class="legend-box pmr-traveler"></div>
            <span>PMR</span>
        </div>
<div class="legend-item">
            <div class="legend-box checked final-stop-legend"></div>
            <span>Fin trayecto</span>
        </div>
<div class="direction-control">
    <button class="direction-btn-bottom" onclick="toggleDirection(state.selectedCoach)" title="Cambiar dirección del tren">
        <div class="direction-icon">${state.trainDirection[state.selectedCoach] === 'down' ? '↓' : '↑'}</div>
        <div class="direction-label">Dirección del tren</div>
    </button>
</div>
    </div>
</div>
        </div>
        ${renderModal()}
    `;
    // Restaurar scroll del modal si existe
    if (state.selectedSeat) {
        restoreModalScrollPosition();
    } else {
        // Si cerramos el modal, resetear la posición guardada
        modalScrollPosition = 0;
    }

    // Aplicar estado de colapso sin animación tras cada render
    if (state.headerCollapsed) {
        const headerMain = document.querySelector('.header-main');
        if (headerMain) {
            headerMain.style.transition = 'none';
            headerMain.style.height = '0px';
            headerMain.style.opacity = '0';
            headerMain.style.paddingTop = '0';
            headerMain.style.paddingBottom = '0';
            headerMain.style.overflow = 'hidden';
        }
    }
}

// ============================================
// EXPORTACIÓN DE FUNCIONES GLOBALES
// ============================================
// Sistema centralizado de exports para event handlers en HTML
Object.assign(window, {
    // Navegación y selección
    selectCoach, selectSeat, selectTrain,

    // Gestión de asientos
    clearSeat, clearAllData, updateSeat, updateSeatFromList,
    toggleFlag, updateComment, deleteComment,
    handleSeatPress, handleSeatRelease, handleSeatCancel, handleSeatMove,

    // Modales principales
    closeModal, updateSearch, openAbout, closeAbout,
    openReadmeModal, closeReadmeModal,
    openManualTecnico, closeManualTecnico,

    // Filtros (definidos en src/features/filters.js)
    // toggleFiltersMenu, openStopFilter, openRouteFilter, openSeatFilter, etc.

    // Modales genéricos
    showConfirmModal, closeConfirmModal,

    // Scroll y modal helpers
    saveModalScrollPosition, restoreModalScrollPosition,
    handleModalOverlayInteraction, lockBodyScroll, unlockBodyScroll,
    modalSwipeStart, modalSwipeMove, modalSwipeEnd,

    // Tren y configuración
    toggleDirection, toggleTrainSelector, showTrainNumberPrompt,
    setCurrentStop, updateCurrentStopSearch,
    toggleDarkMode, toggleSeatRotation, toggleHeaderCollapse,

    // Variantes de coche (470, 464…)
    showVariantSelector, selectCoachVariant, closeVariantSelector, resetCoachDoubleTap,
    trainHasVariants, getCoachVariants, setCoachVariants, migrateSeatKeysToVariants,

    // Unidades 470
    open470UnitsModal, close470UnitsModal, apply470Unit, delete470Unit, confirm470UnitDelete,
    save470CurrentUnit, export470Units, import470Units, render470UnitsList, train470LongPressStart, train470LongPressEnd,

    // Notas e incidencias
    openServiceNotes, updateServiceNotes, clearServiceNotes, closeServiceNotes,
    updateCoachNote, switchNotesTab, clearActiveNote,
    // Las funciones de incidencias están en src/features/incidents.js
    getDoorSideText,

    // Backups
    openBackupsPanel, closeBackupsPanel, restoreBackup, clearAllBackups,

    // Compartir/Importar
    exportTurn, importTurn, toggleMoreOptions,
    toggleShareSubmenu, toggleImportSubmenu,
    // generateQRCode, closeQRModal, scanQRCode, closeScanModal exportadas desde qr-sharing.js
    // uploadTurnToServer, downloadTurnFromServer, removeModalAndUnlock exportadas desde qr-sharing.js

    // Utilidades
    getTotalTrainOccupancy,

    // Undo (definidas en src/features/undo.js, cargado antes)
    ...(typeof undo !== 'undefined' ? { undo, pushUndo, clearUndoStack } : {}),

    // Funciones auxiliares (necesarias para módulos externos)
    getAllTrains, saveData, render
});

// Exportar variables de estado y datos (necesarias para módulos externos)
// IMPORTANTE: Exportar como getters para asegurar que siempre obtienen el valor actualizado
Object.defineProperty(window, 'state', { get: () => state });
Object.defineProperty(window, 'stops', { get: () => stops });
Object.defineProperty(window, 'stationScreens', { get: () => stationScreens });
Object.defineProperty(window, 'adifStations', { get: () => adifStations });
Object.defineProperty(window, 'filterState', { get: () => filterState });
Object.defineProperty(window, 'trainRoutes', { get: () => trainRoutes });
Object.defineProperty(window, 'trainModels', { get: () => trainModels });

// Exportar funciones auxiliares necesarias para módulos externos
window.getSeatKey = getSeatKey;
window.getCabinaLabel = getCabinaLabel;
window.getAisleArrow = getAisleArrow;
window.getCurrentCoachLayout = getCurrentCoachLayout;
window.getTrainFinalStops = getTrainFinalStops;
window.isDataLoaded = isDataLoaded;

// ============================================
// INICIALIZACIÓN DE LA APLICACIÓN
// ============================================

// Función de inicialización principal
async function initializeApp() {
    try {
        // 1. Cargar datos desde JSON
        console.log('📦 Cargando datos desde archivos JSON...');
        const jsonLoaded = await loadJSONData();

        if (!jsonLoaded) {
            console.error('⚠️ Error cargando datos JSON, la aplicación podría no funcionar correctamente');
        }

        // 1.5. Verificar que el tren seleccionado existe, si no, seleccionar el primero disponible
        if (!trainModels[state.selectedTrain]) {
            const availableTrains = Object.keys(trainModels);
            if (availableTrains.length > 0) {
                state.selectedTrain = availableTrains[0];
                console.log(`⚠️ Tren por defecto no disponible, seleccionando: ${state.selectedTrain}`);
            } else {
                console.error('⚠️ No hay trenes disponibles');
            }
        }

        // 2. Cargar datos guardados en localStorage
        // (una sola vez y con los modelos ya cargados: antes se leían también los
        // datos del 463 por defecto y podían mezclarse con los del tren activo)
        loadData();

        // Asignar número de tren por defecto si no existe
        if (!state.trainNumber) {
            state.trainNumber = '0000';
        }

        // loadData() rellena state, pero el copiado rápido trabaja con la
        // variable de módulo: hay que sincronizarla o seguiría vacía tras
        // recargar y el pill no copiaría nada.
        if (state.lastCopiedSeatData) {
            lastCopiedSeatData = { ...state.lastCopiedSeatData };
        }

        // 3. Iniciar backup automático
        startAutoBackup();

        // 4. Renderizar interfaz
        render();

        // 5. Tras el primer render, engancha swipe
        enableSeatmapSwipe();

        // 6. Tiempo real (opcional): si no hay proxy configurado, no hace nada
        if (window.RealtimeService) {
            window.RealtimeService.start();
        }

        // 7. Avisos de Estado de la red de Adif (opcional, mismo proxy)
        window.NetworkAlerts?.start();

        // 8. Recorrido guiado: solo se ofrece a usuarios nuevos, tras el splash
        setTimeout(() => window.NavireaTour?.maybeAutoStart(), 600);

        console.log('✅ Aplicación inicializada correctamente');
    } catch (error) {
        console.error('❌ Error durante la inicialización:', error);
    } finally {
        // js/splash.js retira la pantalla de bienvenida
        document.dispatchEvent(new Event('navirea:ready'));
    }
}

// Iniciar aplicación cuando el DOM esté listo
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp);
} else {
    initializeApp();
}
