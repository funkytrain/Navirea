// ============================================================================
// SEAT-QUERY.JS - Consultas puras sobre datos de asientos
// ============================================================================
// Módulo sin dependencias de DOM ni de window.render/AppState.
// Recibe datos como argumentos y devuelve resultados — testeable en aislamiento.
// Usado por filters.js (UI) y shift-summary.js (exportación).
// ============================================================================

const SeatQuery = {
    /**
     * Separa la key de un asiento o incidencia. El identificador puede llevar
     * guiones (PMR-97, D1-L), así que solo se cortan el coche y, en las series
     * con variantes, la variante: C1-PMR-97, C1-A-12, C1-A-D1-L.
     * @param {string} key
     * @param {boolean} [hasVariants] - Por defecto, según el tren seleccionado
     * @returns {{coach: string, variant: string|null, seat: string}}
     */
    parseKey(key, hasVariants = !!window.trainHasVariants?.()) {
        const parts = key.split('-');
        const variant = hasVariants && parts.length > 2 ? parts[1] : null;
        return { coach: parts[0], variant, seat: parts.slice(variant === null ? 1 : 2).join('-') };
    },

    /**
     * Devuelve las paradas disponibles para filtrar a partir de la parada actual.
     * @param {string[]} route - Array de nombres de parada en orden
     * @param {string|null} currentStop - Parada actual o null
     * @returns {string[]}
     */
    availableStops(route, currentStop) {
        if (!route || route.length === 0) return [];
        if (!currentStop) return route;

        const idx = route.indexOf(currentStop);
        return idx === -1 ? route : route.slice(idx);
    },

    /**
     * Devuelve los asientos cuya parada de bajada coincide con stopName.
     * @param {Object} seatData - window.state.seatData
     * @param {string} stopName
     * @returns {Array<{key, coach, seat, info}>}
     */
    seatsForStop(seatData, stopName) {
        return Object.entries(seatData)
            .filter(([, info]) => info && info.stop && info.stop.full === stopName)
            .map(([key, info]) => ({ key, ...this.parseKey(key), info }));
    },

    /**
     * Devuelve los asientos cuya parada cae dentro del tramo fromStop→toStop.
     * @param {Object} seatData
     * @param {string[]} route
     * @param {string} fromStop
     * @param {string} toStop
     * @returns {Array<{key, coach, seat, info}>}
     */
    seatsInRoute(seatData, route, fromStop, toStop) {
        const fromIndex = route.indexOf(fromStop);
        const toIndex = route.indexOf(toStop);
        if (fromIndex === -1 || toIndex === -1 || fromIndex >= toIndex) return [];

        return Object.entries(seatData)
            .filter(([, info]) => {
                if (!info || !info.stop) return false;
                const idx = route.indexOf(info.stop.full);
                return idx >= fromIndex && idx <= toIndex;
            })
            .map(([key, info]) => ({ key, ...this.parseKey(key), info }));
    },

    /**
     * Busca un asiento por número en todos los coches. Las plazas PMR se
     * encuentran también por su número ("97" → PMR-97).
     * @param {Object} seatData
     * @param {string|number} seatNumber
     * @returns {{key, coach, seat, data}|null}
     */
    seatByNumber(seatData, seatNumber) {
        const num = String(seatNumber).trim().toUpperCase();
        const entry = Object.entries(seatData).find(([key]) => {
            const seat = this.parseKey(key).seat.toUpperCase();
            return seat === num || seat === `PMR-${num}`;
        });

        if (!entry) return null;
        const [key, data] = entry;
        return { key, ...this.parseKey(key), data };
    },

    /**
     * Devuelve todos los asientos que tienen flag de enlace activo.
     * @param {Object} seatData
     * @returns {Array<{key, coach, seat, info}>}
     */
    seatsWithLink(seatData) {
        return Object.entries(seatData)
            .filter(([, info]) => info && info.enlace)
            .map(([key, info]) => ({ key, ...this.parseKey(key), info }));
    },

    /**
     * Devuelve todos los asientos que tienen comentario activo.
     * @param {Object} seatData
     * @returns {Array<{key, coach, seat, info}>}
     */
    seatsWithComment(seatData) {
        return Object.entries(seatData)
            .filter(([, info]) => info && (info.comentarioFlag || info.comentario))
            .map(([key, info]) => ({ key, ...this.parseKey(key), info }));
    }
};

window.SeatQuery = SeatQuery;
