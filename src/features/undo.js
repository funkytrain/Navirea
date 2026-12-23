/**
 * Undo System
 * Stack de historial en memoria (máx 20 entradas) para deshacer acciones operativas.
 * Guarda snapshot de las partes mutables del estado antes de cada acción.
 */

const MAX_UNDO_STEPS = 20;

// Stack de snapshots: [{...AppState.snapshot(), label, groupKey}, ...]
let undoStack = [];

/**
 * Captura un snapshot del estado operativo actual y lo apila.
 * Llamar ANTES de modificar el estado.
 * @param {string} label - Descripción de la acción (para mostrar en el botón)
 * @param {string} [groupKey] - Agrupa llamadas seguidas (p. ej. cada letra de un
 *   comentario) en un solo paso, hasta que otra acción o endUndoGroup() lo cierre
 * @returns {Object} Snapshot apilado (sirve para undoIfLast)
 */
function pushUndo(label, groupKey = null) {
    const last = undoStack[undoStack.length - 1];
    if (groupKey && last && last.groupKey === groupKey) return last;

    const snapshot = { ...window.AppState.snapshot(), label: label || 'Acción', groupKey };
    undoStack.push(snapshot);
    if (undoStack.length > MAX_UNDO_STEPS) undoStack.shift();
    updateUndoButton();
    return snapshot;
}

/**
 * Cierra el grupo abierto: lo siguiente que se escriba será un paso nuevo.
 */
function endUndoGroup() {
    const last = undoStack[undoStack.length - 1];
    if (last) last.groupKey = null;
}

/**
 * Deshace solo si el snapshot dado sigue siendo la última acción.
 * @returns {boolean} true si se ha deshecho
 */
function undoIfLast(snapshot) {
    if (!snapshot || undoStack[undoStack.length - 1] !== snapshot) return false;
    undo();
    return true;
}

/**
 * Deshace la última acción restaurando el snapshot más reciente.
 */
function undo() {
    if (undoStack.length === 0) return;

    const snapshot = undoStack.pop();
    window.AppState.restore(snapshot);

    // Persistir el estado restaurado
    window.saveData();

    // Re-renderizar
    window.AppState.notify();

    updateUndoButton();
    showUndoToast(snapshot.label);
}

/**
 * Actualiza el estado visual del botón FAB (habilitado/deshabilitado).
 */
function updateUndoButton() {
    const btn = document.getElementById('undo-fab');
    if (!btn) return;
    if (undoStack.length > 0) {
        btn.classList.remove('undo-fab--empty');
        btn.setAttribute('title', `Deshacer: ${undoStack[undoStack.length - 1].label}`);
    } else {
        btn.classList.add('undo-fab--empty');
        btn.setAttribute('title', 'Sin acciones para deshacer');
    }
}

/**
 * Muestra un toast breve indicando qué se deshizo.
 */
function showUndoToast(label) {
    const existing = document.getElementById('undo-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'undo-toast';
    toast.className = 'undo-toast';
    toast.textContent = `Deshecho: ${label}`;
    document.body.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('undo-toast--show'));
    setTimeout(() => toast.classList.remove('undo-toast--show'), 2000);
    setTimeout(() => toast.remove(), 2400);
}

/**
 * Vacía el stack (llamar al cambiar de tren o importar turno).
 */
function clearUndoStack() {
    undoStack = [];
    updateUndoButton();
}

// Exportar
window.UndoSystem = { pushUndo, undo, undoIfLast, endUndoGroup, clearUndoStack, updateUndoButton };
window.pushUndo = pushUndo;
window.undo = undo;
window.clearUndoStack = clearUndoStack;
window.endUndoGroup = endUndoGroup;
window.undoIfLast = undoIfLast;
