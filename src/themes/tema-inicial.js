/* Script clásico (no módulo): se carga en el <head> para aplicar el tema
   guardado antes de pintar la página y evitar un parpadeo de colores. */
(function () {
  try {
    const tema = localStorage.getItem('traza.theme');
    if (tema) document.documentElement.setAttribute('data-theme', tema);
  } catch { /* almacenamiento no disponible: se usa el tema por defecto */ }
})();
