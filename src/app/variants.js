// ============================================================================
// VARIANTS.JS - Series con coches de interior variable (464, 470) y claves de asiento
// ============================================================================

// ---- Variantes de coche (470, 464…) ----
// Hay series cuyas unidades no son todas iguales por dentro. Su JSON lo
// indica con "variants" en vez de "layout" en cada coche. En esas series la
// key del asiento lleva la variante (C1-A-12) y cada una guarda la variante
// elegida por coche en state.coach<serie>Variants.

function trainHasVariants(trainId = state.selectedTrain) {
    const train = getAllTrains()[trainId];
    return !!(train && train.coaches && train.coaches.some(c => c.variants));
}

function getDefaultCoachVariants(trainId) {
    const train = getAllTrains()[trainId];
    const variants = {};
    (train?.coaches || []).forEach(c => {
        if (c.variants) variants[c.id] = Object.keys(c.variants)[0];
    });
    return variants;
}

function getCoachVariants(trainId = state.selectedTrain) {
    const prop = `coach${trainId}Variants`;
    if (!state[prop]) state[prop] = getDefaultCoachVariants(trainId);
    return state[prop];
}

function setCoachVariants(trainId, variants) {
    state[`coach${trainId}Variants`] = { ...getDefaultCoachVariants(trainId), ...variants };
}

/**
 * Pasa las keys sin variante (C1-12) al formato con variante (C1-A-12).
 * Datos guardados antes de que la serie tuviera variantes siguen visibles
 * en la variante por defecto.
 * @returns {boolean} true si ha cambiado algo
 */
function migrateSeatKeysToVariants(trainId = state.selectedTrain) {
    if (!trainHasVariants(trainId)) return false;
    const defaults = getDefaultCoachVariants(trainId);
    const coaches = getAllTrains()[trainId].coaches;
    let changed = false;
    const newSeatData = {};
    Object.keys(state.seatData || {}).forEach(key => {
        const [coachId, second, ...rest] = key.split('-');
        // El asiento puede llevar guion (C1-PMR-126): se mira si lo que sigue
        // al coche es de verdad una de sus variantes
        const variants = coaches.find(c => c.id === coachId)?.variants;
        const hasVariant = rest.length > 0 && variants && second in variants;
        if (defaults[coachId] && !hasVariant) {
            newSeatData[`${coachId}-${defaults[coachId]}-${[second, ...rest].join('-')}`] = state.seatData[key];
            changed = true;
        } else {
            newSeatData[key] = state.seatData[key];
        }
    });
    if (changed) state.seatData = newSeatData;
    return changed;
}

// Obtener clave del asiento
function getSeatKey(coachId, seatNum) {
    // En series con variantes, la variante va dentro de la key
    if (trainHasVariants()) {
        const variant = getCoachVariants()[coachId] || "A";
        return `${coachId}-${variant}-${String(seatNum)}`;
    }
    return `${coachId}-${String(seatNum)}`;
}

// Obtener layout del coche actual (con soporte para variantes)
function getCurrentCoachLayout(coach) {
    if (coach.variants) {
        const variant = getCoachVariants()[coach.id];
        return (coach.variants[variant] || Object.values(coach.variants)[0]).layout;
    }
    return coach.layout;
}

// Mostrar selector de variantes del coche (series con variantes: 470, 464…)
function showVariantSelector(coachId, buttonElement) {
    // Eliminar selector previo si existe
    const existingSelector = document.querySelector('.variant-selector-popup');
    if (existingSelector) existingSelector.remove();

    const coach = getAllTrains()[state.selectedTrain]?.coaches.find(c => c.id === coachId);
    if (!coach || !coach.variants) return;
    const currentVariant = getCoachVariants()[coachId] || "A";

    // Las opciones salen del JSON de la serie: cada coche tiene las suyas
    const variantButtons = Object.entries(coach.variants).map(([key, def]) => `
                <button class="variant-option ${currentVariant === key ? 'active' : ''}"
                        onclick="selectCoachVariant(${jsArg(coachId)}, ${jsArg(key)})">
                    ${escapeHtml(def.name || `Variante ${key}`)}
                </button>`).join('');

    // Crear overlay modal obligatorio
    const modal = document.createElement("div");
    modal.className = "modal-overlay variant-modal-overlay";
    modal.innerHTML = `
        <div class="variant-selector-popup modal-required">
            <div class="variant-selector-content">
                <div class="variant-selector-title" style="display: flex; align-items: flex-start; justify-content: space-between; gap: 0.5rem;">
                    <div>
                        ${escapeHtml(coachId)} - Seleccionar variante
                        <small style="display: block; font-size: 0.75rem; font-weight: normal; margin-top: 0.25rem; color: #6b7280;">
                            Elige una variante para continuar
                        </small>
                    </div>
                    <button onclick="closeVariantSelector()" style="background: none; border: none; cursor: pointer; font-size: 1.2rem; line-height: 1; padding: 0; color: #6b7280; flex-shrink: 0;" aria-label="Cerrar">✕</button>
                </div>${variantButtons}
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    // Prevenir que clicks dentro del popup lo cierren
    const popupElement = modal.querySelector('.variant-selector-popup');
    if (popupElement) {
        popupElement.addEventListener('click', (e) => {
            e.stopPropagation();
        });
    }
    lockBodyScroll();

    // Cerrar al hacer click en el overlay (fuera del popup)
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeVariantSelector();
        }
    });

    // Esperar a que el DOM se actualice
    requestAnimationFrame(() => {
        const popupElement = modal.querySelector('.variant-selector-popup');
        if (!popupElement) return;

        const rect = buttonElement.getBoundingClientRect();
        const popupHeight = popupElement.offsetHeight || 240;
        const popupWidth = popupElement.offsetWidth || 200;

        // Calcular posición centrada debajo del botón
        let top = rect.bottom + 10;
        let left = rect.left + (rect.width / 2);

        // Ajustar si se sale de la pantalla por abajo
        if (top + popupHeight > window.innerHeight) {
            top = rect.top - popupHeight - 10; // Mostrar arriba del botón
        }

        // Ajustar si se sale por la derecha
        if (left + (popupWidth / 2) > window.innerWidth) {
            left = window.innerWidth - (popupWidth / 2) - 20;
        }

        // Ajustar si se sale por la izquierda
        if (left - (popupWidth / 2) < 0) {
            left = (popupWidth / 2) + 20;
        }

        popupElement.style.position = "fixed";
        popupElement.style.top = `${top}px`;
        popupElement.style.left = `${left}px`;
        popupElement.style.transform = "translateX(-50%)";
        popupElement.style.zIndex = "10002";
    });

}

// Seleccionar variante de un coche
function selectCoachVariant(coachId, variant) {
    const variantePrevia = getCoachVariants()[coachId] || "A";

    if (variantePrevia !== variant) {
        // Los asientos del coche llevan la variante en su key: al cambiarla
        // dejarian de verse pero seguirian ocupando seatData y reaparecerian
        // al volver a esta variante. Es otro tren fisico: se borran.
        const marcados = countSeatsForVariants({ [coachId]: variantePrevia });
        if (marcados > 0) {
            let msg = `¿Cambiar el ${coachId} a la variante ${variant}?\n\n`;
            msg += `⚠️ SE BORRARÁN los ${marcados} asiento(s) registrados en la variante ${variantePrevia}.\n\n`;
            msg += '¿Continuar?';
            if (!confirm(msg)) {
                const overlayCancel = document.querySelector('.variant-modal-overlay');
                if (overlayCancel) overlayCancel.remove();
                unlockBodyScroll();
                closeVariantSelector();
                resetCoachDoubleTap();
                return;
            }
        }
        pushUndo(`Variante ${coachId} → ${variant}`);
        clearSeatsForVariants({ [coachId]: variantePrevia });
    }

    getCoachVariants()[coachId] = variant;
    saveCoachVariants();

    saveData();

    // Cerrar modal obligatorio
    const overlay = document.querySelector('.variant-modal-overlay');
    if (overlay) overlay.remove();

    unlockBodyScroll();

    // Re-renderizar
    if (state.selectedCoach === coachId) {
        render();
    } else {
        render();
    }

    closeVariantSelector();

    // 🔴 NUEVO: Resetear variables de doble tap
    resetCoachDoubleTap();

    // Re-renderizar si estamos viendo ese coche
    if (state.selectedCoach === coachId) {
        render();
    } else {
        // Si no estamos en ese coche, solo actualizar el header
        render();
    }
}

// Cerrar selector de variantes
function closeVariantSelector() {
    const overlay = document.querySelector('.variant-modal-overlay');
    if (overlay) overlay.remove();

    const popup = document.querySelector('.variant-selector-popup');
    if (popup) popup.remove();

    unlockBodyScroll();
    resetCoachDoubleTap();
}
