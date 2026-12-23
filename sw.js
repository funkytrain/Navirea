// ============================================================================
// SW.JS - Funcionamiento sin conexión
// ============================================================================
// Al instalarse descarga TODOS los archivos de la app a una caché propia de esa
// versión. Si falla uno solo, la instalación se cancela y sigue activa la versión
// anterior completa: nunca queda una app a medias.
// ============================================================================

// <precache> Generado por scripts/update-precache.js: no editar a mano
const VERSION = '595bc99791';
const PRECACHE_URLS = [
    './',
    'config.js',
    'css/base.css',
    'css/components/config-manager.css',
    'css/components/config-sharing.css',
    'css/components/network-alerts.css',
    'css/components/realtime.css',
    'css/components/seat-editor.css',
    'css/components/tour.css',
    'css/components/wizard.css',
    'css/splash.css',
    'css/variables.css',
    'data/adif-stations.json',
    'data/station-aliases.json',
    'data/station-screens.json',
    'data/stops.json',
    'data/train-numbers.json',
    'data/train-routes.json',
    'data/trains/train-448.json',
    'data/trains/train-449.json',
    'data/trains/train-463.json',
    'data/trains/train-464.json',
    'data/trains/train-465.json',
    'data/trains/train-470.json',
    'icon-192.png',
    'icons/navirea-192.png',
    'icons/navirea-512.png',
    'icons/navirea-maskable.png',
    'js/splash.js',
    'manifest.json',
    'script.js',
    'src/app/coaches.js',
    'src/app/header.js',
    'src/app/notes.js',
    'src/app/route-stops.js',
    'src/app/seat-data.js',
    'src/app/seat-modal.js',
    'src/app/seat-touch.js',
    'src/app/state.js',
    'src/app/train-service.js',
    'src/app/turn-files.js',
    'src/app/units-470.js',
    'src/app/variants.js',
    'src/components/CoachGenerator.js',
    'src/components/ConfigurationManagerUI.js',
    'src/components/ElementPalette.js',
    'src/components/LayoutPreview.js',
    'src/components/SeatLayoutEditor.js',
    'src/components/SeatRowEditor.js',
    'src/config/constants.js',
    'src/config/pmr-types.js',
    'src/config/ui-constants.js',
    'src/features/config-sharing.js',
    'src/features/crew.js',
    'src/features/filters.js',
    'src/features/incidents.js',
    'src/features/material-notes.js',
    'src/features/network-alerts.js',
    'src/features/onboarding-tour.js',
    'src/features/qr-sharing.js',
    'src/features/realtime-panel.js',
    'src/features/shift-summary.js',
    'src/features/station-screens.js',
    'src/features/undo.js',
    'src/features/wizard-tour.js',
    'src/renderers/seats-renderer.js',
    'src/services/AppState.js',
    'src/services/ConfigurationManager.js',
    'src/services/RealtimeService.js',
    'src/utils/config-validator.js',
    'src/utils/data-loader.js',
    'src/utils/dom.js',
    'src/utils/id-generator.js',
    'src/utils/markdown.js',
    'src/utils/modal-helpers.js',
    'src/utils/modal-system.js',
    'src/utils/seat-query.js',
    'src/utils/templates.js',
    'src/utils/train-templates.js',
    'src/utils/turn-data.js',
    'src/wizards/RouteWizard.js',
    'src/wizards/TrainModelWizard.js',
    'src/wizards/WizardCore.js',
    'styles.css',
    'templates/readme-content.html',
    'vendor/html5-qrcode.min.js',
    'vendor/lz-string.min.js',
    'vendor/qrcode.min.js'
];
// </precache>

const CACHE_NAME = `navirea-${VERSION}`;

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            // 'reload' evita guardar copias viejas de la caché HTTP del navegador
            .then(cache => cache.addAll(
                PRECACHE_URLS.map(url => new Request(url, { cache: 'reload' }))
            ))
            .then(() => self.skipWaiting())
    );
});

// Borrar las versiones anteriores
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(names => Promise.all(
                names.filter(name => name !== CACHE_NAME).map(name => caches.delete(name))
            ))
            .then(() => self.clients.claim())
    );
});

async function fromCache(key) {
    const cache = await caches.open(CACHE_NAME);
    return cache.match(key, { ignoreVary: true });
}

async function respondToNavigation(request) {
    const scope = new URL(self.registration.scope).pathname;
    const { pathname } = new URL(request.url);

    if (pathname === scope || pathname === `${scope}index.html`) {
        return (await fromCache('./')) || fetch(request);
    }

    // Otras páginas del sitio: de la red, y sin conexión se abre la app
    try {
        return await fetch(request);
    } catch (error) {
        const app = await fromCache('./');
        if (app) return app;
        throw error;
    }
}

self.addEventListener('fetch', event => {
    const { request } = event;

    // Tiempo real, avisos de Adif, etc. van directos a la red: sin conexión deben
    // fallar como tales, no recibir una copia antigua ni la página principal
    if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

    if (request.mode === 'navigate') {
        event.respondWith(respondToNavigation(request));
        return;
    }

    event.respondWith(
        fromCache(request).then(response => response || fetch(request))
    );
});
