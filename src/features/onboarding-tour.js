/**
 * Recorrido guiado ("tour") para nuevos usuarios.
 *
 * - Se ofrece solo la primera vez, y solo a quien llega sin datos previos.
 * - Se puede repetir desde el menú de tres puntos ("Recorrido guiado").
 * - No modifica datos del usuario: solo resalta elementos y, en algún paso,
 *   abre/cierra el menú de opciones o el modal de un asiento.
 *
 * API pública: window.NavireaTour.{start, maybeAutoStart, stop}
 */
(function () {
    'use strict';

    const SEEN_KEY = 'navireaTourSeen';
    const PAD = 6;          // margen del foco alrededor del elemento
    const GAP = 12;         // separación entre foco y tarjeta
    const MARGIN = 12;      // margen mínimo con el borde de pantalla

    // ------------------------------------------------------------------
    // Pasos. `target` puede ser un selector o una función que devuelve un
    // elemento. Si no existe o no es visible, el paso se omite.
    // ------------------------------------------------------------------
    const firstSeat = () =>
        document.querySelector('.seats-layout .seat[onmousedown*="handleSeatPress"]');

    const STEPS = [
        {
            title: 'Tren y ocupación',
            text: 'Aquí eliges el modelo de tren (448, 463, 464, 470…). El porcentaje muestra cuántos asientos llevas ocupados.',
            target: '.train-selector-btn'
        },
        {
            title: 'Número de tren',
            text: 'Toca el número para cambiarlo. Con él se carga el recorrido de paradas y, si hay datos, el retraso en tiempo real.',
            target: '.train-number-display'
        },
        {
            title: 'Parada actual',
            text: 'Indica dónde está el tren. Al avanzar, los viajeros cuyo destino ya pasó se liberan solos y sus paradas quedan en el historial del asiento.',
            target: '.current-stop-row'
        },
        {
            title: 'Coches',
            text: 'Cambia de coche aquí. Pulsa dos veces para elegir variante (470, 464) y mantén pulsado para ver las estadísticas del coche.',
            target: '.coach-selector'
        },
        {
            title: 'Asientos',
            text: 'Toca un asiento para asignarle la parada de bajada, y marcar enlace, comentario, «seguir por aquí» o PMR. Mantén pulsado un asiento ocupado para liberarlo.',
            target: '.seats-layout',
            spotlight: firstSeat
        },
        {
            title: 'Ficha del asiento',
            text: 'Así se ve la ficha: eliges la parada (se puede buscar por nombre) y añades enlace, comentario o PMR. «Liberar asiento» lo deja vacío.',
            target: '.modal',
            before() {
                const seat = (window.state && window.state.selectedCoach) && firstSeat();
                if (!seat || typeof window.selectSeat !== 'function') return;
                const m = seat.getAttribute('onmousedown') || '';
                const match = m.match(/handleSeatPress\('([^']*)',\s*'([^']*)'/);
                if (match) window.selectSeat(match[1], match[2]);
            },
            cleanup() {
                if (window.state && window.state.selectedSeat && typeof window.closeModal === 'function') {
                    window.closeModal();
                }
            }
        },
        {
            title: 'Leyenda de colores',
            text: 'Libre, revisado, enlace, comentario, continuar, PMR y fin de trayecto. De un vistazo sabes cómo está el coche.',
            target: '.legend-content'
        },
        {
            title: 'Dirección del tren',
            text: 'Si el tren va en sentido contrario al dibujo, cambia la dirección del coche para que los asientos coincidan con la realidad.',
            target: '.direction-btn-bottom'
        },
        {
            title: 'Copiado rápido',
            text: 'Actívalo para repetir la misma información (parada, enlace, seguir, comentario y PMR) en varios asientos con un solo toque.',
            target: '.copy-toggle-btn'
        },
        {
            title: 'Filtros',
            text: 'Resalta los asientos por parada de bajada, tramo, número de asiento, enlaces o comentarios.',
            target: '.filters-btn'
        },
        {
            title: 'Notas e incidencias',
            text: 'La libreta guarda notas del servicio y por coche. El triángulo registra incidencias (WC, puertas, megafonía, PMR…).',
            target: '.header-actions',
            spotlight: () => {
                const a = document.querySelector('.header-actions .action-btn[title="Notas del servicio"]');
                const b = document.querySelector('.header-actions .action-btn[title="Incidencias"]');
                return a && b ? [a, b] : a || b;
            }
        },
        {
            title: 'Deshacer',
            text: 'Si te equivocas, este botón flotante deshace la última acción.',
            target: '#undo-fab'
        },
        {
            title: 'Más opciones',
            text: 'En este menú compartes el turno por QR o archivo, lo importas, gestionas la tripulación, ves el estado de la red de Adif, creas configuraciones propias y revisas los backups. Aquí también está «Recorrido guiado» para repetir este paseo.',
            target: '.more-options-btn'
        }
    ];

    const INTRO = {
        kicker: 'Recorrido',
        title: 'Bienvenido a Navirea',
        text: 'Un paseo rápido por las funciones clave de la app, pensado para trabajar sin mirar el móvil más de lo necesario. Tus datos no se tocan.',
        start: 'Empezar',
        skip: 'Ahora no'
    };

    const OUTRO = {
        title: '¡Listo!',
        text: 'Puedes repetir este recorrido cuando quieras desde ⋮ → «Recorrido guiado». Para más detalle, abre la «Guía de uso» en ese mismo menú.',
        done: 'Terminar'
    };

    // ------------------------------------------------------------------
    // Estado
    // ------------------------------------------------------------------
    let active = false;
    let steps = [];       // pasos con elemento disponible, calculados al iniciar el paso
    let index = -1;       // índice en STEPS
    let els = null;       // { root, spot, card }
    let observer = null;
    let rafPending = false;
    let currentStep = null;

    // ------------------------------------------------------------------
    // Utilidades
    // ------------------------------------------------------------------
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

    function unionRect(list) {
        const rects = list.filter(Boolean).map((e) => e.getBoundingClientRect());
        const left = Math.min(...rects.map((r) => r.left));
        const top = Math.min(...rects.map((r) => r.top));
        const right = Math.max(...rects.map((r) => r.right));
        const bottom = Math.max(...rects.map((r) => r.bottom));
        return { left, top, right, bottom, width: right - left, height: bottom - top };
    }

    function spotlightElements(step) {
        const s = step.spotlight ? step.spotlight() : resolve(step.target);
        const list = Array.isArray(s) ? s : [s];
        return list.filter(isVisible);
    }

    function markSeen() {
        try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* sin almacenamiento */ }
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
        // El overlay absorbe los toques para no activar la app por debajo y
        // para que el "clic fuera" de los menús no los cierre.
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
        placeSpot(r);
        placeCard(r);
    }

    function placeSpot(r) {
        const s = els.spot;
        s.style.opacity = '1';
        s.style.left = `${r.left - PAD}px`;
        s.style.top = `${r.top - PAD}px`;
        s.style.width = `${r.width + PAD * 2}px`;
        s.style.height = `${r.height + PAD * 2}px`;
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
    // Navegación
    // ------------------------------------------------------------------
    // Posición virtual: -1 = intro, 0..n-1 = pasos, n = cierre
    function runCleanup() {
        const step = STEPS[index];
        if (step && step.cleanup) { try { step.cleanup(); } catch (e) { console.warn('tour cleanup', e); } }
    }

    function go(dir) {
        runCleanup();
        let next = index + dir;
        // Omitir pasos cuyo elemento no esté disponible
        while (next >= 0 && next < STEPS.length) {
            if (prepare(STEPS[next])) break;
            next += dir;
        }
        if (next < -1) next = -1;
        if (next > STEPS.length) next = STEPS.length;
        index = next;
        show();
    }

    // Ejecuta `before` y comprueba que haya algo que resaltar
    function prepare(step) {
        if (step.before) { try { step.before(); } catch (e) { console.warn('tour before', e); } }
        // Los renders de la app son síncronos, así que el DOM ya está listo
        const list = spotlightElements(step);
        if (!list.length) {
            if (step.cleanup) { try { step.cleanup(); } catch (e) { /* noop */ } }
            return false;
        }
        return true;
    }

    function countInfo() {
        // Solo cuentan los pasos disponibles (p. ej. sin ruta no hay «Parada actual»)
        const avail = STEPS.filter((s) => s.before || spotlightElements(s).length);
        return { n: avail.indexOf(STEPS[index]) + 1, total: avail.length };
    }

    function show() {
        if (!active || !els) return;
        const isIntro = index < 0;
        const isOutro = index >= STEPS.length;
        els.card.classList.toggle('tour-centered', isIntro || isOutro);

        if (isIntro) {
            currentStep = { centered: true };
            els.count.textContent = INTRO.kicker;
            els.skip.textContent = INTRO.skip;
            els.title.textContent = INTRO.title;
            els.text.textContent = INTRO.text;
            els.prev.hidden = true;
            els.next.textContent = INTRO.start;
            centerCard();
            window.scrollTo({ top: 0 });
        } else if (isOutro) {
            currentStep = { centered: true };
            els.count.textContent = 'Recorrido';
            els.skip.textContent = '';
            els.skip.hidden = true;
            els.title.textContent = OUTRO.title;
            els.text.textContent = OUTRO.text;
            els.prev.hidden = false;
            els.next.textContent = OUTRO.done;
            centerCard();
        } else {
            const step = STEPS[index];
            currentStep = step;
            const { n, total } = countInfo();
            els.count.textContent = `${n} de ${total}`;
            els.skip.hidden = false;
            els.skip.textContent = 'Saltar';
            els.title.textContent = step.title;
            els.text.textContent = step.text;
            els.prev.hidden = false;
            els.next.textContent = 'Siguiente';

            // closeModal() restaura el scroll en un requestAnimationFrame, así que
            // se asegura la visibilidad varias veces para que no lo pise.
            ensureVisible(step);
            position();
            [60, 150, 320].forEach((ms) => setTimeout(() => {
                if (active && currentStep === step) { ensureVisible(step); position(); }
            }, ms));
        }
        els.skip.hidden = isOutro;
        els.next.focus({ preventScroll: true });
    }

    function ensureVisible(step) {
        if (step.target === '.modal') return;
        const list = spotlightElements(step);
        if (!list.length) return;
        const r = unionRect(list);
        // Hueco superior para la cabecera fija
        if (r.top < 70 || r.bottom > window.innerHeight - 20) {
            list[0].scrollIntoView({ block: 'center', behavior: 'auto' });
        }
    }

    function onKey(e) {
        if (!active) return;
        if (e.key === 'Escape') { e.preventDefault(); stop(true); }
        else if (e.key === 'ArrowRight' || e.key === 'Enter') {
            if (document.activeElement && document.activeElement.classList.contains('tour-btn')) return;
            e.preventDefault(); next();
        }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    }

    function next() {
        if (index >= STEPS.length) { stop(true); return; }
        go(1);
    }

    // ------------------------------------------------------------------
    // API
    // ------------------------------------------------------------------
    function start() {
        if (active) return;
        // Cerrar lo que hubiera abierto para no solapar capas
        if (window.state && window.state.selectedSeat && typeof window.closeModal === 'function') {
            window.closeModal();
        }
        const menu = document.getElementById('more-options-menu');
        if (menu && !menu.classList.contains('hidden')) menu.classList.add('hidden');

        active = true;
        index = -1;
        build();
        document.addEventListener('keydown', onKey, true);
        window.addEventListener('resize', schedule);
        window.addEventListener('scroll', schedule, true);
        const app = document.getElementById('app');
        if (app) {
            observer = new MutationObserver(schedule);
            observer.observe(app, { childList: true, subtree: true });
        }
        show();
    }

    function stop(markDone) {
        if (!active) return;
        runCleanup();
        active = false;
        currentStep = null;
        destroy();
        if (markDone) markSeen();
    }

    // Solo para usuarios nuevos: sin marca de visto y sin datos de asientos.
    function hasUserData() {
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (/^train.*Data$/.test(k) || k === 'shiftHistory' || /^userTrainModels|^userRoutes/i.test(k)) {
                    const v = localStorage.getItem(k);
                    if (v && v !== '{}' && v !== '[]' && v !== 'null') return true;
                }
            }
        } catch (e) { /* ignorar */ }
        return false;
    }

    function maybeAutoStart() {
        let seen = false;
        try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch (e) { seen = true; }
        if (seen) return;
        if (hasUserData()) { markSeen(); return; }  // usuario veterano: no molestar
        start();
    }

    window.NavireaTour = { start, stop: () => stop(true), maybeAutoStart };
})();
