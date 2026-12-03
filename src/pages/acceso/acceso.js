import * as traza from '../../api/traza.js';
import { $, mensajeError } from '../../utils/utilidades.js';
import { state, alCambiar } from '../../hooks/estado.js';
import { url, parametro, urlSegura } from '../../routes/rutas.js';
import { reglasContrasena, validarRegistro, crearLimiteIntentos } from '../../validators/acceso.js';
import { iniciarPagina } from '../../app.js';

const destino = urlSegura(parametro('volver') || url('inicio'));
let enviando = false;

const volver = () => window.location.replace(destino);

function cambiarPestana(pestana) {
  const login = pestana !== 'registro';
  $('#tabLogin').classList.toggle('active', login);
  $('#tabLogin').setAttribute('aria-selected', String(login));
  $('#tabRegister').classList.toggle('active', !login);
  $('#tabRegister').setAttribute('aria-selected', String(!login));
  $('#paneLogin').hidden = !login;
  $('#paneRegister').hidden = login;
  (login ? $('#loginEmail') : $('#regName')).focus();
}

const permitirIntento = crearLimiteIntentos(5, 60000);

function mostrarReglasContrasena(e) {
  reglasContrasena(e.target.value).forEach(({ id, texto, ok }) => {
    const el = $('#' + id);
    el.className = ok ? 'valid' : '';
    el.textContent = texto;
  });
}

async function enviarLogin(e) {
  e.preventDefault();
  const correo = $('#loginEmail').value.trim().toLowerCase();
  const contrasena = $('#loginPassword').value;
  const errEl = $('#loginErr');
  errEl.textContent = '';

  if (!permitirIntento()) { errEl.textContent = 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.'; return; }
  if (!correo || !contrasena) { errEl.textContent = 'Completa todos los campos.'; return; }

  enviando = true;
  try {
    const usuario = await traza.iniciarSesion(correo, contrasena);
    if (!usuario) {
      await traza.cerrarSesion();
      errEl.textContent = 'No encontramos tu perfil. Crea tu cuenta de nuevo.';
      return;
    }
    volver();
  } catch (error) {
    errEl.textContent = mensajeError(error);
  } finally {
    enviando = false;
  }
}

async function enviarRegistro(e) {
  e.preventDefault();
  const datos = {
    nombre: $('#regName').value.trim(),
    correo: $('#regEmail').value.trim().toLowerCase(),
    ciudad: $('#regCity').value.trim(),
    pais: $('#regCountry').value.trim(),
    contrasena: $('#regPassword').value
  };
  const errEl = $('#regErr');
  errEl.textContent = '';

  const errores = validarRegistro({ ...datos, confirmacion: $('#regPassword2').value });
  if (errores.length) {
    errEl.textContent = errores[0];
    return;
  }

  enviando = true;
  try {
    await traza.registrarCuenta(datos);
    volver();
  } catch (error) {
    errEl.textContent = mensajeError(error);
  } finally {
    enviando = false;
  }
}

const aviso = parametro('aviso');
$('#authNoticeText').textContent = aviso || '';
$('#authNotice').hidden = !aviso;

$('#tabLogin').addEventListener('click', () => cambiarPestana('login'));
$('#tabRegister').addEventListener('click', () => cambiarPestana('registro'));
$('#linkToRegister').addEventListener('click', () => cambiarPestana('registro'));
$('#linkToLogin').addEventListener('click', () => cambiarPestana('login'));
$('#regPassword').addEventListener('input', mostrarReglasContrasena);
$('#formLogin').addEventListener('submit', enviarLogin);
$('#formRegister').addEventListener('submit', enviarRegistro);
cambiarPestana(parametro('modo'));

alCambiar(() => { if (state.usuario && !enviando) volver(); });

iniciarPagina({ pagina: 'acceso', actividades: false });
