// La bienvenida tapa la app desde el primer momento (ver css/splash.css) y se
// retira en cuanto script.js avisa de que ya está dibujada.
(() => {
    const splash = document.getElementById('splash');
    if (!splash) return;

    // Por si la app no llegara a arrancar: que no se quede tapada
    const MAX_WAIT_MS = 6000;
    const FADE_MS = 250; // igual que la transición de css/splash.css

    let hidden = false;
    const hide = () => {
        if (hidden) return;
        hidden = true;
        clearTimeout(timer);
        splash.classList.add('splash--hidden');
        setTimeout(() => splash.remove(), FADE_MS);
    };

    const timer = setTimeout(hide, MAX_WAIT_MS);
    document.addEventListener('navirea:ready', hide, { once: true });
})();
