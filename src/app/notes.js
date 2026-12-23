// ============================================================================
// NOTES.JS - Notas del servicio y de cada coche
// ============================================================================

function openServiceNotes() {
    endUndoGroup();
    resetCoachDoubleTap();

    const coaches = trainModels[state.selectedTrain] ? trainModels[state.selectedTrain].coaches : [];
    document.body.insertAdjacentHTML('beforeend',
        window.Templates.generateServiceNotesModal(state.serviceNotes, state.coachNotes || {}, coaches)
    );
    lockBodyScroll();

    setTimeout(() => {
        const textarea = document.getElementById('service-notes-textarea');
        if (textarea) textarea.focus();
        _updateClearNoteBtn('service');
    }, 100);
}

function updateCoachNote(coachId, value) {
    pushUndo(`Notas del coche ${coachId}`, `notas:${coachId}`);
    if (!state.coachNotes) state.coachNotes = {};
    state.coachNotes[coachId] = value;
    saveData();
    updateNotesBadge();
}

function switchNotesTab(tabId, btn) {
    document.querySelectorAll('.notes-tab-content').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.notes-tab').forEach(el => el.classList.remove('active'));
    const content = document.getElementById(`notes-tab-${tabId}`);
    if (content) content.classList.remove('hidden');
    if (btn) btn.classList.add('active');
    _updateClearNoteBtn(tabId);
}

function _updateClearNoteBtn(tabId) {
    const clearBtn = document.getElementById('btn-clear-note');
    if (!clearBtn) return;
    const hasContent = tabId === 'service'
        ? !!(state.serviceNotes && state.serviceNotes.trim())
        : !!(state.coachNotes && state.coachNotes[tabId] && state.coachNotes[tabId].trim());
    clearBtn.style.display = hasContent ? '' : 'none';
}

function clearActiveNote() {
    const activeTab = document.querySelector('.notes-tab.active');
    if (!activeTab) return;
    const tabId = activeTab.dataset.tab;
    if (!tabId) return;

    if (tabId === 'service') {
        if (!confirm('¿Borrar las notas del servicio?')) return;
        pushUndo('Borrar notas del servicio');
        state.serviceNotes = '';
        const ta = document.getElementById('service-notes-textarea');
        if (ta) ta.value = '';
    } else {
        if (!confirm(`¿Borrar las notas del coche ${tabId}?`)) return;
        pushUndo(`Borrar notas del coche ${tabId}`);
        if (state.coachNotes) state.coachNotes[tabId] = '';
        const panel = document.getElementById(`notes-tab-${tabId}`);
        if (panel) { const ta = panel.querySelector('textarea'); if (ta) ta.value = ''; }
    }
    saveData();
    updateNotesBadge();
    _updateClearNoteBtn(tabId);
}

function updateNotesBadge() {
    const hasNotes = (state.serviceNotes && state.serviceNotes.trim()) ||
        Object.values(state.coachNotes || {}).some(n => n && n.trim());
    const headerElement = document.querySelector('.header');
    if (!headerElement) return;
    const notesBtn = headerElement.querySelector('[onclick="openServiceNotes()"]');
    if (!notesBtn) return;
    if (hasNotes) {
        if (!notesBtn.querySelector('.notes-badge')) {
            notesBtn.insertAdjacentHTML('beforeend', '<span class="notes-badge"></span>');
        }
    } else {
        const badge = notesBtn.querySelector('.notes-badge');
        if (badge) badge.remove();
    }
}

function updateServiceNotes(value) {
    pushUndo('Notas del servicio', 'notas');
    state.serviceNotes = value;
    saveData();
    updateNotesBadge();
}

function clearServiceNotes() {
    if (confirm('¿Seguro que quieres borrar todas las notas del servicio?')) {
        pushUndo('Borrar notas del servicio');
        state.serviceNotes = "";
        saveData();
        closeServiceNotes();
        render(); // Actualizar para quitar el badge
    }
}

function closeServiceNotes(event) {
    if (!event || event.target === event.currentTarget) {
        // Guardar scroll antes de cerrar
        const scrollToRestore = savedScrollPosition || 0;

        const overlay = document.querySelector('.about-modal')?.closest('.modal-overlay');
        if (overlay) overlay.remove();

        if (!document.querySelector('.modal-overlay')) {
            unlockBodyScroll();
            // Restaurar scroll a la posición guardada
            requestAnimationFrame(() => {
                window.scrollTo(0, scrollToRestore);
            });
        }

        // Actualizar el header para mostrar/ocultar el badge de notas
        render();
    }
}
