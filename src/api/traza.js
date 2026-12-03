/* ============================================================================
   SERVICIO DE DATOS DE TRAZA (Firebase Authentication + Cloud Firestore)
   ----------------------------------------------------------------------------
   Es la única capa que habla con Firebase. Las páginas llaman a estas
   funciones; las reglas de negocio están en patterns/ y models/.

   Colecciones de Firestore:
     usuarios/{uid}                 perfil (nombre, correo, ciudad, país, rol, estado)
     actividades/{id}               actividades publicadas
     inscripciones/{act}_{uid}      inscripción y tiempo registrado
     notificaciones/{id}            avisos del patrón Observer
     reportes/{id}                  reportes de publicaciones indebidas
   ============================================================================ */

import { fbAuth, db } from './firebase.js';
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  collection, doc, addDoc, setDoc, getDoc, getDocs, updateDoc, writeBatch, onSnapshot,
  query, where, orderBy, arrayUnion, arrayRemove, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

import { obtenerCreador, actividadDesdeDocumento } from '../patterns/factoryActividad.js';
import { AdaptadorTiempo, TiempoIngresadoCorredor, RegistroTiempo } from '../patterns/adaptadorTiempo.js';
import { UsuarioRegistrado, usuarioDesdePerfil, ROLES, ESTADOS_USUARIO } from '../models/usuarios.js';
import { Inscripcion, idInscripcion } from '../models/inscripcion.js';
import { EJEMPLOS, conRecorrido, enDias } from './datosDemostracion.js';

const col = {
  usuarios: collection(db, 'usuarios'),
  actividades: collection(db, 'actividades'),
  inscripciones: collection(db, 'inscripciones'),
  notificaciones: collection(db, 'notificaciones'),
  reportes: collection(db, 'reportes')
};

/* ---------- Observer: canal que guarda los avisos en Firestore ---------- */
class CanalNotificacionFirestore {
  constructor(batch, actividad, emisorId) {
    this.batch = batch;
    this.actividad = actividad;
    this.emisorId = emisorId;
  }

  entregar(idUsuario, mensaje) {
    this.batch.set(doc(col.notificaciones), {
      usuarioId: idUsuario,
      emisorId: this.emisorId,
      actividadId: this.actividad.idActividad,
      mensaje,
      leida: false,
      creadoEn: serverTimestamp()
    });
  }
}

// Cada inscrito se registra como observador de la actividad
function suscribirInscritos(actividad, canal, excepto = null) {
  actividad.participantes
    .filter((id) => id !== excepto)
    .forEach((id) => actividad.agregarObservador(new UsuarioRegistrado({ idUsuario: id }, canal)));
}

// Se trabaja sobre una copia: si algo falla, la actividad en pantalla no cambia
const copiar = (a) => actividadDesdeDocumento(a.idActividad, a.aDocumento());

/* ==========================================================================
   SESIÓN Y CUENTAS
   ========================================================================== */
export async function registrarCuenta({ nombre, correo, ciudad, pais, contrasena }) {
  const { user } = await createUserWithEmailAndPassword(fbAuth, correo, contrasena);
  await setDoc(doc(col.usuarios, user.uid), {
    nombre, correo, ciudad, pais,
    rol: ROLES.USUARIO,
    estado: ESTADOS_USUARIO.ACTIVO,
    creadoEn: serverTimestamp()
  });
  return cargarUsuario(user.uid);
}

export async function iniciarSesion(correo, contrasena) {
  const { user } = await signInWithEmailAndPassword(fbAuth, correo, contrasena);
  return cargarUsuario(user.uid);
}

export const cerrarSesion = () => signOut(fbAuth);

export const escucharSesion = (cb) => onAuthStateChanged(fbAuth, cb);

export async function cargarUsuario(uid) {
  const snap = await getDoc(doc(col.usuarios, uid));
  return snap.exists() ? usuarioDesdePerfil(uid, snap.data()) : null;
}

/* ==========================================================================
   ACTIVIDADES
   ========================================================================== */
export function escucharActividades(cb, onError) {
  const q = query(col.actividades, orderBy('creadoEn', 'desc'));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => actividadDesdeDocumento(d.id, d.data())));
  }, onError);
}

/* Carreras que guardó la versión anterior de TRAZA en la colección "rutas"
   (campos name, city, place, pts, createdAt...). No se modifican ni se borran:
   se convierten a Actividad solo para mostrarlas. */
function actividadDesdeRutaAnterior(id, d) {
  const a = actividadDesdeDocumento(id, {
    tipo: 'recreativa',
    nombre: d.name,
    ciudad: d.city || String(d.place ?? '').split(',')[0],
    pais: d.country,
    puntoEncuentro: d.place,
    creadorId: d.authorId ?? null,
    creadorNombre: d.author ?? '',
    urlImagen: d.img,
    cupoMaximo: Number.isInteger(d.cap) ? d.cap : null,
    participantes: d.participantes,
    ruta: { coordenadas: d.pts },
    nivelDificultad: 'Principiante',
    creadoEn: d.createdAt ?? null,
    versionAnterior: true
  });
  a.distanciaKm = a.ruta ? a.ruta.distanciaCalculada : null;
  return a;
}

export function escucharRutasAnteriores(cb, onError) {
  const q = query(collection(db, 'rutas'), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => actividadDesdeRutaAnterior(d.id, d.data())));
  }, onError);
}

/** Factory Method: la fábrica del tipo elegido crea y valida la actividad. */
export async function publicarActividad(tipo, datos, usuario) {
  const actividad = obtenerCreador(tipo).publicarActividad({
    ...datos,
    creadorId: usuario.idUsuario,
    creadorNombre: usuario.nombre
  });
  const ref = await addDoc(col.actividades, {
    ...actividad.aDocumento(),
    creadoEn: serverTimestamp(),
    actualizadoEn: serverTimestamp()
  });
  actividad.idActividad = ref.id;
  return actividad;
}

/** Edita y avisa a los inscritos (Observer) en una sola escritura. */
export async function editarActividad(a, datos, usuario) {
  if (a.creadorId !== usuario.idUsuario) throw new Error('Solo el creador puede editar la actividad.');
  const copia = copiar(a);
  const batch = writeBatch(db);
  suscribirInscritos(copia, new CanalNotificacionFirestore(batch, copia, usuario.idUsuario), usuario.idUsuario);
  const cambios = copia.editarActividad(datos);
  // eslint-disable-next-line no-unused-vars
  const { participantes, creadorId, ...documento } = copia.aDocumento();
  batch.update(doc(col.actividades, a.idActividad), { ...documento, actualizadoEn: serverTimestamp() });
  await batch.commit();
  return cambios;
}

export async function cancelarActividad(a, usuario) {
  if (a.creadorId !== usuario.idUsuario) throw new Error('Solo el creador puede cancelar la actividad.');
  const copia = copiar(a);
  const batch = writeBatch(db);
  suscribirInscritos(copia, new CanalNotificacionFirestore(batch, copia, usuario.idUsuario), usuario.idUsuario);
  copia.cancelarActividad();
  batch.update(doc(col.actividades, a.idActividad), { estado: copia.estado, actualizadoEn: serverTimestamp() });
  await batch.commit();
}

/* ==========================================================================
   INSCRIPCIONES
   ========================================================================== */
export async function obtenerInscripcion(idActividad, idUsuario) {
  const snap = await getDoc(doc(col.inscripciones, idInscripcion(idActividad, idUsuario)));
  return snap.exists() ? new Inscripcion({ idInscripcion: snap.id, ...snap.data() }) : null;
}

export async function inscribir(a, usuario) {
  if (usuario.estaSuspendido()) throw new Error('Tu cuenta está suspendida.');
  const inscripcion = (await obtenerInscripcion(a.idActividad, usuario.idUsuario)) ||
    new Inscripcion({ actividadId: a.idActividad, usuarioId: usuario.idUsuario });
  inscripcion.confirmarInscripcion(a);

  const batch = writeBatch(db);
  batch.set(doc(col.inscripciones, inscripcion.idInscripcion), {
    actividadId: a.idActividad,
    usuarioId: usuario.idUsuario,
    usuarioNombre: usuario.nombre,
    activa: true,
    fechaInscripcion: serverTimestamp(),
    tiempoSegundos: null,
    ritmoPromedio: null
  });
  batch.update(doc(col.actividades, a.idActividad), { participantes: arrayUnion(usuario.idUsuario) });
  await batch.commit();
}

export async function retirar(a, usuario) {
  const inscripcion = await obtenerInscripcion(a.idActividad, usuario.idUsuario);
  if (!inscripcion) throw new Error('No tienes una inscripción en esta actividad.');
  inscripcion.cancelarInscripcion(a);

  const batch = writeBatch(db);
  batch.update(doc(col.inscripciones, inscripcion.idInscripcion), { activa: false });
  batch.update(doc(col.actividades, a.idActividad), { participantes: arrayRemove(usuario.idUsuario) });
  await batch.commit();
}

export async function obtenerInscripciones(idActividad) {
  const snap = await getDocs(query(col.inscripciones, where('actividadId', '==', idActividad)));
  return snap.docs.map((d) => new Inscripcion({ idInscripcion: d.id, ...d.data() }));
}

export function escucharMisInscripciones(idUsuario, cb, onError) {
  const q = query(col.inscripciones, where('usuarioId', '==', idUsuario));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => new Inscripcion({ idInscripcion: d.id, ...d.data() })));
  }, onError);
}

/* ==========================================================================
   TIEMPOS Y CLASIFICACIÓN (Adapter)
   ========================================================================== */
export async function registrarTiempo(a, usuario, texto) {
  const inscripcion = await obtenerInscripcion(a.idActividad, usuario.idUsuario);
  if (!inscripcion || !inscripcion.puedeRegistrarTiempo(a)) {
    throw new Error('Solo puedes registrar tu tiempo en actividades finalizadas en las que estés inscrito.');
  }
  // El texto del corredor se adapta al formato del sistema (segundos)
  const registro = new RegistroTiempo().registrarMarca(
    new AdaptadorTiempo(new TiempoIngresadoCorredor(texto)), a.distanciaKm);

  await updateDoc(doc(col.inscripciones, inscripcion.idInscripcion), {
    tiempoSegundos: registro.tiempoTotal,
    ritmoPromedio: registro.ritmoPromedio,
    tiempoRegistradoEn: serverTimestamp()
  });
  return registro;
}

export async function generarClasificacion(idActividad) {
  return RegistroTiempo.generarClasificacion(await obtenerInscripciones(idActividad));
}

/* ==========================================================================
   NOTIFICACIONES
   ========================================================================== */
export function escucharNotificaciones(idUsuario, cb, onError) {
  const q = query(col.notificaciones, where('usuarioId', '==', idUsuario));
  return onSnapshot(q, (snap) => {
    const ms = (n) => (n.creadoEn?.toMillis ? n.creadoEn.toMillis() : Date.now());
    cb(snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((x, y) => ms(y) - ms(x)));
  }, onError);
}

export const marcarNotificacionLeida = (id) => updateDoc(doc(col.notificaciones, id), { leida: true });

/* ==========================================================================
   REPORTES DE PUBLICACIONES
   ========================================================================== */
export async function reportarActividad(a, usuario, motivo) {
  const texto = String(motivo ?? '').trim();
  if (texto.length < 5) throw new Error('Describe el motivo del reporte (mínimo 5 caracteres).');
  await addDoc(col.reportes, {
    actividadId: a.idActividad,
    actividadNombre: a.nombre,
    usuarioId: usuario.idUsuario,
    usuarioNombre: usuario.nombre,
    motivo: texto.slice(0, 300),
    atendido: false,
    creadoEn: serverTimestamp()
  });
}

export function escucharReportes(cb, onError) {
  const q = query(col.reportes, where('atendido', '==', false));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), onError);
}

export const marcarReporteAtendido = (id) => updateDoc(doc(col.reportes, id), { atendido: true });

/* ==========================================================================
   ADMINISTRACIÓN
   ========================================================================== */
export async function supervisarPublicacion(admin, a, aprobar) {
  const copia = copiar(a);
  const batch = writeBatch(db);
  const canal = new CanalNotificacionFirestore(batch, copia, admin.idUsuario);
  suscribirInscritos(copia, canal, admin.idUsuario);
  // El creador también se entera de lo que pasa con su publicación
  if (copia.creadorId && !copia.estaInscrito(copia.creadorId) && copia.creadorId !== admin.idUsuario) {
    copia.agregarObservador(new UsuarioRegistrado({ idUsuario: copia.creadorId }, canal));
  }
  const estado = admin.supervisarPublicacion(copia, aprobar);
  batch.update(doc(col.actividades, a.idActividad), { estado, actualizadoEn: serverTimestamp() });
  await batch.commit();
  return estado;
}

export async function obtenerUsuarios() {
  const snap = await getDocs(col.usuarios);
  return snap.docs.map((d) => usuarioDesdePerfil(d.id, d.data()));
}

export async function supervisarUsuario(admin, idUsuario, estado) {
  admin.supervisarUsuario(idUsuario, estado);
  await updateDoc(doc(col.usuarios, idUsuario), { estado });
}

/* ==========================================================================
   DATOS DE DEMOSTRACIÓN (Florencia, Caquetá: ver datosDemostracion.js)
   Guarda en Firestore las actividades de ejemplo y copia a "actividades" las
   carreras de la versión anterior ("rutas"). Las rutas originales no se tocan.
   Se puede ejecutar varias veces: lo que ya existe no se repite.
   ========================================================================== */
/**
 * @param {object} usuario  usuario de la sesión (queda como organizador)
 * @param {Array} actuales  actividades ya cargadas (para no repetir)
 * @returns {{ ejemplos: number, rutas: number, omitidas: number }}
 */
export async function cargarDatosDemostracion(usuario, actuales = []) {
  const resultado = { ejemplos: 0, rutas: 0, omitidas: 0 };
  const nombresPropios = new Set(actuales
    .filter((a) => a.creadorId === usuario.idUsuario && !a.versionAnterior)
    .map((a) => a.nombre.toLowerCase()));
  const rutasCopiadas = new Set(actuales.map((a) => a.origenRutaId).filter(Boolean));

  for (const [tipo, datos] of EJEMPLOS) {
    if (nombresPropios.has(datos.nombre.toLowerCase())) continue;
    await publicarActividad(tipo, conRecorrido(datos), usuario);
    resultado.ejemplos++;
  }

  // Carreras de la versión anterior: se copian como actividades nuevas
  const anteriores = await getDocs(collection(db, 'rutas'));
  let dia = 5;
  for (const d of anteriores.docs) {
    if (rutasCopiadas.has(d.id)) continue;
    const a = actividadDesdeRutaAnterior(d.id, d.data());
    try {
      await publicarActividad('recreativa', {
        nombre: a.nombre,
        descripcion: `Ruta compartida por ${a.creadorNombre || 'la comunidad'} en la primera versión de TRAZA.`,
        ciudad: a.ciudad,
        pais: a.pais,
        fecha: enDias(dia++),
        hora: '06:00',
        puntoEncuentro: a.puntoEncuentro || a.ciudad,
        distanciaKm: a.distanciaKm,
        cupoMaximo: a.cupoMaximo,
        urlImagen: a.urlImagen,
        nivelDificultad: 'Principiante',
        ruta: a.ruta,
        origenRutaId: d.id
      }, usuario);
      resultado.rutas++;
    } catch (error) {
      console.error(`No se pudo copiar la ruta ${d.id}:`, error);
      resultado.omitidas++;
    }
  }
  return resultado;
}
