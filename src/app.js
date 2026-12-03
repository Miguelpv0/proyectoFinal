/* ============================================================================
   ARRANQUE COMÚN DE LAS PÁGINAS
   Cada página llama a iniciarPagina() con lo que necesita; así la cabecera,
   la sesión, las acciones y la escucha de actividades no se repiten.
   ============================================================================ */

import * as traza from './api/traza.js';
import { toast } from './utils/utilidades.js';
import { state, alCambiar, notificarCambio } from './hooks/estado.js';
import { iniciarCabecera } from './components/cabecera/cabecera.js';
import { iniciarSesion } from './hooks/sesion.js';
import { iniciarAcciones } from './hooks/acciones.js';
import { pintarIconos } from './components/iconos/iconos.js';

/**
 * @param {object} opciones
 * @param {string} opciones.pagina          clave de la página (marca el enlace activo)
 * @param {'sesion'|'admin'|null} [opciones.requiere]  acceso requerido
 * @param {boolean} [opciones.actividades]  escuchar las actividades en tiempo real
 * @param {() => void} [opciones.render]    dibuja la página cuando cambian los datos
 */
export function iniciarPagina({ pagina, requiere = null, actividades = true, render = () => {} }) {
  pintarIconos();
  iniciarCabecera(pagina);
  iniciarAcciones();
  alCambiar(render);
  iniciarSesion({ requiere });

  if (actividades) escucharTodasLasActividades();
  render();
}

/* Une las actividades nuevas con las carreras de la versión anterior ("rutas").
   Si una de las dos fuentes falla, se sigue mostrando la otra. */
function escucharTodasLasActividades() {
  const fuentes = { nuevas: null, anteriores: null };
  let avisado = false;

  const publicar = () => {
    const nuevas = fuentes.nuevas ?? [];
    // Las rutas anteriores que ya se copiaron a "actividades" no se muestran dos veces
    const copiadas = new Set(nuevas.map((a) => a.origenRutaId).filter(Boolean));
    const anteriores = (fuentes.anteriores ?? []).filter((r) => !copiadas.has(r.idActividad));
    state.actividades = [...nuevas, ...anteriores];
    state.actividadesCargadas = true;
    notificarCambio();
  };
  const fallo = (clave) => (error) => {
    console.error(`No se pudieron leer las actividades (${clave}):`, error);
    if (error?.code === 'permission-denied') {
      console.error('Las reglas publicadas en Firebase no permiten leer esta colección. ' +
        'Publica las de firestore.rules con: npm run reglas');
    }
    fuentes[clave] = [];
    publicar();
    // Solo se avisa si no se pudo leer ninguna de las dos fuentes
    if (!avisado && Object.values(fuentes).every((l) => Array.isArray(l) && l.length === 0)) {
      avisado = true;
      toast('No se pudieron cargar las actividades. Revisa tu conexión.');
    }
  };

  traza.escucharActividades((lista) => { fuentes.nuevas = lista; publicar(); }, fallo('nuevas'));
  traza.escucharRutasAnteriores((lista) => { fuentes.anteriores = lista; publicar(); }, fallo('anteriores'));
}
