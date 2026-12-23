// ============================================================================
// CONFIGURATION-MANAGER.JS - Gestión de configuraciones personalizadas
// ============================================================================

/**
 * Gestor centralizado de configuraciones del sistema y personalizadas
 */
const ConfigurationManager = {
    // Claves de localStorage
    STORAGE_KEYS: {
        USER_TRAIN_MODELS: 'userTrainModels',
        USER_ROUTES: 'userRoutes',
        USER_STOPS: 'userStops',
        CONFIG_VERSION: 'configVersion',
        HIDDEN_SYSTEM_MODELS: 'hiddenSystemModels',
        HIDDEN_SYSTEM_ROUTES: 'hiddenSystemRoutes'
    },

    // Versión actual del sistema de configuración
    CURRENT_VERSION: '1.0',

    /**
     * Inicializa el gestor de configuraciones
     */
    init() {
        this.ensureStorageStructure();
        this.migrateIfNeeded();
    },

    /**
     * Asegura que la estructura de localStorage existe
     */
    ensureStorageStructure() {
        if (!localStorage.getItem(this.STORAGE_KEYS.USER_TRAIN_MODELS)) {
            localStorage.setItem(this.STORAGE_KEYS.USER_TRAIN_MODELS, JSON.stringify({}));
        }
        if (!localStorage.getItem(this.STORAGE_KEYS.USER_ROUTES)) {
            localStorage.setItem(this.STORAGE_KEYS.USER_ROUTES, JSON.stringify({}));
        }
        if (!localStorage.getItem(this.STORAGE_KEYS.USER_STOPS)) {
            localStorage.setItem(this.STORAGE_KEYS.USER_STOPS, JSON.stringify([]));
        }
        if (!localStorage.getItem(this.STORAGE_KEYS.CONFIG_VERSION)) {
            localStorage.setItem(this.STORAGE_KEYS.CONFIG_VERSION, this.CURRENT_VERSION);
        }
        if (!localStorage.getItem(this.STORAGE_KEYS.HIDDEN_SYSTEM_MODELS)) {
            localStorage.setItem(this.STORAGE_KEYS.HIDDEN_SYSTEM_MODELS, JSON.stringify([]));
        }
        if (!localStorage.getItem(this.STORAGE_KEYS.HIDDEN_SYSTEM_ROUTES)) {
            localStorage.setItem(this.STORAGE_KEYS.HIDDEN_SYSTEM_ROUTES, JSON.stringify([]));
        }
    },

    /**
     * Migra configuraciones si la versión cambió
     */
    migrateIfNeeded() {
        const storedVersion = localStorage.getItem(this.STORAGE_KEYS.CONFIG_VERSION);
        if (storedVersion !== this.CURRENT_VERSION) {
            console.log(`Migrando configuraciones de v${storedVersion} a v${this.CURRENT_VERSION}`);
            // Aquí se pueden agregar migraciones futuras
            localStorage.setItem(this.STORAGE_KEYS.CONFIG_VERSION, this.CURRENT_VERSION);
        }
    },

    // ========================================================================
    // MODELOS DE TREN
    // ========================================================================

    /**
     * Obtiene todos los modelos de tren (sistema + personalizados, excluyendo ocultos)
     * @param {Object} systemModels - Modelos del sistema
     * @returns {Object} Todos los modelos visibles
     */
    getAllTrainModels(systemModels = {}) {
        const userModels = this.getUserTrainModels();
        const hiddenModels = this.getHiddenSystemModels();

        // Filtrar modelos del sistema que están ocultos
        const visibleSystemModels = {};
        for (const [id, model] of Object.entries(systemModels)) {
            if (!hiddenModels.includes(id)) {
                visibleSystemModels[id] = model;
            }
        }

        // Un modelo personalizado incompleto dejaba la app en blanco en cada
        // arranque: no se ofrece, pero sigue en el gestor para poder borrarlo.
        // Los del sistema tienen prioridad si coincide el id.
        const usableUserModels = {};
        for (const [id, model] of Object.entries(userModels)) {
            if (id in systemModels) continue;
            if (window.ConfigValidator.isUsableTrainModel(model)) {
                usableUserModels[id] = model;
            } else {
                console.warn(`Modelo personalizado "${id}" incompleto: se ignora`);
            }
        }

        return {
            ...visibleSystemModels,
            ...usableUserModels
        };
    },

    /**
     * Obtiene solo los modelos personalizados
     * @returns {Object} Modelos personalizados
     */
    getUserTrainModels() {
        try {
            const data = localStorage.getItem(this.STORAGE_KEYS.USER_TRAIN_MODELS);
            return data ? JSON.parse(data) : {};
        } catch (e) {
            console.error('Error cargando modelos personalizados:', e);
            return {};
        }
    },

    /**
     * Obtiene modelos del sistema (excluye personalizados y ocultos)
     * @param {Object} allModels - Todos los modelos disponibles
     * @returns {Array} Array de modelos del sistema
     */
    getSystemTrainModels(allModels = {}) {
        const userModels = this.getUserTrainModels();
        const userModelIds = Object.keys(userModels);
        const hiddenModels = this.getHiddenSystemModels();

        return Object.entries(allModels)
            .filter(([id]) => !userModelIds.includes(id) && !hiddenModels.includes(id))
            .map(([id, model]) => ({ id, ...model }));
    },

    /**
     * Obtiene modelos personalizados como array
     * @returns {Array} Array de modelos personalizados
     */
    getCustomTrainModels() {
        const userModels = this.getUserTrainModels();
        return Object.entries(userModels)
            .map(([id, model]) => ({ id, ...model }));
    },

    /**
     * Obtiene un modelo personalizado por ID
     * @param {string} modelId - ID del modelo
     * @returns {Object|null} Modelo o null
     */
    getCustomTrainModelById(modelId) {
        const userModels = this.getUserTrainModels();
        return userModels[modelId] ? { id: modelId, ...userModels[modelId] } : null;
    },

    /**
     * Obtiene un modelo de tren específico
     * @param {string} modelId - ID del modelo
     * @param {Object} systemModels - Modelos del sistema
     * @returns {Object|null} Modelo encontrado o null
     */
    getTrainModel(modelId, systemModels = {}) {
        const allModels = this.getAllTrainModels(systemModels);
        return allModels[modelId] || null;
    },

    /**
     * Guarda un modelo de tren personalizado
     * @param {Object} trainModel - Modelo a guardar
     * @returns {Object} { success: boolean, error?: string }
     */
    saveCustomTrainModel(trainModel) {
        try {
            // Validar modelo
            const existingModels = this.getUserTrainModels();
            const existingIds = Object.keys(existingModels);

            // Si es edición, remover el ID actual de la validación
            const idsToCheck = trainModel._isEdit
                ? existingIds.filter(id => id !== trainModel.id)
                : existingIds;

            const validation = window.ConfigValidator.validateTrainModel(
                trainModel,
                idsToCheck
            );

            if (!validation.valid) {
                return {
                    success: false,
                    error: validation.errors.join(', ')
                };
            }

            // Agregar metadata (excluir flag interno _isEdit)
            const { _isEdit, ...modelData } = trainModel;
            const modelToSave = {
                ...modelData,
                custom: true,
                createdAt: trainModel.createdAt || new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };

            // Guardar
            existingModels[trainModel.id] = modelToSave;
            localStorage.setItem(
                this.STORAGE_KEYS.USER_TRAIN_MODELS,
                JSON.stringify(existingModels)
            );

            console.log(`✅ Modelo "${trainModel.name}" guardado correctamente`);

            return { success: true };
        } catch (e) {
            console.error('Error guardando modelo:', e);
            return {
                success: false,
                error: e.message
            };
        }
    },

    /**
     * Elimina un modelo de tren personalizado
     * @param {string} modelId - ID del modelo a eliminar
     * @returns {Object} { success: boolean, error?: string }
     */
    deleteCustomTrainModel(modelId) {
        try {
            // Solo se busca entre los personalizados: los del sistema no se tocan
            const models = this.getUserTrainModels();

            if (!models[modelId]) {
                return {
                    success: false,
                    error: 'Modelo no encontrado'
                };
            }

            delete models[modelId];
            localStorage.setItem(
                this.STORAGE_KEYS.USER_TRAIN_MODELS,
                JSON.stringify(models)
            );

            console.log(`✅ Modelo "${modelId}" eliminado correctamente`);

            return { success: true };
        } catch (e) {
            console.error('Error eliminando modelo:', e);
            return {
                success: false,
                error: e.message
            };
        }
    },

    /**
     * Duplica un modelo existente
     * @param {string} modelId - ID del modelo a duplicar
     * @param {Object} systemModels - Modelos del sistema
     * @returns {Object} { success: boolean, newModel?: Object, error?: string }
     */
    duplicateTrainModel(modelId, systemModels = {}) {
        try {
            const original = this.getTrainModel(modelId, systemModels);

            if (!original) {
                return {
                    success: false,
                    error: 'Modelo no encontrado'
                };
            }

            // Crear copia con nuevo ID
            const existingIds = Object.keys(this.getUserTrainModels());
            const newId = window.IdGenerator.generateUniqueId('train', existingIds);

            const duplicate = {
                ...JSON.parse(JSON.stringify(original)), // Deep clone
                id: newId,
                name: `${original.name} (Copia)`,
                custom: true,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };

            // Guardar
            const result = this.saveCustomTrainModel(duplicate);

            if (result.success) {
                return {
                    success: true,
                    newModel: duplicate
                };
            } else {
                return result;
            }
        } catch (e) {
            console.error('Error duplicando modelo:', e);
            return {
                success: false,
                error: e.message
            };
        }
    },

    // ========================================================================
    // RUTAS
    // ========================================================================

    /**
     * Obtiene todas las rutas (sistema + personalizadas, excluyendo ocultas)
     * @param {Object} systemRoutes - Rutas del sistema
     * @returns {Object} Todas las rutas visibles
     */
    getAllRoutes(systemRoutes = {}) {
        const userRoutes = this.getUserRoutes();
        const hiddenRoutes = this.getHiddenSystemRoutes();

        // Filtrar rutas del sistema que están ocultas
        const visibleSystemRoutes = {};
        for (const [trainNumber, route] of Object.entries(systemRoutes)) {
            if (!hiddenRoutes.includes(trainNumber)) {
                visibleSystemRoutes[trainNumber] = route;
            }
        }

        return {
            ...visibleSystemRoutes,
            ...userRoutes
        };
    },

    /**
     * Obtiene solo las rutas personalizadas
     * @returns {Object} Rutas personalizadas
     */
    getUserRoutes() {
        try {
            const data = localStorage.getItem(this.STORAGE_KEYS.USER_ROUTES);
            return data ? JSON.parse(data) : {};
        } catch (e) {
            console.error('Error cargando rutas personalizadas:', e);
            return {};
        }
    },

    /**
     * Obtiene rutas del sistema (excluye personalizadas y ocultas)
     * @param {Object} allRoutes - Todas las rutas disponibles
     * @returns {Array} Array de rutas del sistema
     */
    getSystemRoutes(allRoutes = {}) {
        const userRoutes = this.getUserRoutes();
        const userRouteNumbers = Object.keys(userRoutes);
        const hiddenRoutes = this.getHiddenSystemRoutes();

        return Object.entries(allRoutes)
            .filter(([trainNumber]) => !userRouteNumbers.includes(trainNumber) && !hiddenRoutes.includes(trainNumber))
            .map(([trainNumber, data]) => {
                // Si data es un array (formato antiguo), convertir a objeto
                if (Array.isArray(data)) {
                    return {
                        trainNumber,
                        stops: data,
                        destination: data[data.length - 1]
                    };
                }
                // Si es un objeto, retornar tal cual
                return { trainNumber, ...data };
            });
    },

    /**
     * Obtiene rutas personalizadas como array
     * @returns {Array} Array de rutas personalizadas
     */
    getCustomRoutes() {
        const userRoutes = this.getUserRoutes();
        return Object.entries(userRoutes)
            .map(([trainNumber, route]) => ({ trainNumber, ...route }));
    },

    /**
     * Obtiene una ruta personalizada por número
     * @param {string} trainNumber - Número de tren
     * @returns {Object|null} Ruta o null
     */
    getCustomRouteByNumber(trainNumber) {
        const userRoutes = this.getUserRoutes();
        return userRoutes[trainNumber] ? { trainNumber, ...userRoutes[trainNumber] } : null;
    },

    /**
     * Obtiene una ruta específica
     * @param {string} trainNumber - Número de tren
     * @param {Object} systemRoutes - Rutas del sistema
     * @returns {Array|null} Paradas de la ruta o null
     */
    getRoute(trainNumber, systemRoutes = {}) {
        const allRoutes = this.getAllRoutes(systemRoutes);
        return allRoutes[trainNumber] || null;
    },

    /**
     * Nombre visible de una parada. Las estaciones añadidas desde el catálogo
     * de ADIF se guardan en la ruta con su código.
     * @param {string} stopId - Nombre o código ADIF
     * @param {Object} [route] - Ruta que la contiene
     * @param {Object} [stations] - Catálogo de estaciones ADIF
     * @returns {string}
     */
    resolveStopName(stopId, route = null, stations = window.adifStations) {
        return route?.adifStopsMetadata?.[stopId]?.name || stations?.[stopId]?.name || stopId;
    },

    /**
     * Guarda una ruta personalizada
     * @param {Object} route - Ruta a guardar { trainNumber, stops, destination }
     * @returns {Object} { success: boolean, error?: string }
     */
    saveCustomRoute(route) {
        try {
            // Validar ruta
            const existingRoutes = this.getUserRoutes();
            const existingNumbers = Object.keys(existingRoutes);

            // Si es edición, remover el número actual de la validación
            const numbersToCheck = route._isEdit
                ? existingNumbers.filter(num => num !== route.trainNumber)
                : existingNumbers;

            const validation = window.ConfigValidator.validateRoute(
                route,
                numbersToCheck
            );

            if (!validation.valid) {
                return {
                    success: false,
                    error: validation.errors.join(', ')
                };
            }

            // Agregar metadata
            const routeToSave = {
                trainNumber: route.trainNumber,
                stops: route.stops,
                destination: route.destination,
                custom: true,
                createdAt: route.createdAt || new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };

            // Si tiene metadata de estaciones ADIF, guardarla también
            if (route.adifStopsMetadata) {
                routeToSave.adifStopsMetadata = route.adifStopsMetadata;
            }

            // Guardar
            existingRoutes[route.trainNumber] = routeToSave;
            localStorage.setItem(
                this.STORAGE_KEYS.USER_ROUTES,
                JSON.stringify(existingRoutes)
            );

            console.log(`✅ Ruta "${route.trainNumber}" guardada correctamente`);

            return { success: true };
        } catch (e) {
            console.error('Error guardando ruta:', e);
            return {
                success: false,
                error: e.message
            };
        }
    },

    /**
     * Elimina una ruta personalizada
     * @param {string} trainNumber - Número de tren
     * @returns {Object} { success: boolean, error?: string }
     */
    deleteCustomRoute(trainNumber) {
        try {
            // Solo se busca entre las personalizadas: las del sistema no se tocan
            const routes = this.getUserRoutes();

            if (!routes[trainNumber]) {
                return {
                    success: false,
                    error: 'Ruta no encontrada'
                };
            }

            delete routes[trainNumber];
            localStorage.setItem(
                this.STORAGE_KEYS.USER_ROUTES,
                JSON.stringify(routes)
            );

            console.log(`✅ Ruta "${trainNumber}" eliminada correctamente`);

            return { success: true };
        } catch (e) {
            console.error('Error eliminando ruta:', e);
            return {
                success: false,
                error: e.message
            };
        }
    },

    // ========================================================================
    // PARADAS
    // ========================================================================

    /**
     * Obtiene todas las paradas (sistema + personalizadas)
     * @param {Array} systemStops - Paradas del sistema
     * @returns {Array} Todas las paradas
     */
    getAllStops(systemStops = []) {
        const userStops = this.getUserStops();
        return [...systemStops, ...userStops];
    },

    /**
     * Obtiene solo las paradas personalizadas
     * @returns {Array} Paradas personalizadas
     */
    getUserStops() {
        try {
            const data = localStorage.getItem(this.STORAGE_KEYS.USER_STOPS);
            return data ? JSON.parse(data) : [];
        } catch (e) {
            console.error('Error cargando paradas personalizadas:', e);
            return [];
        }
    },

    /**
     * Guarda una parada personalizada
     * @param {Object} stop - Parada a guardar { full, abbr }
     * @returns {Object} { success: boolean, error?: string }
     */
    saveCustomStop(stop) {
        try {
            // Validar parada
            const existingStops = this.getUserStops();
            const existingAbbrs = existingStops.map(s => s.abbr);

            const validation = window.ConfigValidator.validateStop(stop, existingAbbrs);

            if (!validation.valid) {
                return {
                    success: false,
                    error: validation.errors.join(', ')
                };
            }

            // Agregar parada
            const stopToSave = {
                full: stop.full.trim(),
                abbr: stop.abbr.trim().toUpperCase(),
                custom: true
            };

            existingStops.push(stopToSave);
            localStorage.setItem(
                this.STORAGE_KEYS.USER_STOPS,
                JSON.stringify(existingStops)
            );

            console.log(`✅ Parada "${stop.full}" guardada correctamente`);

            return { success: true };
        } catch (e) {
            console.error('Error guardando parada:', e);
            return {
                success: false,
                error: e.message
            };
        }
    },

    /**
     * Elimina una parada personalizada
     * @param {string} abbr - Abreviatura de la parada
     * @returns {Object} { success: boolean, error?: string }
     */
    deleteCustomStop(abbr) {
        try {
            const stops = this.getUserStops();
            const index = stops.findIndex(s => s.abbr === abbr && s.custom);

            if (index === -1) {
                return {
                    success: false,
                    error: 'Parada no encontrada o no es personalizada'
                };
            }

            stops.splice(index, 1);
            localStorage.setItem(
                this.STORAGE_KEYS.USER_STOPS,
                JSON.stringify(stops)
            );

            console.log(`✅ Parada "${abbr}" eliminada correctamente`);

            return { success: true };
        } catch (e) {
            console.error('Error eliminando parada:', e);
            return {
                success: false,
                error: e.message
            };
        }
    },

    // ========================================================================
    // GESTIÓN DE ELEMENTOS OCULTOS DEL SISTEMA
    // ========================================================================

    /**
     * Obtiene la lista de modelos del sistema ocultos
     * @returns {Array} Array de IDs de modelos ocultos
     */
    getHiddenSystemModels() {
        try {
            const data = localStorage.getItem(this.STORAGE_KEYS.HIDDEN_SYSTEM_MODELS);
            return data ? JSON.parse(data) : [];
        } catch (e) {
            console.error('Error cargando modelos ocultos:', e);
            return [];
        }
    },

    /**
     * Obtiene la lista de rutas del sistema ocultas
     * @returns {Array} Array de números de tren ocultos
     */
    getHiddenSystemRoutes() {
        try {
            const data = localStorage.getItem(this.STORAGE_KEYS.HIDDEN_SYSTEM_ROUTES);
            return data ? JSON.parse(data) : [];
        } catch (e) {
            console.error('Error cargando rutas ocultas:', e);
            return [];
        }
    },

    /**
     * Obtiene todos los modelos sin filtrar (incluyendo ocultos)
     * SOLO para uso en la UI de restauración
     * @param {Object} systemModels - Modelos del sistema
     * @returns {Object} Todos los modelos sin filtrar
     */
    getAllTrainModelsUnfiltered(systemModels = {}) {
        const userModels = this.getUserTrainModels();
        return {
            ...systemModels,
            ...userModels
        };
    },

    /**
     * Obtiene todas las rutas sin filtrar (incluyendo ocultas)
     * SOLO para uso en la UI de restauración
     * @param {Object} systemRoutes - Rutas del sistema
     * @returns {Object} Todas las rutas sin filtrar
     */
    getAllRoutesUnfiltered(systemRoutes = {}) {
        const userRoutes = this.getUserRoutes();
        return {
            ...systemRoutes,
            ...userRoutes
        };
    },

    /**
     * Oculta un modelo del sistema
     * @param {string} modelId - ID del modelo a ocultar
     * @returns {Object} { success: boolean, error?: string }
     */
    hideSystemTrainModel(modelId) {
        try {
            if (window.IdGenerator.isCustomId(modelId)) {
                return {
                    success: false,
                    error: 'Solo se pueden ocultar modelos del sistema'
                };
            }

            const hiddenModels = this.getHiddenSystemModels();

            if (hiddenModels.includes(modelId)) {
                return {
                    success: false,
                    error: 'El modelo ya está oculto'
                };
            }

            hiddenModels.push(modelId);
            localStorage.setItem(
                this.STORAGE_KEYS.HIDDEN_SYSTEM_MODELS,
                JSON.stringify(hiddenModels)
            );

            console.log(`✅ Modelo "${modelId}" ocultado correctamente`);

            return { success: true };
        } catch (e) {
            console.error('Error ocultando modelo:', e);
            return {
                success: false,
                error: e.message
            };
        }
    },

    /**
     * Oculta una ruta del sistema
     * @param {string} trainNumber - Número de tren a ocultar
     * @returns {Object} { success: boolean, error?: string }
     */
    hideSystemRoute(trainNumber) {
        try {
            if (this.getUserRoutes()[trainNumber]) {
                return {
                    success: false,
                    error: 'Solo se pueden ocultar rutas del sistema'
                };
            }

            const hiddenRoutes = this.getHiddenSystemRoutes();

            if (hiddenRoutes.includes(trainNumber)) {
                return {
                    success: false,
                    error: 'La ruta ya está oculta'
                };
            }

            hiddenRoutes.push(trainNumber);
            localStorage.setItem(
                this.STORAGE_KEYS.HIDDEN_SYSTEM_ROUTES,
                JSON.stringify(hiddenRoutes)
            );

            console.log(`✅ Ruta "${trainNumber}" ocultada correctamente`);

            return { success: true };
        } catch (e) {
            console.error('Error ocultando ruta:', e);
            return {
                success: false,
                error: e.message
            };
        }
    },

    /**
     * Muestra un modelo del sistema previamente oculto
     * @param {string} modelId - ID del modelo a mostrar
     * @returns {Object} { success: boolean, error?: string }
     */
    showSystemTrainModel(modelId) {
        try {
            const hiddenModels = this.getHiddenSystemModels();
            const index = hiddenModels.indexOf(modelId);

            if (index === -1) {
                return {
                    success: false,
                    error: 'El modelo no está oculto'
                };
            }

            hiddenModels.splice(index, 1);
            localStorage.setItem(
                this.STORAGE_KEYS.HIDDEN_SYSTEM_MODELS,
                JSON.stringify(hiddenModels)
            );

            console.log(`✅ Modelo "${modelId}" visible nuevamente`);

            return { success: true };
        } catch (e) {
            console.error('Error mostrando modelo:', e);
            return {
                success: false,
                error: e.message
            };
        }
    },

    /**
     * Muestra una ruta del sistema previamente oculta
     * @param {string} trainNumber - Número de tren a mostrar
     * @returns {Object} { success: boolean, error?: string }
     */
    showSystemRoute(trainNumber) {
        try {
            const hiddenRoutes = this.getHiddenSystemRoutes();
            const index = hiddenRoutes.indexOf(trainNumber);

            if (index === -1) {
                return {
                    success: false,
                    error: 'La ruta no está oculta'
                };
            }

            hiddenRoutes.splice(index, 1);
            localStorage.setItem(
                this.STORAGE_KEYS.HIDDEN_SYSTEM_ROUTES,
                JSON.stringify(hiddenRoutes)
            );

            console.log(`✅ Ruta "${trainNumber}" visible nuevamente`);

            return { success: true };
        } catch (e) {
            console.error('Error mostrando ruta:', e);
            return {
                success: false,
                error: e.message
            };
        }
    },

    // ========================================================================
    // EXPORTACIÓN / IMPORTACIÓN
    // ========================================================================

    /**
     * Exporta todas las configuraciones personalizadas
     * @returns {Object} Configuración completa
     */
    exportConfiguration() {
        return {
            version: this.CURRENT_VERSION,
            type: 'train-config-export',
            timestamp: new Date().toISOString(),
            data: {
                trainModels: Object.values(this.getUserTrainModels()),
                routes: Object.values(this.getUserRoutes()),
                stops: this.getUserStops()
            }
        };
    },

    /**
     * Ejecuta un validador sobre datos ajenos sin que un tipo inesperado lo rompa
     * @returns {Array<string>} Errores encontrados (vacío si es válido)
     */
    _validateSafely(validator, value) {
        try {
            return validator(value, []).errors;
        } catch (e) {
            return ['formato no válido'];
        }
    },

    /**
     * Comprueba un modelo importado y lo deja listo para guardar
     * @returns {{model?: Object, error?: string}}
     */
    _prepareImportedModel(raw, existingIds) {
        const name = raw && typeof raw.name === 'string' ? raw.name.slice(0, 50) : 'sin nombre';
        const errors = this._validateSafely(window.ConfigValidator.validateTrainModel, raw);
        if (!errors.length && !window.ConfigValidator.hasSafeIds(raw)) {
            errors.push('contiene identificadores no válidos');
        }
        if (errors.length) return { error: `Modelo "${name}": ${errors[0]}` };

        // Un id ajeno al formato de la app (p. ej. "470") taparía al modelo del
        // sistema y no se podría borrar: se le asigna uno nuevo
        const id = /^(train|custom)_\w+$/.test(raw.id)
            ? raw.id
            : window.IdGenerator.generateUniqueId('train', existingIds);

        return {
            model: { ...raw, id, custom: true, importedAt: new Date().toISOString() }
        };
    },

    /**
     * Comprueba una ruta importada y la deja lista para guardar
     * @returns {{route?: Object, error?: string}}
     */
    _prepareImportedRoute(raw) {
        const number = String(raw?.trainNumber ?? '').slice(0, 20);
        const errors = this._validateSafely(window.ConfigValidator.validateRoute, raw);
        if (!errors.length && !/^[\w-]{1,20}$/.test(String(raw.trainNumber))) {
            errors.push('número de tren no válido');
        }
        if (errors.length) return { error: `Trayecto "${number}": ${errors[0]}` };

        return {
            route: { ...raw, trainNumber: number, custom: true, importedAt: new Date().toISOString() }
        };
    },

    /**
     * Importa configuraciones desde un archivo
     * @param {Object} config - Configuración a importar
     * @param {boolean} merge - Si true, fusiona con existentes; si false, reemplaza
     * @returns {Object} { success: boolean, imported: Object, skipped: Array<string>, error?: string }
     */
    importConfiguration(config, merge = true) {
        try {
            // Validar configuración
            const validation = window.ConfigValidator.validateExportedConfig(config);

            if (!validation.valid) {
                return {
                    success: false,
                    error: validation.errors.join(', ')
                };
            }

            const imported = {
                trainModels: 0,
                routes: 0,
                stops: 0
            };
            // Elementos descartados, con el motivo, para avisar al usuario
            const skipped = [];

            // Importar modelos de tren
            if (config.data.trainModels) {
                const existingModels = merge ? this.getUserTrainModels() : {};

                config.data.trainModels.forEach(raw => {
                    const { model, error } = this._prepareImportedModel(raw, Object.keys(existingModels));
                    if (error) {
                        skipped.push(error);
                        return;
                    }
                    existingModels[model.id] = model;
                    imported.trainModels++;
                });

                localStorage.setItem(
                    this.STORAGE_KEYS.USER_TRAIN_MODELS,
                    JSON.stringify(existingModels)
                );
            }

            // Importar rutas
            if (config.data.routes) {
                const existingRoutes = merge ? this.getUserRoutes() : {};

                config.data.routes.forEach(raw => {
                    const { route, error } = this._prepareImportedRoute(raw);
                    if (error) {
                        skipped.push(error);
                        return;
                    }
                    existingRoutes[route.trainNumber] = route;
                    imported.routes++;
                });

                localStorage.setItem(
                    this.STORAGE_KEYS.USER_ROUTES,
                    JSON.stringify(existingRoutes)
                );
            }

            // Importar paradas
            if (config.data.stops) {
                const existingStops = merge ? this.getUserStops() : [];

                config.data.stops.forEach(raw => {
                    const errors = this._validateSafely(window.ConfigValidator.validateStop, raw);
                    if (errors.length) {
                        skipped.push(`Parada: ${errors[0]}`);
                        return;
                    }
                    // Evitar duplicados por abreviatura
                    if (!existingStops.find(s => s.abbr === raw.abbr)) {
                        existingStops.push({ full: raw.full, abbr: raw.abbr, custom: true });
                        imported.stops++;
                    }
                });

                localStorage.setItem(
                    this.STORAGE_KEYS.USER_STOPS,
                    JSON.stringify(existingStops)
                );
            }

            const total = imported.trainModels + imported.routes + imported.stops;
            if (total === 0 && skipped.length) {
                return { success: false, error: skipped.join('\n') };
            }

            console.log(`✅ Configuración importada: ${imported.trainModels} modelos, ${imported.routes} rutas, ${imported.stops} paradas`);

            return {
                success: true,
                imported,
                skipped
            };
        } catch (e) {
            console.error('Error importando configuración:', e);
            return {
                success: false,
                error: e.message
            };
        }
    },

    /**
     * Borra todas las configuraciones personalizadas
     * @returns {Object} { success: boolean, error?: string }
     */
    clearAllCustomConfigurations() {
        try {
            localStorage.setItem(this.STORAGE_KEYS.USER_TRAIN_MODELS, JSON.stringify({}));
            localStorage.setItem(this.STORAGE_KEYS.USER_ROUTES, JSON.stringify({}));
            localStorage.setItem(this.STORAGE_KEYS.USER_STOPS, JSON.stringify([]));

            console.log('✅ Todas las configuraciones personalizadas han sido borradas');

            return { success: true };
        } catch (e) {
            console.error('Error borrando configuraciones:', e);
            return {
                success: false,
                error: e.message
            };
        }
    },

    // ========================================================================
    // PERSISTENCIA DE ESTADO DE SESIÓN (absorbido de StorageService)
    // ========================================================================

    _backupTimer: null,
    _MAX_BACKUPS: 20,
    _BACKUP_INTERVAL: 5 * 60 * 1000,

    /**
     * Carga el estado de sesión guardado en localStorage y lo aplica sobre window.state
     */
    loadData() {
        const savedTrain = localStorage.getItem('selectedTrain');
        if (savedTrain && window.trainModels && window.trainModels[savedTrain]) {
            window.state.selectedTrain = savedTrain;
        }

        const saved = localStorage.getItem(`train${window.state.selectedTrain}Data`);
        if (saved) {
            try { window.state.seatData = JSON.parse(saved); } catch (e) { console.error('Error loading data'); }
        }

        const savedDirection = localStorage.getItem(`train${window.state.selectedTrain}Direction`);
        if (savedDirection) {
            try { window.state.trainDirection = JSON.parse(savedDirection); } catch (e) { console.error('Error loading direction'); }
        }

        const currentTrain = window.trainModels && window.trainModels[window.state.selectedTrain];
        if (currentTrain && currentTrain.coaches) {
            currentTrain.coaches.forEach(coach => {
                if (!window.state.trainDirection[coach.id]) {
                    window.state.trainDirection[coach.id] = 'up';
                }
            });
        }

        const savedDarkMode = localStorage.getItem('darkMode');
        if (savedDarkMode) window.state.darkMode = savedDarkMode === 'true';

        window.state.rotateSeats = localStorage.getItem('rotateSeats') === 'true';
        window.state.headerCollapsed = localStorage.getItem('headerCollapsed') === 'true';

        const savedTrainNumber = localStorage.getItem(`train${window.state.selectedTrain}Number`);
        if (savedTrainNumber) window.state.trainNumber = savedTrainNumber;

        const savedCurrentStop = localStorage.getItem(`train${window.state.selectedTrain}CurrentStop`);
        if (savedCurrentStop) window.state.currentStop = savedCurrentStop;

        // Paradas importantes: son una propiedad de la parada en si, no del tren ni
        // del servicio, asi que viven en una clave global y sobreviven a los borrados.
        this.migrateImportantStops();

        const savedImportantStop = localStorage.getItem('importantStop');
        if (savedImportantStop) window.state.importantStop = savedImportantStop;

        const savedImportantStop2 = localStorage.getItem('importantStop2');
        if (savedImportantStop2) window.state.importantStop2 = savedImportantStop2;

        const savedServiceNotes = localStorage.getItem(`train${window.state.selectedTrain}ServiceNotes`);
        if (savedServiceNotes) window.state.serviceNotes = savedServiceNotes;

        const savedIncidents = localStorage.getItem(`train${window.state.selectedTrain}Incidents`);
        if (savedIncidents) {
            try { window.state.incidents = JSON.parse(savedIncidents); } catch (e) { console.error('Error loading incidents'); }
        }

        // Series con variantes (470, 464…). Versiones anteriores las guardaban
        // también como train<serie>Variants: se lee como respaldo.
        const tv = window.state.selectedTrain;
        if (window.trainHasVariants && window.trainHasVariants(tv)) {
            const savedVariants = localStorage.getItem(`coach${tv}Variants`) || localStorage.getItem(`train${tv}Variants`);
            if (savedVariants) {
                try { window.setCoachVariants(tv, JSON.parse(savedVariants)); } catch (e) { console.error(`Error loading ${tv} variants`); }
            }
            // Datos guardados antes de que la serie tuviera variantes
            if (window.migrateSeatKeysToVariants(tv)) {
                localStorage.setItem(`train${tv}Data`, JSON.stringify(window.state.seatData));
            }
        }

        const savedCoachNotes = localStorage.getItem(`train${window.state.selectedTrain}CoachNotes`);
        if (savedCoachNotes) {
            try { window.state.coachNotes = JSON.parse(savedCoachNotes); } catch (e) { console.error('Error loading coach notes'); }
        }

        // Portapapeles del copiado rápido: sin esto se perdía en cada
        // recarga, y al reactivar el pill el toque en un asiento abría el
        // modal de paradas en lugar de copiar.
        const savedCopied = localStorage.getItem(`train${window.state.selectedTrain}LastCopied`);
        if (savedCopied) {
            try {
                window.state.lastCopiedSeatData = JSON.parse(savedCopied);
            } catch (e) {
                console.error('Error loading copied seat data');
            }
        }
    },

    /**
     * Guarda un valor, o borra la clave si no hay nada que guardar
     */
    _setOrRemove(key, value) {
        if (value) localStorage.setItem(key, value);
        else localStorage.removeItem(key);
    },

    /**
     * Avisa de que no se ha podido guardar (normalmente, almacenamiento lleno).
     * Como mucho una vez cada 10 s: se guarda en cada pulsación de tecla.
     */
    _notifySaveError(error) {
        console.error('Error al guardar los datos:', error);
        const now = Date.now();
        if (now - (this._lastSaveErrorNotice || 0) < 10000) return;
        this._lastSaveErrorNotice = now;
        window.showToast?.('⚠️ No se ha podido guardar: almacenamiento lleno. Borra los backups automáticos (menú ⋮) o exporta el turno.', 6000);
    },

    /**
     * Persiste el estado de sesión actual en localStorage
     * @returns {boolean} false si no se ha podido guardar
     */
    saveData() {
        try {
            this._writeSessionData();
            return true;
        } catch (e) {
            this._notifySaveError(e);
            return false;
        }
    },

    _writeSessionData() {
        const t = window.state.selectedTrain;
        localStorage.setItem('selectedTrain', t);
        localStorage.setItem(`train${t}Data`, JSON.stringify(window.state.seatData));
        localStorage.setItem(`train${t}Direction`, JSON.stringify(window.state.trainDirection));
        localStorage.setItem('darkMode', window.state.darkMode);

        // Sin valor hay que borrar la clave: si no, el dato antiguo reaparece al recargar
        this._setOrRemove(`train${t}Number`, window.state.trainNumber);
        this._setOrRemove(`train${t}CurrentStop`, window.state.currentStop);
        this._setOrRemove('importantStop', window.state.importantStop);
        this._setOrRemove('importantStop2', window.state.importantStop2);

        if (window.state.serviceNotes !== undefined) {
            localStorage.setItem(`train${t}ServiceNotes`, window.state.serviceNotes);
        }

        if (window.state.incidents) {
            localStorage.setItem(`train${t}Incidents`, JSON.stringify(window.state.incidents));
        }

        if (window.trainHasVariants && window.trainHasVariants(t)) {
            localStorage.setItem(`coach${t}Variants`, JSON.stringify(window.getCoachVariants(t)));
        }

        localStorage.setItem(`train${t}CoachNotes`, JSON.stringify(window.state.coachNotes || {}));

        // Portapapeles del copiado rápido. Se guarda por tren porque se
        // descarta al cambiar de servicio: copiar una parada del tren
        // anterior sería un error difícil de detectar.
        if (window.state.lastCopiedSeatData) {
            localStorage.setItem(
                `train${t}LastCopied`,
                JSON.stringify(window.state.lastCopiedSeatData)
            );
        } else {
            localStorage.removeItem(`train${t}LastCopied`);
        }
    },

    saveAutoBackup() {
        const t = window.state.selectedTrain;
        const backupData = {
            ...window.TurnData.build(),
            // Siempre presente: distingue los backups sin notas de los antiguos, que no las guardaban
            coachNotes: window.state.coachNotes || {},
            timestamp: new Date().toISOString()
        };

        const key = `autoBackups_${t}`;
        let backups = [];
        try {
            const saved = localStorage.getItem(key);
            if (saved) backups = JSON.parse(saved);
        } catch (e) { console.error('Error loading backups'); }

        backups.push(backupData);
        if (backups.length > this._MAX_BACKUPS) backups = backups.slice(-this._MAX_BACKUPS);

        try {
            localStorage.setItem(key, JSON.stringify(backups));
        } catch (e) { console.error('Error saving backup:', e); }
    },

    startAutoBackup() {
        if (this._backupTimer) clearInterval(this._backupTimer);
        this.saveAutoBackup();
        this._backupTimer = setInterval(() => this.saveAutoBackup(), this._BACKUP_INTERVAL);
    },

    getAutoBackups() {
        const key = `autoBackups_${window.state.selectedTrain}`;
        try {
            const saved = localStorage.getItem(key);
            return saved ? JSON.parse(saved) : [];
        } catch (e) {
            console.error('Error al cargar backups', e);
            return [];
        }
    },

    restoreFromBackup(backup) {
        const turn = window.TurnData.sanitize({ trainModel: window.state.selectedTrain, ...backup });
        // Los backups antiguos no incluían las notas por coche: conservar las actuales
        if (!backup.coachNotes) turn.coachNotes = window.state.coachNotes || {};
        window.TurnData.apply(turn, { undoLabel: 'Restaurar backup' });
    },

    clearAllAutoBackups() {
        try {
            localStorage.removeItem(`autoBackups_${window.state.selectedTrain}`);
        } catch (e) { console.warn('Error al borrar backups', e); }
    },

    saveTrainDirection() {
        try {
            localStorage.setItem(`train${window.state.selectedTrain}Direction`, JSON.stringify(window.state.trainDirection));
        } catch (e) { console.warn('Error al guardar dirección', e); }
    },

    saveDarkMode() {
        try { localStorage.setItem('darkMode', window.state.darkMode); } catch (e) { console.warn('Error al guardar darkMode', e); }
    },

    saveSeatRotation() {
        try { localStorage.setItem('rotateSeats', window.state.rotateSeats); } catch (e) { console.warn('Error al guardar rotación', e); }
    },

    saveTrainNumber() {
        try {
            this._setOrRemove(`train${window.state.selectedTrain}Number`, window.state.trainNumber);
        } catch (e) { console.warn('Error al guardar número de tren', e); }
    },

    saveCurrentStop() {
        try {
            this._setOrRemove(`train${window.state.selectedTrain}CurrentStop`, window.state.currentStop);
        } catch (e) { console.warn('Error al guardar parada actual', e); }
    },

    saveCoachVariants(t = window.state.selectedTrain) {
        try {
            localStorage.setItem(`coach${t}Variants`, JSON.stringify(window.getCoachVariants(t)));
        } catch (e) { console.warn(`Error al guardar variantes ${t}`, e); }
    },

    saveHeaderCollapsed() {
        try { localStorage.setItem('headerCollapsed', window.state.headerCollapsed); } catch (e) { console.warn('Error al guardar header', e); }
    },

    /**
     * Migra las paradas importantes del formato antiguo (una por modelo de tren)
     * al global. La importancia de una parada no depende del tren que la recorra,
     * así que no debe perderse al cambiar de plantilla ni al empezar un servicio.
     */
    migrateImportantStops() {
        try {
            if (localStorage.getItem('importantStop') || localStorage.getItem('importantStop2')) return;

            const claves = Object.keys(localStorage)
                .filter(k => /^train.+ImportantStop2?$/.test(k));
            if (!claves.length) return;

            const uno = claves.find(k => k.endsWith('ImportantStop'));
            const dos = claves.find(k => k.endsWith('ImportantStop2'));
            if (uno) localStorage.setItem('importantStop', localStorage.getItem(uno));
            if (dos) localStorage.setItem('importantStop2', localStorage.getItem(dos));

            claves.forEach(k => localStorage.removeItem(k));
        } catch (e) { console.warn('Error al migrar paradas importantes', e); }
    },

    /**
     * Borra todos los datos de sesión asociados a UN modelo de tren.
     * Las paradas importantes NO se tocan: viven en una clave global.
     * @param {string} t - Id del modelo (463, 470…)
     */
    clearTrainData(t) {
        if (!t) return;
        try {
            localStorage.removeItem(`train${t}Data`);
            localStorage.removeItem(`train${t}Direction`);
            localStorage.removeItem(`train${t}Notes`);
            localStorage.removeItem(`train${t}Incidents`);
            localStorage.removeItem(`train${t}CopiedData`);
            localStorage.removeItem(`train${t}LastCopied`);
            localStorage.removeItem(`train${t}CoachNotes`);
            localStorage.removeItem(`train${t}ServiceNotes`);
            localStorage.removeItem(`train${t}Number`);
            localStorage.removeItem(`train${t}CurrentStop`);
            localStorage.removeItem(`autoBackups_${t}`);
        } catch (e) { console.warn('Error al eliminar datos del tren ' + t, e); }
    },

    clearCurrentTrainData() {
        this.clearTrainData(window.state.selectedTrain);
        try {
            localStorage.removeItem('currentStop');
        } catch (e) { console.warn('Error al eliminar parada actual', e); }
    },

    /**
     * Borra los datos de sesión de TODOS los modelos de tren.
     * Un número de tren nuevo es un servicio nuevo: no debe quedar rastro de
     * plantillas trabajadas antes, ni siquiera en modelos que no están activos.
     * El historial de jornada (navereaShiftHistory) NO se toca: se conserva
     * para el resumen y su exportación a PDF.
     */
    clearAllTrainsData() {
        const models = new Set(Object.keys(window.trainModels || {}));

        // Incluir modelos que ya no estén cargados pero conserven datos en localStorage
        try {
            Object.keys(localStorage).forEach(k => {
                const m = k.match(/^train(.+?)(?:Data|Direction|Notes|Incidents|CopiedData|LastCopied|CoachNotes|ServiceNotes|Number|CurrentStop)$/)
                    || k.match(/^autoBackups_(.+)$/);
                if (m && m[1]) models.add(m[1]);
            });
        } catch (e) { console.warn('Error al enumerar datos guardados', e); }

        models.forEach(t => this.clearTrainData(t));

        try {
            localStorage.removeItem('currentStop');
            localStorage.removeItem('trainNumber');
        } catch (e) { console.warn('Error al eliminar datos globales', e); }
    },

    clearSeatsData() {
        const t = window.state.selectedTrain;
        try {
            localStorage.removeItem('currentStop');
            localStorage.removeItem(`train${t}Notes`);
            localStorage.removeItem(`train${t}Incidents`);
            localStorage.removeItem(`train${t}CopiedData`);
            localStorage.removeItem(`autoBackups_${t}`);
        } catch (e) { console.warn('Error al limpiar datos de asientos', e); }
    }
};

// Inicializar al cargar
ConfigurationManager.init();

// Exportar a window
window.ConfigurationManager = ConfigurationManager;

// Aliases globales para compatibilidad con script.js, undo.js, incidents.js, etc.
// Se eliminan cuando AppState absorba la gestión de estado (Candidato 1).
window.saveData         = () => ConfigurationManager.saveData();
window.loadData         = () => ConfigurationManager.loadData();
window.startAutoBackup  = () => ConfigurationManager.startAutoBackup();
window.saveAutoBackup   = () => ConfigurationManager.saveAutoBackup();
window.saveTrainDirection  = () => ConfigurationManager.saveTrainDirection();
window.saveDarkMode        = () => ConfigurationManager.saveDarkMode();
window.saveSeatRotation    = () => ConfigurationManager.saveSeatRotation();
window.saveTrainNumber     = () => ConfigurationManager.saveTrainNumber();
window.saveCurrentStop     = () => ConfigurationManager.saveCurrentStop();
window.saveCoachVariants   = (t) => ConfigurationManager.saveCoachVariants(t);
window.saveHeaderCollapsed = () => ConfigurationManager.saveHeaderCollapsed();
window.clearTrainData        = (t) => ConfigurationManager.clearTrainData(t);
window.clearAllTrainsData    = () => ConfigurationManager.clearAllTrainsData();
window.clearCurrentTrainData = () => ConfigurationManager.clearCurrentTrainData();
window.clearSeatsData        = () => ConfigurationManager.clearSeatsData();
window.getAutoBackups        = () => ConfigurationManager.getAutoBackups();
window.restoreFromBackup     = (b) => ConfigurationManager.restoreFromBackup(b);
window.clearAllAutoBackups   = () => ConfigurationManager.clearAllAutoBackups();
window.saveCustomTrainModel  = (m) => ConfigurationManager.saveCustomTrainModel(m);
window.deleteCustomTrainModel = (id) => ConfigurationManager.deleteCustomTrainModel(id);
window.saveCustomRoute       = (r) => ConfigurationManager.saveCustomRoute(r);
window.deleteCustomRoute     = (n) => ConfigurationManager.deleteCustomRoute(n);
window.saveCustomStop        = (s) => ConfigurationManager.saveCustomStop(s);
window.deleteCustomStop      = (a) => ConfigurationManager.deleteCustomStop(a);
window.exportCustomConfigurations = () => ConfigurationManager.exportConfiguration();
window.importCustomConfigurations = (c, merge) => ConfigurationManager.importConfiguration(c, merge);
