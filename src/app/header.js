// ============================================================================
// HEADER.JS - Cabecera, menús y ventanas informativas
// ============================================================================

function toggleDarkMode() {
    state.darkMode = !state.darkMode;
    saveDarkMode();
    document.body.classList.toggle("dark-mode", state.darkMode);
    render(); // 🔥 Esto vuelve a pintar el header con el nuevo icono
}

function toggleSeatRotation() {
    // Cambiar el estado
    state.rotateSeats = !state.rotateSeats;
    saveSeatRotation();

    // Aplicar o quitar clase visual
    const container = document.querySelector('.seats-container');
    if (container) {
        container.classList.toggle('rotated', state.rotateSeats);
    }

    // Volver a renderizar (esto actualizará las flechas)
    render();
}

function toggleHeaderCollapse() {
    const header = document.querySelector('.header');
    const headerMain = header?.querySelector('.header-main');

    if (!header || !headerMain) {
        // Fallback: si no encuentra los elementos, hacer render completo
        state.headerCollapsed = !state.headerCollapsed;
        saveHeaderCollapsed();
        render();
        return;
    }

    // Si está expandido, colapsar con animación
    if (!state.headerCollapsed) {
        // Obtener altura actual antes de colapsar
        const currentHeight = headerMain.scrollHeight;
        headerMain.style.height = currentHeight + 'px';

        // Forzar reflow
        headerMain.offsetHeight;

        // Agregar clase de transición
        headerMain.style.transition = 'height 0.4s ease, opacity 0.3s ease, padding 0.3s ease';
        headerMain.style.height = '0px';
        headerMain.style.opacity = '0';
        headerMain.style.paddingTop = '0';
        headerMain.style.paddingBottom = '0';
        headerMain.style.overflow = 'hidden';

        state.headerCollapsed = true;
    } else {
        // Si está colapsado, expandir con animación
        // Limpiar transition:none del render para que el reflow siguiente lo registre
        headerMain.style.transition = 'none';
        headerMain.style.overflow = 'hidden';

        // Asegurar estado inicial 0 (por si el render ya lo dejó así)
        headerMain.style.height = '0px';
        headerMain.style.opacity = '0';
        headerMain.style.paddingTop = '0';
        headerMain.style.paddingBottom = '0';

        // Forzar reflow para que el navegador registre el estado inicial
        headerMain.offsetHeight;

        // Medir altura objetivo (sin restricciones)
        headerMain.style.height = 'auto';
        headerMain.style.paddingTop = '0.75rem';
        headerMain.style.paddingBottom = '0.75rem';
        const targetHeight = headerMain.scrollHeight;

        // Volver a 0 antes de arrancar la transición
        headerMain.style.height = '0px';
        headerMain.style.opacity = '0';
        headerMain.style.paddingTop = '0';
        headerMain.style.paddingBottom = '0';

        // Activar transición y forzar reflow para que el navegador la registre
        headerMain.style.transition = 'height 0.4s ease, opacity 0.3s ease, padding 0.3s ease';
        headerMain.offsetHeight;

        // Animar a altura completa
        headerMain.style.height = targetHeight + 'px';
        headerMain.style.opacity = '1';
        headerMain.style.paddingTop = '0.75rem';
        headerMain.style.paddingBottom = '0.75rem';

        state.headerCollapsed = false;

        // Limpiar estilos inline después de la animación
        setTimeout(() => {
            if (!state.headerCollapsed) {
                headerMain.style.height = '';
                headerMain.style.overflow = '';
            }
        }, 400);
    }

    saveHeaderCollapsed();

    // Actualizar el botón de colapsar
    const collapseBtn = header.querySelector('.header-collapse-btn');
    if (collapseBtn) {
        collapseBtn.title = state.headerCollapsed ? 'Expandir' : 'Colapsar';
        const svg = collapseBtn.querySelector('svg');
        if (svg) {
            svg.innerHTML = state.headerCollapsed ?
                '<polyline points="6 9 12 15 18 9"/>' :
                '<polyline points="18 15 12 9 6 15"/>';
        }
    }
}

function openAbout() {
    document.body.insertAdjacentHTML('beforeend', window.Templates.generateAboutModal());
    lockBodyScroll();
}

// Abrir modal de README / Guía de uso
async function openReadmeModal() {
    const modalHTML = await window.Templates.generateReadmeModal(parseMarkdown);
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    lockBodyScroll();
}

// Abrir Manual Técnico embebido
function openManualTecnico() {
    document.body.insertAdjacentHTML('beforeend', window.Templates.generateManualTecnicoModal());
    lockBodyScroll();
}

// Cerrar Manual Técnico
function closeManualTecnico(event) {
    if (!event || event.target === event.currentTarget) {
        const overlay = document.querySelector('.manual-overlay');
        if (overlay) overlay.remove();
    }

    if (!document.querySelector('.modal-overlay')) {
        unlockBodyScroll();
    }
}

// Cerrar modal de README
function closeReadmeModal(event) {
    closeGenericModal('.readme-overlay', event);
}


function closeAbout(event) {
    closeGenericModal('.about-modal', event);
}

// Renderizar header
function renderHeader() {
    // Verificar si los datos están cargados
    if (!isDataLoaded() || !trainModels[state.selectedTrain]) {
        return `<div class="header"><div class="header-main">Cargando datos...</div></div>`;
    }

    const currentTrain = trainModels[state.selectedTrain];

    // Calcular ocupación del tren
    const { percentage: occupancyPercentage } = getTotalTrainOccupancy();
    let occupancyClass = 'occ-low';
    if (occupancyPercentage > 80) occupancyClass = 'occ-high';
    else if (occupancyPercentage > 50) occupancyClass = 'occ-mid';

    // Generar opciones del selector de trenes (separar sistema y custom)
    const systemTrains = Object.entries(trainModels).filter(([id, train]) => !train.custom);
    const customTrains = Object.entries(trainModels).filter(([id, train]) => train.custom);

    let trainSelectorOptions = '';

    // Primero mostrar trenes del sistema
    if (systemTrains.length > 0) {
        trainSelectorOptions += systemTrains
            .map(([id, train]) => {
                if (id === '470') {
                    return `
                <button
                    class="train-option ${state.selectedTrain === id ? "active" : ""}"
                    onpointerdown="train470LongPressStart(event)"
                    onpointerup="train470LongPressEnd(event, true)"
                    onpointerleave="train470LongPressEnd(event, false)"
                    oncontextmenu="return false;"
                >
                    ${escapeHtml(train.name)}
                    <span class="train-470-units-hint">Mantén para unidades</span>
                </button>
            `;
                }
                return `
                <button
                    class="train-option ${state.selectedTrain === id ? "active" : ""}"
                    onclick="selectTrain(${jsArg(id)}); toggleTrainSelector();"
                >
                    ${escapeHtml(train.name)}
                </button>
            `;
            })
            .join("");
    }

    // Luego mostrar trenes personalizados con badge
    if (customTrains.length > 0) {
        trainSelectorOptions += '<div class="selector-divider"></div>';
        trainSelectorOptions += customTrains
            .map(([id, train]) => `
                <button
                    class="train-option custom ${state.selectedTrain === id ? "active" : ""}"
                    onclick="selectTrain(${jsArg(id)}); toggleTrainSelector();"
                >
                    ${escapeHtml(train.name)}
                    <span class="custom-badge">PERSONALIZADO</span>
                </button>
            `)
            .join("");
    }

    // Agregar botón de gestión de configuraciones
    trainSelectorOptions += `
        <div class="selector-divider"></div>
        <button class="train-option config-manager-btn" onclick="openConfigurationManager()">
            ⚙️ Gestionar Configuraciones
        </button>
    `;

    // Generar dropdown de parada actual
    const currentStopDropdown = state.currentStopSearch && filterCurrentStops().length > 0 ? `
        <div class="current-stop-dropdown">
            ${filterCurrentStops().slice(0, 5).map(stop => `
                <button class="stop-option" data-stop="${escapeHtml(stop)}" onclick="setCurrentStop(this.dataset.stop)">
                    ${escapeHtml(stop)}
                </button>
            `).join('')}
        </div>
    ` : '';

    // Generar botones de coches con ocupación
    const coachButtons = currentTrain.coaches
        .map((coach) => {
            const coachId = coach.id;
            const seatKeys = Object.keys(state.seatData || {})
                .filter(k => k.startsWith(`${coachId}-`));
            const coachLayout = getCurrentCoachLayout(coach);
            const totalSeats = coachLayout
                .flatMap(block => block.type === "seats" ? block.positions : [])
                .flat()
                .filter(n => typeof n === "number").length;
            const occupiedSeats = seatKeys.filter(k => state.seatData[k]?.stop).length;
            const occPercent = totalSeats > 0
                ? Math.round((occupiedSeats / totalSeats) * 100)
                : 0;

            let occClass = "";
            if (occPercent <= 35) occClass = "occ-low";
            else if (occPercent <= 70) occClass = "occ-mid";
            else occClass = "occ-high";

            return `
    <button
        class="coach-btn ${occClass} ${state.selectedCoach === coach.id ? "active" : ""}"
        data-coach-id="${escapeHtml(coach.id)}"
    >
        ${escapeHtml(coach.id)}
    </button>`;
        })
        .join("");

    // Verificar si la ruta actual es personalizada
    const currentRoute = trainRoutes[state.trainNumber];
    // La ruta podría ser un array con propiedad custom, o un objeto
    const isCustomRoute = currentRoute && (currentRoute.custom === true || (Array.isArray(currentRoute) && currentRoute.custom === true));

    // Usar el generador de templates
    return window.Templates.generateHeaderTemplate({
        headerCollapsed: state.headerCollapsed,
        trainName: currentTrain.name,
        trainIsCustom: currentTrain.custom,
        occupancyPercentage,
        occupancyClass,
        trainSelectorOptions,
        trainNumber: state.trainNumber,
        copyMode: state.copyMode,
        filterActive: filterState.active,
        serviceNotes: state.serviceNotes,
        hasCoachNotes: Object.values(state.coachNotes || {}).some(n => n && n.trim()),
        incidentsCount: Object.keys(state.incidents).length,
        darkMode: state.darkMode,
        rotateSeats: state.rotateSeats,
        currentStop: state.currentStop,
        currentStopSearch: state.currentStopSearch,
        currentStopDropdown,
        hasTrainRoute: trainRoutes[state.trainNumber],
        isCustomRoute: isCustomRoute,
        coachButtons,
        collapseTitle: state.headerCollapsed ? 'Expandir' : 'Colapsar',
        collapseIcon: state.headerCollapsed ?
            '<polyline points="6 9 12 15 18 9"/>' :
            '<polyline points="18 15 12 9 6 15"/>',
        hasShiftHistory: typeof loadShiftHistory === 'function' && loadShiftHistory().length > 0,
        realtime: window.RealtimeService?.getForTrain(state.trainNumber) || null
    });
}

function showToast(msg, duration = 2000) {
    const existing = document.getElementById('toast-470');
    if (existing) existing.remove();
    const toast = document.createElement('div');
    toast.id = 'toast-470';
    toast.className = 'toast-470';
    toast.textContent = msg;
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('toast-470-visible'));
    setTimeout(() => {
        toast.classList.remove('toast-470-visible');
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

function toggleMoreOptions() {
    const menu = document.getElementById('more-options-menu');
    if (menu) {
        menu.classList.toggle('hidden');
        if (!menu.classList.contains('hidden')) {
            // Limitar la altura al espacio visible para poder hacer scroll dentro
            const top = menu.getBoundingClientRect().top;
            menu.style.maxHeight = Math.max(160, window.innerHeight - top - 12) + 'px';
            menu.scrollTop = 0;
        }
    }
}

// Cerrar menú al hacer clic fuera
document.addEventListener('click', function(e) {
    const menu = document.getElementById('more-options-menu');
    const btn = e.target.closest('.more-options-btn');

    if (menu && !menu.contains(e.target) && !btn) {
        menu.classList.add('hidden');
    }
});

// El menú de tres puntos tiene su propio scroll (overflow-y + overscroll-behavior:
// contain en CSS), así que ya no hace falta bloquear touchmove/wheel.

function toggleShareSubmenu() {
    const submenu = document.getElementById('share-submenu');
    const importSubmenu = document.getElementById('import-submenu');

    if (submenu) {
        submenu.classList.toggle('hidden');
        // Cerrar el otro submenú
        if (importSubmenu) importSubmenu.classList.add('hidden');
    }
}

function toggleImportSubmenu() {
    const submenu = document.getElementById('import-submenu');
    const shareSubmenu = document.getElementById('share-submenu');

    if (submenu) {
        submenu.classList.toggle('hidden');
        // Cerrar el otro submenú
        if (shareSubmenu) shareSubmenu.classList.add('hidden');
    }
}
