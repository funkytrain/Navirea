// ============================================================================
// TURN-FILES.JS - Turno: exportar, importar, borrar y copias automáticas
// ============================================================================

// Obtener clave de incidencia
// Funciones de incidencias movidas a src/features/incidents.js

function exportTurn() {
    const turnData = {
        ...window.TurnData.build(),
        exportDate: new Date().toISOString(),
        trainName: trainModels[state.selectedTrain].name
    };

    const dataStr = JSON.stringify(turnData, null, 2);
    const dataBlob = new Blob([dataStr], {
        type: "application/json"
    });

    const link = document.createElement("a");
    link.href = URL.createObjectURL(dataBlob);

    const date = new Date();
    const dateStr = `${date.getFullYear()}-${String(
        date.getMonth() + 1
    ).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const timeStr = `${String(date.getHours()).padStart(2, "0")}-${String(
        date.getMinutes()
    ).padStart(2, "0")}`;

    // 🔴 MEJORAR: Incluir número de tren en el nombre si existe
    const trainNumPart = state.trainNumber ? `-${state.trainNumber}` : '';
    link.download = `turno-${state.selectedTrain}${trainNumPart}-${dateStr}-${timeStr}.json`;

    link.click();

    URL.revokeObjectURL(link.href);
}

function importTurn() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";

    input.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                let turn;
                try {
                    // El archivo es contenido ajeno: solo se usa la versión saneada
                    turn = window.TurnData.sanitize(JSON.parse(event.target.result));
                } catch (error) {
                    console.error("Error importing turn:", error);
                    alert("Archivo de turno no válido o modelo de tren no reconocido");
                    return;
                }

                // Preparar mensaje de confirmación con detalles
                const exportDate = turn.exportDate ?
                    turn.exportDate.toLocaleString("es-ES") :
                    "desconocida";

                const trainNum = turn.trainNumber ? `\nNúmero de tren: ${turn.trainNumber}` : '';
                const currentStop = turn.currentStop ? `\nParada actual: ${turn.currentStop}` : '';
                const hasNotes = turn.serviceNotes || Object.keys(turn.coachNotes).length > 0;
                const notesPreview = hasNotes ? '\n✓ Incluye notas' : '';
                const incidentsCount = Object.keys(turn.incidents).length;
                const incidentsPreview = incidentsCount > 0 ? `\n✓ Incluye ${incidentsCount} incidencia(s)` : '';

                if (
                    confirm(
                        `¿Importar turno del ${turn.trainName}?` +
                        `\nFecha de exportación: ${exportDate}` +
                        trainNum +
                        currentStop +
                        notesPreview +
                        incidentsPreview +
                        `\n\nEsto reemplazará los datos actuales de este tren.`
                    )
                ) {
                    window.TurnData.apply(turn);
                    alert("Turno importado correctamente");
                }
            } catch (error) {
                alert(
                    "Error al leer el archivo. Asegúrate de que sea un archivo de turno válido."
                );
                console.error("Error importing turn:", error);
            }
        };
        reader.readAsText(file);
    };

    input.click();
}

// Borrar todos los datos
function clearAllData() {
    if (confirm("¿Seguro que quieres borrar todos los datos?")) {
        pushUndo('Borrar todos los datos');

        // limpiar datos en memoria
        state.seatData = {};
        state.coachPositions = {};
        state.currentStop = null;
        state.serviceNotes = "";
        state.incidents = {};
        state.coachNotes = {};
        lastCopiedSeatData = null;
        state.lastCopiedSeatData = null;

        // guardar en localStorage
        saveData();

        // eliminar entradas específicas
        clearSeatsData();

        // limpiar tripulación del turno
        if (typeof clearCrewContacts === 'function') clearCrewContacts();

        // refrescar UI
        render();

        alert('Todos los datos han sido borrados, incluyendo backups automáticos.');
    }
}

function openBackupsPanel() {
    let backups = getAutoBackups();

    if (backups.length === 0) {
        alert('No hay backups automáticos disponibles para este tren.');
        return;
    }

    // Ordenar del más reciente al más antiguo
    backups.reverse();

    const backupsHTML = backups.map((backup, index) => {
        const date = new Date(backup.timestamp);
        const dateStr = date.toLocaleDateString('es-ES');
        const timeStr = date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

        const seatCount = Object.keys(backup.seatData || {}).length;
        const incidentCount = Object.keys(backup.incidents || {}).length;

        return `
            <div class="backup-item">
                <div class="backup-info">
                    <strong>${dateStr} - ${timeStr}</strong>
                    <small>Asientos: ${seatCount} | Incidencias: ${incidentCount}</small>
                    ${backup.trainNumber ? `<small>Tren: ${escapeHtml(backup.trainNumber)}</small>` : ''}
                </div>
                <button class="backup-restore-btn" onclick="restoreBackup(${backups.length - 1 - index})">
                    Restaurar
                </button>
            </div>
        `;
    }).join('');

    const modal = `
        <div class="modal-overlay" onclick="closeBackupsPanel(event)">
            <div class="modal about-modal" onclick="event.stopPropagation()">
                <div class="modal-header">
                    <div class="modal-header-top">
                        <h3 class="modal-title">Backups automáticos (${backups.length})</h3>
                        <button class="close-btn" onclick="closeBackupsPanel()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <line x1="18" y1="6" x2="6" y2="18"/>
                                <line x1="6" y1="6" x2="18" y2="18"/>
                            </svg>
                        </button>
                    </div>
                </div>
                <div class="about-content" style="max-height: 500px; overflow-y: auto;">
                    ${backupsHTML}
                </div>
                <div class="modal-footer">
                    <button class="clear-btn delete-btn" onclick="clearAllBackups()">
                        Borrar todos los backups
                    </button>
                    <button class="clear-btn" onclick="closeBackupsPanel()">Cerrar</button>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modal);
    lockBodyScroll();
}

function closeBackupsPanel(event) {
    if (!event || event.target === event.currentTarget) {
        const overlay = document.querySelector('.about-modal')?.closest('.modal-overlay');
        if (overlay) overlay.remove();
    }

    if (!document.querySelector('.modal-overlay')) {
        unlockBodyScroll();
    }
}

function restoreBackup(index) {
    let backups = getAutoBackups();

    const backup = backups[index];
    if (!backup) {
        alert('Backup no encontrado');
        return;
    }

    const date = new Date(backup.timestamp).toLocaleString('es-ES');

    if (confirm(`¿Restaurar backup del ${date}?\n\nEsto reemplazará los datos actuales.`)) {
        try {
            restoreFromBackup(backup);
            closeBackupsPanel();
            render();
            alert('✅ Backup restaurado correctamente');
        } catch (e) {
            alert('Error al restaurar backup');
        }
    }
}

function clearAllBackups() {
    if (confirm('¿Seguro que quieres borrar TODOS los backups automáticos?\n\nEsta acción no se puede deshacer.')) {
        clearAllAutoBackups();
        closeBackupsPanel();
        alert('Todos los backups han sido borrados');
    }
}
