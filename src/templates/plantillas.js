/* ============================================================================
   PLANTILLAS HTML
   Fragmentos de HTML reutilizables: tarjetas, etiquetas, botones y listas.
   Todo texto que viene de los datos pasa por esc() antes de insertarse.
   ============================================================================ */

import { ESTADOS, TIPOS_ACTIVIDAD } from '../patterns/factoryActividad.js';
import { esc } from '../utils/utilidades.js';
import { estaInscrito } from '../hooks/estado.js';
import { url } from '../routes/rutas.js';
import { icono } from '../components/iconos/iconos.js';

const foto = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=800&q=70`;
const IMAGEN_POR_TIPO = {
  recreativa: foto('1552674605-db6ffd4facb5'),
  competencia: foto('1461896836934-ffe607ba8211'),
  entrenamiento: foto('1476480862126-209bfaa8edc8')
};

export const imagen = (a) => a.urlImagen || IMAGEN_POR_TIPO[a.tipo] || IMAGEN_POR_TIPO.recreativa;

export function fechaLegible(a) {
  const d = a.fechaHora();
  if (!d) return a.fecha ? `${a.fecha} ${a.hora}`.trim() : 'Fecha por definir';
  const dia = d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  return `${dia} · ${a.hora}`;
}

/** Próximas primero (la más cercana arriba) y después las finalizadas (la más reciente arriba). */
export const ordenarPorFecha = (lista) => [...lista].sort((a, b) => {
  if (a.finalizada() !== b.finalizada()) return a.finalizada() ? 1 : -1;
  const ta = a.fechaHora()?.getTime() ?? 0;
  const tb = b.fechaHora()?.getTime() ?? 0;
  return a.finalizada() ? tb - ta : ta - tb;
});

export function etiquetaEstado(a) {
  if (a.versionAnterior) return '<span class="tag tag-mut">Ruta de la comunidad</span>';
  if (a.estado === ESTADOS.CANCELADA) return '<span class="tag tag-bad">Cancelada</span>';
  if (a.estado === ESTADOS.SUSPENDIDA) return '<span class="tag tag-bad">Suspendida</span>';
  if (a.finalizada()) return '<span class="tag tag-mut">Finalizada</span>';
  return '<span class="tag tag-ok">Próxima</span>';
}

/** Botón con acción. Lo atiende el manejador de clics de acciones.js. */
export const boton = (act, id, texto, { primario = false } = {}) =>
  `<button type="button" class="btn sm${primario ? '' : ' ghost'}" data-act="${act}" data-id="${esc(id)}">${texto}</button>`;

/** Enlace con aspecto de botón hacia otra página. */
export const enlace = (pagina, parametros, texto, { primario = false } = {}) =>
  `<a class="btn sm${primario ? '' : ' ghost'}" href="${esc(url(pagina, parametros))}">${texto}</a>`;

export const enlaceDetalle = (a, texto = 'Detalle', opciones) => enlace('actividad', { id: a.idActividad }, texto, opciones);

const botonInactivo = (texto) => `<button class="btn sm" type="button" disabled>${texto}</button>`;

/** Botón principal de una actividad según su estado y el del usuario. */
export function botonPrincipal(a) {
  const id = a.idActividad;
  if (a.versionAnterior) return enlaceDetalle(a, 'Ver recorrido', { primario: true });
  if (a.estado !== ESTADOS.PUBLICADA) return botonInactivo('No disponible');
  if (a.finalizada()) return enlaceDetalle(a, 'Ver resultados', { primario: true });
  if (estaInscrito(a)) return boton('retirar', id, 'Retirarme', { primario: true });
  if (!a.tieneCupo()) return botonInactivo('Sin cupos');
  return boton('inscribir', id, 'Inscribirme', { primario: true });
}

function cupoHTML(a) {
  const n = a.obtenerTotalInscritos();
  if (a.cupoMaximo === null) return `<p class="spots">${icono('usuarios')} ${n} inscrito${n === 1 ? '' : 's'} · cupo libre</p>`;
  const pct = Math.min(100, (n / a.cupoMaximo) * 100);
  return `
    <div class="bar" role="progressbar" aria-label="Cupos ocupados" aria-valuemin="0"
      aria-valuemax="${a.cupoMaximo}" aria-valuenow="${n}"><i style="width:${pct}%"></i></div>
    <p class="spots">${n >= a.cupoMaximo ? 'Cupos agotados' : `${n} de ${a.cupoMaximo} inscritos`}</p>`;
}

export function crearTarjeta(a) {
  const el = document.createElement('article');
  const inscrito = estaInscrito(a);
  el.className = `card${inscrito ? ' on' : ''}`;
  el.innerHTML = `
    <figure><img loading="lazy" src="${esc(imagen(a))}" alt="${esc(a.nombre)}"></figure>
    <div class="body">
      <div class="tags">
        <span class="tag">${esc(a.etiqueta)}</span>
        ${etiquetaEstado(a)}
        ${inscrito ? '<span class="tag tag-ok">Inscrito</span>' : ''}
      </div>
      <h3>${esc(a.nombre)}</h3>
      <p class="meta">
        <span class="km">${Number(a.distanciaKm).toFixed(1)} km</span>
        <span class="mut con-icono">${icono('calendario')} ${esc(fechaLegible(a))}</span>
      </p>
      <p class="spots mut con-icono">${icono('pin')} ${esc(a.ciudad)} — ${esc(a.puntoEncuentro)}</p>
      ${cupoHTML(a)}
      <div class="row">${botonPrincipal(a)}${enlaceDetalle(a)}</div>
    </div>`;
  return el;
}

/** Dibuja tarjetas en una cuadrícula; si no hay, muestra el HTML de estado vacío. */
export function pintarGrid(grid, lista, htmlVacio = '') {
  grid.replaceChildren(...lista.map(crearTarjeta));
  if (!lista.length) grid.innerHTML = htmlVacio;
}

/** Opciones <select> con los tipos de actividad que ofrecen las fábricas. */
export const opcionesTipo = () =>
  TIPOS_ACTIVIDAD.map((t) => `<option value="${t.tipo}">${esc(t.etiqueta)}</option>`).join('');

/** Fila de las listas del perfil y del panel de administración. */
export const filaLista = (titulo, detalle, acciones, extra = '') => `
  <div class="item">
    <div class="item-info"><strong>${titulo}</strong><span class="mut">${detalle}</span>${extra}</div>
    <div class="item-actions">${acciones}</div>
  </div>`;

export const textoVacio = (texto) => `<p class="mut empty-line">${texto}</p>`;
