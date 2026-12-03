/* ============================================================================
   ICONOS
   Iconos de línea en SVG que toman el color del texto (currentColor).
   - En JavaScript:  icono('pin')
   - En HTML:        <i data-icono="pin"></i>  (los reemplaza pintarIconos())
   ============================================================================ */

const TRAZOS = {
  buscar: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  pin: '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  usuarios: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-3.9 3.1-7 7-7s7 3.1 7 7M16 4.5a4 4 0 0 1 0 7M22 21c0-3-1.8-5.5-4.5-6.5"/>',
  usuario: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
  campana: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21a2 2 0 0 0 4 0"/>',
  candado: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  bandera: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  mapa: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/>',
  expandir: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  contraer: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  editar: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
  pulso: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  flecha: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  // Indicaciones de navegación
  recto: '<path d="M12 20V4M6 10l6-6 6 6"/>',
  derecha: '<path d="M6 20v-8a4 4 0 0 1 4-4h9M15 4l4 4-4 4"/>',
  izquierda: '<path d="M18 20v-8a4 4 0 0 0-4-4H5M9 4L5 8l4 4"/>',
  'leve-derecha': '<path d="M8 20v-6l8-8M10 6h6v6"/>',
  'leve-izquierda': '<path d="M16 20v-6L8 6M14 6H8v6"/>',
  vuelta: '<path d="M8 20V9a4 4 0 0 1 8 0v8M12 13l4 4 4-4"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  pausa: '<path d="M8 4v16M16 4v16"/>',
  detener: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  reiniciar: '<path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5"/>',
  voz: '<path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>',
  silencio: '<path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/>',
  gps: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>'
};

/** Devuelve el SVG del icono. */
export function icono(nombre, clase = '') {
  const trazo = TRAZOS[nombre];
  if (!trazo) return '';
  return `<svg class="ico${clase ? ` ${clase}` : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${trazo}</svg>`;
}

/** Reemplaza los <i data-icono="..."> del HTML estático por su SVG. */
export function pintarIconos(raiz = document) {
  raiz.querySelectorAll('i[data-icono]').forEach((el) => {
    el.outerHTML = icono(el.dataset.icono, el.className);
  });
}
