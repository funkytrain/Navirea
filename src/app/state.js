// ============================================================================
// STATE.JS - Estado global, carga de datos y modelos disponibles
// ============================================================================

// Shim de seguridad: si undo.js no cargó, las llamadas a pushUndo no rompen la app
if (typeof pushUndo === 'undefined') { window.pushUndo = () => {}; }
if (typeof clearUndoStack === 'undefined') { window.clearUndoStack = () => {}; }
if (typeof undo === 'undefined') { window.undo = () => {}; }
if (typeof undoIfLast === 'undefined') { window.undoIfLast = () => false; }
if (typeof endUndoGroup === 'undefined') { window.endUndoGroup = () => {}; }

// ============================================
// CARGA DE DATOS DESDE JSON
// ============================================
let trainModels = {};
let stops = [];
let trainNumbers = {};
let trainRoutes = {};
let stationScreens = {};
let adifStations = {};

// Helper para verificar si los datos están cargados
function isDataLoaded() {
    return Object.keys(trainModels).length > 0 &&
           stops.length > 0 &&
           Object.keys(trainNumbers).length > 0;
}

// Función para cargar datos JSON
async function loadJSONData() {
    try {
        // Usar DataLoader que fusiona configuraciones del sistema + custom
        const data = await window.DataLoader.loadAllData();

        trainModels = data.trainModels;
        window.trainModels = trainModels;
        stops = data.stops;
        trainNumbers = data.trainNumbers;
        trainRoutes = data.trainRoutes;
        stationScreens = data.stationScreens;
        adifStations = data.adifStations;
        // Exponer en window: varios módulos (y las comprobaciones de parada
        // más abajo en este mismo fichero) acceden vía window.adifStations,
        // que con `let` no queda definido automáticamente.
        window.adifStations = adifStations;

        // Si se ha editado el modelo en uso, el coche abierto puede ya no existir
        const coaches = trainModels[state.selectedTrain]?.coaches;
        if (coaches && !coaches.some(c => c.id === state.selectedCoach)) {
            state.selectedCoach = coaches[0].id;
        }
        state.coachPositions = {};

        console.log('✅ Datos cargados correctamente desde JSON');
        console.log('📊 Trenes disponibles:', Object.keys(trainModels));
        console.log('📍 Paradas cargadas:', stops.length);
        return true;
    } catch (error) {
        console.error('❌ Error cargando datos JSON:', error);
        return false;
    }
}

// Estado de la aplicación
let state = {
    selectedTrain: "463",
    selectedCoach: "C1",
    seatData: {},
    selectedSeat: null,
    searchQuery: "",
    trainDirection: {},
    darkMode: false,
    trainNumber: null,
    rotateSeats: false,
    currentStop: null,
    currentStopSearch: '',
    headerCollapsed: false,
    coachPositions: {},
    copyMode: false,
    serviceNotes: "",
    incidents: {},
    customTrains: {},
    // coach<serie>Variants (coach470Variants, coach464Variants…) se crean
    // al vuelo con getCoachVariants()
    importantStop: null, // Parada importante para marcado rápido
    importantStop2: null, // Segunda parada importante para marcado rápido
    coachNotes: {} // Notas libres por coche { "C1": "...", "C2": "..." }
};

let isModalOpen = false;

// Obtener todos los trenes (predeterminados + personalizados)
function getAllTrains() {
    return { ...trainModels, ...state.customTrains };
}

let _currentScreen = "arrivals";

// Estado para filtros
let filterState = {
    active: false,
    type: null, // 'stop', 'route', 'seat'
    data: null
};
