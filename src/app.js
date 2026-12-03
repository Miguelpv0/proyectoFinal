import * as traza from './api/traza.js';
import { toast } from './utils/utilidades.js';
import { state, alCambiar, notificarCambio } from './hooks/estado.js';
import { iniciarCabecera } from './components/cabecera/cabecera.js';
import { iniciarSesion } from './hooks/sesion.js';
import { iniciarAcciones } from './hooks/acciones.js';
import { pintarIconos } from './components/iconos/iconos.js';

export function iniciarPagina({ pagina, requiere = null, actividades = true, render = () => {} }) {
  pintarIconos();
  iniciarCabecera(pagina);
  iniciarAcciones();
  alCambiar(render);
  iniciarSesion({ requiere });

  if (actividades) escucharTodasLasActividades();
  render();
}

function escucharTodasLasActividades() {
  const fuentes = { nuevas: null, anteriores: null };
  let avisado = false;

  const publicar = () => {
    const nuevas = fuentes.nuevas ?? [];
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
    if (!avisado && Object.values(fuentes).every((l) => Array.isArray(l) && l.length === 0)) {
      avisado = true;
      toast('No se pudieron cargar las actividades. Revisa tu conexión.');
    }
  };

  traza.escucharActividades((lista) => { fuentes.nuevas = lista; publicar(); }, fallo('nuevas'));
  traza.escucharRutasAnteriores((lista) => { fuentes.anteriores = lista; publicar(); }, fallo('anteriores'));
}
