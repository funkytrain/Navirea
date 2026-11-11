/**
 * Recorrido guiado dentro del asistente de creación de trenes.
 *
 * - Se ofrece automáticamente la primera vez que se abre el asistente.
 * - Se puede repetir con el botón «?» de la cabecera del asistente.
 * - Cambia de paso del asistente solo para enseñarlo; al terminar restaura
 *   los datos y el paso en el que estaba el usuario (no modifica su trabajo).
 *
 * Reutiliza los estilos de css/components/tour.css.
 * API: window.NavireaWizardTour.{start, maybeAutoStart, stop, isActive}
 */
(function () {
    'use strict';

    const SEEN_KEY = 'navireaWizardTourSeen';
    const PAD = 6;
    const GAP = 12;
    const MARGIN = 12;

    // Paso del asistente: 0 información, 1 coches, 2 diseño, 3 vista previa
    const previewTarget = () => {
        const fab = document.querySelector('.preview-fab');
        if (fab && fab.offsetParent !== null) return fab;
        return document.querySelector('.editor-right-panel');
    };

    const STEPS = [
        {
            title: 'Cuatro pasos',
            text: 'Información básica, coches, diseño de asientos y vista previa. Puedes ir hacia atrás cuando quieras; no pierdes lo que ya has hecho.',
            wizardStep: 0,
            target: '.wizard-progress'
        },
        {
            title: 'Empieza con una plantilla',
            text: 'Elige una plantilla para no partir de cero, o déjalo en blanco si prefieres diseñarlo todo tú.',
            wizardStep: 0,
            target: '#template-selector'
        },
        {
            title: 'O copia un tren existente',
            text: 'Si tu tren se parece a uno que ya tienes (448, 463, 464…), cópialo y solo tendrás que cambiar las diferencias.',
            wizardStep: 0,
            target: '#base-model-select'
        },
        {
            title: 'Ponle nombre',
            text: 'Es lo único obligatorio de este paso. Un nombre claro te ayudará a reconocerlo después.',
            wizardStep: 0,
            target: '#model-name'
        },
        {
            title: 'Número de coches',
            text: 'Indica cuántos coches tiene el tren. Luego podrás añadir más desde el propio editor con «+ Coche».',
            wizardStep: 1,
            target: '#coach-count'
        },
        {
            title: 'Nombres de los coches',
            text: 'Cada coche puede tener su propio nombre (Coche 1, C2, Cabeza…). También se puede cambiar más tarde.',
            wizardStep: 1,
            target: '#coaches-list'
        },
        {
            title: 'Un coche por pestaña',
            text: 'Cambia de coche con las pestañas. Abajo puedes renombrar el actual, y «+ Coche» añade otro al final.',
            wizardStep: 2,
            target: '.coach-tabs'
        },
        {
            title: 'Generador rápido ⚡',
            text: 'Indica filas y disposición (2+2, 2+1…) y se crea el coche entero con los asientos ya numerados. Después solo retocas.',
            wizardStep: 2,
            target: '.coach-generator:not(.paste-pattern) summary'
        },
        {
            title: 'Pegar un patrón',
            text: 'Si ya tienes la distribución escrita (1 2 _ 3 4), pégala aquí y se convierte en filas. Las líneas «puerta» y «espacio» añaden esos bloques.',
            wizardStep: 2,
            target: '.paste-pattern summary'
        },
        {
            title: 'Copiar entre coches',
            text: 'Copia el diseño de otro coche, repite este en los siguientes o renumera todo el tren. Los números se ajustan solos.',
            wizardStep: 2,
            target: '.coach-quick-actions'
        },
        {
            title: 'Pintar celdas',
            text: 'Elige una herramienta (asiento, WC, mesa, PMR…) y toca las celdas. Con el ratón puedes arrastrar para pintar varias. «Escribir» vuelve al modo de teclado.',
            wizardStep: 2,
            target: '.paint-toolbar'
        },
        {
            title: 'Reordena arrastrando',
            text: 'Mantén pulsada una fila (o el asa ⠿) y arrástrala a donde quieras, también entre puertas y espacios. Los números se reordenan en directo. «↔» invierte la fila y «⧉» la duplica.',
            wizardStep: 2,
            target: '.seat-row-editor .seat-row-header',
            spotlight: () => document.querySelector('.seat-row-editor .seat-row-header')
        },
        {
            title: 'Espacios y puertas',
            text: 'Añade espacios, puertas o nuevas secciones de asientos con estos botones. Luego arrástralos a su sitio.',
            wizardStep: 2,
            target: '.editor-actions'
        },
        {
            title: 'Deshacer y rehacer',
            text: 'Si algo no sale como esperabas, vuelve atrás con estos botones. También puedes desactivar la numeración automática si quieres numerar a mano.',
            wizardStep: 2,
            target: '.history-buttons'
        },
        {
            title: 'Vista previa en vivo',
            text: 'Aquí ves cómo queda el coche mientras lo editas. En pantallas pequeñas se abre con este botón.',
            wizardStep: 2,
            target: previewTarget
        }
    ];

    const INTRO = {
        kicker: 'Guía',
        title: 'Crea tu tren paso a paso',
        text: 'Un repaso rápido por el asistente: desde elegir una plantilla hasta diseñar los asientos de cada coche. No cambia nada de lo que llevas hecho.',
        start: 'Empezar',
        skip: 'Ahora no'
    };

    const OUTRO = {
        title: '¡Casi listo!',
        text: 'En el último paso revisarás la vista previa de todos los coches y pulsarás «Finalizar». Puedes repetir esta guía cuando quieras con el botón «?» de la cabecera.',
        done: 'Terminar'
    };

    // ------------------------------------------------------------------
    // Estado
    // ------------------------------------------------------------------
    let active = false;
    let wiz = null;          // estado interno del WizardCore
    let snapshot = null;     // datos del asistente al empezar
    let originStep = 0;
    let steps = [];
    let index = -1;
    let els = null;
    let observer = null;
    let rafPending = false;
    let currentStep = null;

    const resolve = (t) => {
        const r = typeof t === 'function' ? t() : (typeof t === 'string' ? document.querySelector(t) : t);
        return r || null;
    };

    const isVisible = (el) => {
        if (!el || !el.isConnected) return false;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        const cs = getComputedStyle(el);
        return cs.visibility !== 'hidden' && cs.display !== 'none';
    };

    function spotlightElements(step) {
        const s = step.spotlight ? step.spotlight() : resolve(step.target);
        const list = Array.isArray(s) ? s : [s];
        return list.filter(isVisible);
    }

    function unionRect(list) {
        const rects = list.map((e) => e.getBoundingClientRect());
        const left = Math.min(...rects.map((r) => r.left));
        const top = Math.min(...rects.map((r) => r.top));
        const right = Math.max(...rects.map((r) => r.right));
        const bottom = Math.max(...rects.map((r) => r.bottom));
        return { left, top, right, bottom, width: right - left, height: bottom - top };
    }

    function markSeen() {
        try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* sin almacenamiento */ }
    }

    function showWizardStep(i) {
        if (!wiz || wiz.currentStepIndex === i) return;
        // Guardar el diseño que haya en el editor antes de salir del paso 3
        const editor = window.SeatLayoutEditor;
        if (wiz.currentStepIndex === 2 && editor && editor.state && wiz.data.coaches) {
            const sel = document.getElementById('coach-selector');
            const ci = parseInt((sel && sel.value) || '0', 10);
            if (wiz.data.coaches[ci]) wiz.data.coaches[ci].layout = editor.getLayout();
        }
        window.WizardCore.renderStep(wiz, i);
    }

    // ------------------------------------------------------------------
    // DOM
    // ------------------------------------------------------------------
    function build() {
        const root = document.createElement('div');
        root.className = 'tour-root';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.innerHTML = `
            <div class="tour-spot"></div>
            <div class="tour-card" tabindex="-1">
                <div class="tour-card-top">
                    <span class="tour-count"></span>
                    <button type="button" class="tour-skip"></button>
                </div>
                <h3 class="tour-title"></h3>
                <p class="tour-text"></p>
                <div class="tour-actions">
                    <button type="button" class="tour-btn tour-prev">Anterior</button>
                    <button type="button" class="tour-btn tour-next tour-primary">Siguiente</button>
                </div>
            </div>`;
        ['click', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'pointerdown', 'pointerup']
            .forEach((ev) => root.addEventListener(ev, (e) => e.stopPropagation()));
        root.addEventListener('touchmove', (e) => {
            if (!e.target.closest('.tour-card')) e.preventDefault();
        }, { passive: false });

        document.body.appendChild(root);
        els = {
            root,
            spot: root.querySelector('.tour-spot'),
            card: root.querySelector('.tour-card'),
            count: root.querySelector('.tour-count'),
            skip: root.querySelector('.tour-skip'),
            title: root.querySelector('.tour-title'),
            text: root.querySelector('.tour-text'),
            prev: root.querySelector('.tour-prev'),
            next: root.querySelector('.tour-next')
        };
        els.skip.addEventListener('click', () => stop(true));
        els.prev.addEventListener('click', () => go(-1));
        els.next.addEventListener('click', next);
    }

    function destroy() {
        if (observer) { observer.disconnect(); observer = null; }
        window.removeEventListener('resize', schedule);
        window.removeEventListener('scroll', schedule, true);
        document.removeEventListener('keydown', onKey, true);
        if (els) { els.root.remove(); els = null; }
    }

    // ------------------------------------------------------------------
    // Posicionamiento
    // ------------------------------------------------------------------
    function schedule() {
        if (rafPending) return;
        rafPending = true;
        requestAnimationFrame(() => { rafPending = false; position(); });
    }

    function position() {
        if (!active || !els || !currentStep || currentStep.centered) return;
        const list = spotlightElements(currentStep);
        if (!list.length) return;
        const r = unionRect(list);
        const s = els.spot;
        s.style.opacity = '1';
        s.style.left = `${r.left - PAD}px`;
        s.style.top = `${r.top - PAD}px`;
        s.style.width = `${r.width + PAD * 2}px`;
        s.style.height = `${r.height + PAD * 2}px`;
        placeCard(r);
    }

    function placeCard(r) {
        const card = els.card;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        card.style.maxWidth = `${Math.min(360, vw - MARGIN * 2)}px`;
        const cw = card.offsetWidth;
        const ch = card.offsetHeight;

        const spaceBelow = vh - (r.bottom + PAD) - MARGIN;
        const spaceAbove = r.top - PAD - MARGIN;
        let top;
        if (spaceBelow >= ch + GAP) top = r.bottom + PAD + GAP;
        else if (spaceAbove >= ch + GAP) top = r.top - PAD - GAP - ch;
        else top = Math.max(MARGIN, Math.min(vh - ch - MARGIN, spaceBelow > spaceAbove ? vh - ch - MARGIN : MARGIN));

        let left = r.left + r.width / 2 - cw / 2;
        left = Math.max(MARGIN, Math.min(vw - cw - MARGIN, left));

        card.style.left = `${left}px`;
        card.style.top = `${top}px`;
        card.style.transform = 'none';
    }

    function centerCard() {
        els.spot.style.opacity = '0';
        els.spot.style.width = '0';
        els.spot.style.height = '0';
        els.card.style.maxWidth = `${Math.min(360, window.innerWidth - MARGIN * 2)}px`;
        els.card.style.left = '50%';
        els.card.style.top = '50%';
        els.card.style.transform = 'translate(-50%, -50%)';
    }

    // ------------------------------------------------------------------
    // Navegación (-1 = intro, 0..n-1 = pasos, n = cierre)
    // ------------------------------------------------------------------
    function prepare(step) {
        showWizardStep(step.wizardStep);
        return spotlightElements(step).length > 0;
    }

    function go(dir) {
        let n = index + dir;
        while (n >= 0 && n < steps.length) {
            if (prepare(steps[n])) break;
            steps.splice(n, 1);   // paso no disponible: se quita del recorrido
            if (dir < 0) n--;
        }
        if (n < -1) n = -1;
        if (n > steps.length) n = steps.length;
        index = n;
        show();
    }

    function show() {
        if (!active || !els) return;
        const isIntro = index < 0;
        const isOutro = index >= steps.length;
        els.card.classList.toggle('tour-centered', isIntro || isOutro);
        els.skip.hidden = isOutro;

        if (isIntro) {
            currentStep = { centered: true };
            els.count.textContent = INTRO.kicker;
            els.skip.textContent = INTRO.skip;
            els.title.textContent = INTRO.title;
            els.text.textContent = INTRO.text;
            els.prev.hidden = true;
            els.next.textContent = INTRO.start;
            centerCard();
        } else if (isOutro) {
            currentStep = { centered: true };
            els.count.textContent = 'Guía';
            els.title.textContent = OUTRO.title;
            els.text.textContent = OUTRO.text;
            els.prev.hidden = false;
            els.next.textContent = OUTRO.done;
            centerCard();
        } else {
            const step = steps[index];
            currentStep = step;
            els.count.textContent = `${index + 1} de ${steps.length}`;
            els.skip.textContent = 'Saltar';
            els.title.textContent = step.title;
            els.text.textContent = step.text;
            els.prev.hidden = false;
            els.next.textContent = 'Siguiente';

            ensureVisible(step);
            position();
            [60, 150, 320].forEach((ms) => setTimeout(() => {
                if (active && currentStep === step) { ensureVisible(step); position(); }
            }, ms));
        }
        els.next.focus({ preventScroll: true });
    }

    function ensureVisible(step) {
        const list = spotlightElements(step);
        if (!list.length) return;
        const r = unionRect(list);
        // Scroll solo dentro del contenido del asistente (nunca de la cabecera ni del contenedor)
        const content = document.querySelector('#train-wizard-overlay .wizard-content');
        const el = list[0];
        if (!content || !content.contains(el)) return;
        const cr = content.getBoundingClientRect();
        if (r.top < cr.top + 10 || r.bottom > cr.bottom - 10) {
            const er = el.getBoundingClientRect();
            content.scrollTop += (er.top - cr.top) - (content.clientHeight - er.height) / 2;
        }
    }

    function onKey(e) {
        if (!active) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stop(true); }
        else if (e.key === 'ArrowRight' || e.key === 'Enter') {
            if (document.activeElement && document.activeElement.classList.contains('tour-btn')) return;
            e.preventDefault(); next();
        } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    }

    function next() {
        if (index >= steps.length) { stop(true); return; }
        go(1);
    }

    // ------------------------------------------------------------------
    // API
    // ------------------------------------------------------------------
    function findWizard() {
        const c = document.querySelector('#train-wizard-overlay .wizard-container');
        return c && c.__wizard ? c.__wizard : null;
    }

    function start(wizard) {
        if (active) return;
        wiz = wizard || findWizard();
        if (!wiz || !window.WizardCore) return;

        // Instantánea para restaurar el trabajo del usuario al terminar
        try { snapshot = JSON.stringify(wiz.data); } catch (e) { snapshot = '{}'; }
        originStep = wiz.currentStepIndex;

        active = true;
        steps = STEPS.slice();
        index = -1;
        build();
        document.addEventListener('keydown', onKey, true);
        window.addEventListener('resize', schedule);
        window.addEventListener('scroll', schedule, true);
        const overlay = document.getElementById('train-wizard-overlay');
        if (overlay) {
            observer = new MutationObserver(schedule);
            observer.observe(overlay, { childList: true, subtree: true });
        }
        show();
    }

    function stop(markDone) {
        if (!active) return;
        active = false;
        currentStep = null;
        destroy();
        if (markDone) markSeen();

        // Restaurar datos y paso original
        if (wiz && snapshot !== null && document.getElementById('train-wizard-overlay')) {
            try {
                Object.keys(wiz.data).forEach((k) => { delete wiz.data[k]; });
                Object.assign(wiz.data, JSON.parse(snapshot));
                window.WizardCore.renderStep(wiz, originStep);
            } catch (e) { console.warn('wizard-tour restore', e); }
        }
        wiz = null;
        snapshot = null;
    }

    function maybeAutoStart(wizard) {
        let seen = false;
        try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch (e) { seen = true; }
        if (seen) return;
        start(wizard);
    }

    window.NavireaWizardTour = { start, maybeAutoStart, stop: () => stop(true), isActive: () => active };
})();
