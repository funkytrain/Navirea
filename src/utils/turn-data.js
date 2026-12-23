// ============================================================================
// TURN-DATA.JS - Exportar, validar y aplicar los datos de un turno
// ============================================================================
// Único punto por el que entra un turno de fuera (archivo JSON, QR o backup).
// Un turno importado es contenido ajeno: aquí se reconstruye campo a campo, de
// modo que solo llegan al state los campos conocidos y con el tipo esperado.
// ============================================================================

const TurnData = {
    MAX_KEY: 60,
    MAX_SHORT: 100,
    MAX_TEXT: 20000,

    // Caracteres que nunca aparecen en ids de coches, asientos o números de tren
    UNSAFE_CHARS: /[<>"'`&\\\u0000-\u001f]/,

    _isObject(v) {
        return !!v && typeof v === 'object' && !Array.isArray(v);
    },

    _text(v, max) {
        if (typeof v === 'number' && Number.isFinite(v)) v = String(v);
        return typeof v === 'string' ? v.slice(0, max) : '';
    },

    isSafeKey(key) {
        return typeof key === 'string' && key.length > 0 && key.length <= this.MAX_KEY &&
            !this.UNSAFE_CHARS.test(key) &&
            !['__proto__', 'constructor', 'prototype'].includes(key);
    },

    /** Recorre un objeto ajeno conservando solo claves seguras y valores válidos. */
    _mapObject(source, convert) {
        const out = {};
        if (!this._isObject(source)) return out;
        Object.entries(source).forEach(([key, value]) => {
            if (!this.isSafeKey(key)) return;
            const clean = convert(value, key);
            if (clean !== null) out[key] = clean;
        });
        return out;
    },

    _cleanSeat(raw) {
        if (!this._isObject(raw)) return null;
        const seat = {};

        if (this._isObject(raw.stop)) {
            const full = this._text(raw.stop.full, this.MAX_SHORT);
            if (full) {
                seat.stop = {
                    full,
                    abbr: this._text(raw.stop.abbr, 10) || full.slice(0, 3).toUpperCase()
                };
            }
        }

        ['enlace', 'seguir', 'comentarioFlag', 'pmrFlag'].forEach(flag => {
            if (raw[flag] === true) seat[flag] = true;
        });

        const comentario = this._text(raw.comentario, this.MAX_TEXT);
        if (comentario) seat.comentario = comentario;

        const pmrTipo = this._text(raw.pmrTipo, 10);
        if (pmrTipo) seat.pmrTipo = pmrTipo;

        if (this._isObject(raw.enlaceData)) {
            const enlaceData = {};
            ['tren', 'destino', 'hora'].forEach(field => {
                const value = this._text(raw.enlaceData[field], this.MAX_SHORT);
                if (value) enlaceData[field] = value;
            });
            if (Object.keys(enlaceData).length) seat.enlaceData = enlaceData;
        }

        if (Array.isArray(raw.historial)) {
            const historial = raw.historial
                .map(h => this._text(h, this.MAX_SHORT))
                .filter(Boolean)
                .slice(0, 50);
            if (historial.length) seat.historial = historial;
        }

        return Object.keys(seat).length ? seat : null;
    },

    _cleanIncident(raw) {
        if (!this._isObject(raw)) return null;
        const incident = {
            type: raw.type === 'door' ? 'door' : 'wc',
            broken: true,
            note: this._text(raw.note, this.MAX_TEXT)
        };
        if (Array.isArray(raw.wcIds)) {
            incident.wcIds = raw.wcIds.filter(id => this.isSafeKey(id)).slice(0, 50);
        }
        return incident;
    },

    /**
     * Valida y limpia un turno ajeno. Lanza Error si no es utilizable.
     * @param {Object} raw - Contenido del archivo o del QR
     * @param {Object} trainModels - Modelos disponibles
     * @returns {Object} Turno con solo campos conocidos y tipos correctos
     */
    sanitize(raw, trainModels = window.trainModels) {
        if (!this._isObject(raw)) throw new Error('El contenido no es un turno de Navirea');

        const trainModel = this._text(raw.trainModel, this.MAX_KEY);
        if (!trainModel || !Object.prototype.hasOwnProperty.call(trainModels, trainModel)) {
            throw new Error('Modelo de tren no reconocido');
        }
        const model = trainModels[trainModel];

        const trainNumber = this._text(raw.trainNumber, 21);
        const date = new Date(raw.exportDate || raw.timestamp || NaN);

        const variants = {};
        const rawVariants = raw[`coach${trainModel}Variants`];
        if (this._isObject(rawVariants)) {
            model.coaches.forEach(c => {
                const v = rawVariants[c.id];
                if (c.variants && typeof v === 'string' &&
                    Object.prototype.hasOwnProperty.call(c.variants, v)) {
                    variants[c.id] = v;
                }
            });
        }

        return {
            trainModel,
            trainName: model.name || trainModel,
            exportDate: isNaN(date) ? null : date,
            trainNumber: /^[\p{L}\p{N} ._/-]{1,20}$/u.test(trainNumber) ? trainNumber : null,
            currentStop: this._text(raw.currentStop, this.MAX_SHORT) || null,
            serviceNotes: this._text(raw.serviceNotes, this.MAX_TEXT),
            seatData: this._mapObject(raw.seatData, seat => this._cleanSeat(seat)),
            trainDirection: this._mapObject(raw.trainDirection,
                d => (d === 'up' || d === 'down') ? d : null),
            incidents: this._mapObject(raw.incidents, i => this._cleanIncident(i)),
            coachNotes: this._mapObject(raw.coachNotes,
                n => this._text(n, this.MAX_TEXT) || null),
            variants
        };
    },

    /**
     * Construye el turno actual para exportarlo (JSON, QR) o guardarlo como backup.
     */
    build() {
        const s = window.state;
        const t = s.selectedTrain;
        const coachNotes = this._mapObject(s.coachNotes,
            n => (typeof n === 'string' && n.trim()) ? n : null);

        return {
            trainModel: t,
            seatData: s.seatData,
            trainDirection: s.trainDirection,
            serviceNotes: s.serviceNotes || '',
            incidents: s.incidents || {},
            trainNumber: s.trainNumber || null,
            currentStop: s.currentStop || null,
            // Solo si hay: en un QR cada carácter cuenta
            ...(Object.keys(coachNotes).length && { coachNotes }),
            // Series con variantes: la de cada coche (coach470Variants…)
            ...(window.trainHasVariants?.(t) && {
                [`coach${t}Variants`]: window.getCoachVariants(t)
            })
        };
    },

    /**
     * Reemplaza el turno actual por uno ya saneado y lo guarda.
     * @param {Object} turn - Resultado de sanitize()
     * @param {Object} [options]
     * @param {string} [options.undoLabel] - Si se indica, la operación se puede deshacer
     */
    apply(turn, { undoLabel } = {}) {
        const s = window.state;

        if (undoLabel) window.pushUndo?.(undoLabel);

        // Cerrar el tren actual en el historial de jornada antes de reemplazar el state
        window.closeCurrentShiftEntry?.();

        if (s.selectedTrain !== turn.trainModel) {
            s.selectedTrain = turn.trainModel;
            s.selectedCoach = window.trainModels[turn.trainModel].coaches[0].id;
            s.coachPositions = {};
        }

        s.selectedSeat = null;
        s.seatData = turn.seatData;
        s.trainDirection = turn.trainDirection;
        s.serviceNotes = turn.serviceNotes;
        s.coachNotes = turn.coachNotes;
        s.incidents = turn.incidents;
        s.currentStop = turn.currentStop;
        // La app siempre necesita un número: si el turno no lo trae, se mantiene
        if (turn.trainNumber) s.trainNumber = turn.trainNumber;

        if (window.trainHasVariants(turn.trainModel)) {
            window.setCoachVariants(turn.trainModel, turn.variants);
            // Turnos exportados antes de que la serie tuviera variantes
            window.migrateSeatKeysToVariants(turn.trainModel);
        }

        window.saveData();
        if (!undoLabel) window.clearUndoStack?.();

        // Registrar inicio del tren importado en el historial de jornada
        window.initShiftEntry?.();

        window.AppState.notify();
    }
};

window.TurnData = TurnData;
