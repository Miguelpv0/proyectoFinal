/* ============================================================================
   PÁGINA DE INICIO (index.html)
   Portada con cifras, actividades populares y actividades en la ciudad del usuario.
   ============================================================================ */

import { Usuario, normalizar } from '../../models/usuarios.js';
import { $, $$, esc, store } from '../../utils/utilidades.js';
import { state } from '../../hooks/estado.js';
import { url } from '../../routes/rutas.js';
import { pintarGrid, ordenarPorFecha } from '../../templates/plantillas.js';
import { iniciarPagina } from '../../app.js';
import { icono } from '../../components/iconos/iconos.js';

const ciudadActiva = () => store.get('traza.ciudad', null) || state.usuario?.ciudad || 'Florencia';

const estadoVacio = (simbolo, titulo, texto, enlace) => `
  <div class="empty-state">
    <div class="empty-icon" aria-hidden="true">${simbolo}</div>
    <h3>${titulo}</h3>
    <p>${texto}</p>
    ${enlace}
  </div>`;

function renderCifras() {
  if (!state.actividadesCargadas) return;
  const proximas = Usuario.visibles(state.actividades).filter((a) => !a.finalizada());
  const ciudades = new Set(proximas.map((a) => normalizar(a.ciudad)).filter(Boolean));
  const corredores = new Set(proximas.flatMap((a) => a.participantes));
  $('#cifraActividades').textContent = proximas.length;
  $('#cifraCiudades').textContent = ciudades.size;
  $('#cifraCorredores').textContent = corredores.size;
}

function renderPopulares() {
  if (!state.actividadesCargadas) return;
  pintarGrid($('#gridPopulares'), Usuario.listarCarrerasPopulares(state.actividades).slice(0, 8),
    estadoVacio(icono('bandera'), 'Todavía no hay actividades próximas',
      'Sé el primero en organizar una carrera o un entrenamiento para la comunidad.',
      `<a class="btn sm" href="${esc(url('crear'))}">Crear actividad</a>`));
}

function renderCiudad() {
  const ciudad = ciudadActiva();
  $('#citySectionHeading').textContent = `Actividades en ${ciudad}`;
  $('#activeCityLabel').textContent = ciudad;
  $$('.empty-city-name').forEach((el) => { el.textContent = ciudad; });
  $('#verTodasCiudad').href = url('buscar', { ciudad });
  $('#btnCreateCityRoute').href = url('crear', { ciudad });
  if (!state.actividadesCargadas) return;
  const lista = ordenarPorFecha(Usuario.buscarCarreras(state.actividades, ciudad)).filter((a) => !a.finalizada());
  pintarGrid($('#gridCiudad'), lista);
  $('#cityEmptyState').hidden = lista.length > 0;
}

function render() {
  renderCifras();
  renderPopulares();
  renderCiudad();
}

$('#btnPromptChangeCity').addEventListener('click', () => {
  const nueva = prompt('Escribe tu ciudad o municipio:', ciudadActiva());
  if (!nueva?.trim()) return;
  store.set('traza.ciudad', nueva.trim());
  renderCiudad();
});

iniciarPagina({ pagina: 'inicio', render });
