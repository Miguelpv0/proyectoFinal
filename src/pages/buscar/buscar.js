/* ============================================================================
   PÁGINA DE BÚSQUEDA (pages/buscar.html) — RF-06
   Busca actividades por ciudad o municipio y por tipo. La persona visitante
   también puede usarla sin iniciar sesión.
   ============================================================================ */

import { Usuario } from '../../models/usuarios.js';
import { $, $$, esc } from '../../utils/utilidades.js';
import { state } from '../../hooks/estado.js';
import { url, parametro } from '../../routes/rutas.js';
import { pintarGrid, ordenarPorFecha, opcionesTipo } from '../../templates/plantillas.js';
import { iniciarPagina } from '../../app.js';
import { icono } from '../../components/iconos/iconos.js';

const busqueda = $('#searchInput');
const filtroTipo = $('#filtroTipo');

function render() {
  const q = busqueda.value.trim();
  const tipo = filtroTipo.value;
  const total = Usuario.visibles(state.actividades).length;
  const lista = ordenarPorFecha(Usuario.buscarCarreras(state.actividades, q, tipo));

  $('#searchCount').textContent = q || tipo
    ? `${lista.length} de ${total} actividades${q ? ` en "${q}"` : ''}.`
    : `${total} actividades publicadas.`;

  pintarGrid($('#gridBusqueda'), lista, `
    <div class="empty-state grid-completo">
      <div class="empty-icon">${icono('buscar')}</div>
      <h3>No se encontraron actividades${q ? ` en "${esc(q)}"` : ''}</h3>
      <p class="mut">Prueba con otra ciudad o municipio, o crea tú la primera.</p>
      <a class="btn sm" href="${url('crear')}">Crear actividad</a>
    </div>`);
}

// Mantiene la búsqueda en la dirección (?ciudad=) para poder compartirla o volver atrás
function guardarEnDireccion() {
  const u = new URL(window.location.href);
  const q = busqueda.value.trim();
  if (q) u.searchParams.set('ciudad', q);
  else u.searchParams.delete('ciudad');
  history.replaceState(null, '', u);
}

function buscarCiudad(ciudad) {
  busqueda.value = ciudad;
  guardarEnDireccion();
  render();
}

filtroTipo.innerHTML += opcionesTipo();
busqueda.value = parametro('ciudad') || '';

busqueda.addEventListener('input', () => { guardarEnDireccion(); render(); });
filtroTipo.addEventListener('change', render);

$('#btnResetSearch').addEventListener('click', () => {
  filtroTipo.value = '';
  $$('.chip-btn').forEach((c) => c.classList.remove('active'));
  buscarCiudad('');
});

$$('.chip-btn[data-search]').forEach((chip) => chip.addEventListener('click', () => {
  $$('.chip-btn').forEach((c) => c.classList.remove('active'));
  chip.classList.add('active');
  buscarCiudad(chip.dataset.search);
}));

$('#chipUserCity').addEventListener('click', () => buscarCiudad(state.usuario?.ciudad || 'Florencia'));

iniciarPagina({ pagina: 'buscar', render });
