#!/usr/bin/env node
/* ============================================================================
   HERRAMIENTA DE ADMINISTRACIÓN DE TRAZA (se ejecuta en tu computador)
   Usa el SDK de administrador de Firebase, que no pasa por las reglas de
   seguridad. Por eso necesita la clave de servicio del proyecto, que NUNCA se
   sube a git ni a Firebase Hosting.

   Preparación (una vez):
     Consola de Firebase → Configuración del proyecto → Cuentas de servicio →
     "Generar nueva clave privada" → guarda el archivo como
     clave-servicio.json en la raíz del proyecto.

   Uso:
     npm run admin -- estado                     cuentas, administradores y datos
     npm run admin -- hacer-admin <correo>       da el rol de administrador
     npm run admin -- datos <correo>             carga los datos de Florencia
                                                 (organizador: esa cuenta)
   ============================================================================ */

import fs from 'node:fs';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';

import { obtenerCreador } from '../src/patterns/factoryActividad.js';
import { AdaptadorTiempo, TiempoIngresadoCorredor, RegistroTiempo } from '../src/patterns/adaptadorTiempo.js';
import { normalizar } from '../src/models/usuarios.js';
import { EJEMPLOS, CARRERAS_TERMINADAS, CORREDORES, conRecorrido } from '../src/api/datosDemostracion.js';

const CLAVE = new URL('../clave-servicio.json', import.meta.url);

function conectar() {
  if (fs.existsSync(CLAVE)) {
    initializeApp({ credential: cert(JSON.parse(fs.readFileSync(CLAVE, 'utf8'))) });
  } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    initializeApp({ credential: applicationDefault() });
  } else {
    console.error(`
Falta la clave de servicio.
  1. Consola de Firebase → ⚙ Configuración del proyecto → Cuentas de servicio
  2. "Generar nueva clave privada"
  3. Guarda el archivo como clave-servicio.json en la raíz del proyecto
     (está en .gitignore: no se sube a git ni a Firebase Hosting).`);
    process.exit(1);
  }
  return { auth: getAuth(), db: getFirestore() };
}

/* ---------- estado ---------- */

async function estado({ auth, db }) {
  const cuentas = (await auth.listUsers(1000)).users;
  const perfiles = await db.collection('usuarios').get();
  const porUid = new Map(perfiles.docs.map((d) => [d.id, d.data()]));
  const admins = perfiles.docs.filter((d) => d.data().rol === 'administrador');

  console.log(`\nCuentas en Firebase Authentication: ${cuentas.length}`);
  for (const c of cuentas) {
    const p = porUid.get(c.uid);
    const rol = p ? (p.rol || 'usuario (perfil antiguo)') : 'sin perfil en Firestore';
    console.log(`  - ${c.email ?? '(sin correo)'}  →  ${rol}${p?.estado === 'suspendido' ? ' · SUSPENDIDA' : ''}`);
  }
  console.log(admins.length
    ? `\nAdministradores: ${admins.map((d) => d.data().correo || d.id).join(', ')}`
    : '\nNo hay ninguna cuenta de administrador.');

  for (const nombre of ['actividades', 'rutas', 'inscripciones', 'notificaciones', 'reportes']) {
    const n = (await db.collection(nombre).count().get()).data().count;
    console.log(`  ${nombre.padEnd(15)} ${n} documento(s)`);
  }
}

/* ---------- hacer-admin ---------- */

async function cuentaPorCorreo(auth, correo) {
  try {
    return await auth.getUserByEmail(correo);
  } catch {
    console.error(`No existe una cuenta con el correo ${correo}. Regístrala primero en la web.`);
    process.exit(1);
  }
}

async function perfilDe(db, cuenta) {
  const ref = db.collection('usuarios').doc(cuenta.uid);
  const snap = await ref.get();
  if (!snap.exists) {
    // Cuentas creadas sin perfil (por ejemplo, con la versión anterior): se crea uno
    const perfil = {
      nombre: cuenta.displayName || cuenta.email.split('@')[0],
      correo: cuenta.email, ciudad: 'Florencia', pais: 'Colombia',
      rol: 'usuario', estado: 'activo', creadoEn: FieldValue.serverTimestamp()
    };
    await ref.set(perfil);
    return { ref, datos: perfil };
  }
  const datos = snap.data();
  // Perfiles antiguos (name/email/city/country): se completan los campos nuevos
  const faltan = {};
  if (!datos.nombre) faltan.nombre = datos.name || cuenta.email.split('@')[0];
  if (!datos.correo) faltan.correo = datos.email || cuenta.email;
  if (!datos.ciudad) faltan.ciudad = datos.city || 'Florencia';
  if (!datos.pais) faltan.pais = datos.country || 'Colombia';
  if (!datos.estado) faltan.estado = 'activo';
  if (!datos.rol) faltan.rol = 'usuario';
  if (Object.keys(faltan).length) await ref.update(faltan);
  return { ref, datos: { ...datos, ...faltan } };
}

async function hacerAdmin({ auth, db }, correo) {
  const cuenta = await cuentaPorCorreo(auth, correo);
  const { ref, datos } = await perfilDe(db, cuenta);
  if (datos.rol === 'administrador') {
    console.log(`${correo} ya es administrador.`);
    return;
  }
  await ref.update({ rol: 'administrador', estado: 'activo' });
  console.log(`Listo: ${correo} ahora es administrador. Cierra sesión y vuelve a entrar en la web.`);
}

/* ---------- datos ---------- */

const slug = (t) => normalizar(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function escribirActividad(db, actividad, corredores, tiempos = null) {
  const ref = db.collection('actividades').doc(`demo-${slug(actividad.nombre)}`);
  actividad.participantes = corredores.map((c) => c.id);
  const lote = db.batch();
  lote.set(ref, {
    ...actividad.aDocumento(),
    creadoEn: FieldValue.serverTimestamp(),
    actualizadoEn: FieldValue.serverTimestamp()
  });
  corredores.forEach((c, i) => {
    let tiempoSegundos = null;
    let ritmoPromedio = null;
    if (tiempos) {
      const r = new RegistroTiempo().registrarMarca(
        new AdaptadorTiempo(new TiempoIngresadoCorredor(tiempos[i])), actividad.distanciaKm);
      tiempoSegundos = r.tiempoTotal;
      ritmoPromedio = r.ritmoPromedio;
    }
    lote.set(db.collection('inscripciones').doc(`${ref.id}_${c.id}`), {
      actividadId: ref.id,
      usuarioId: c.id,
      usuarioNombre: c.nombre,
      activa: true,
      fechaInscripcion: Timestamp.now(),
      tiempoSegundos,
      ritmoPromedio
    });
  });
  await lote.commit();
}

async function cargarDatos({ auth, db }, correo) {
  const cuenta = await cuentaPorCorreo(auth, correo);
  const { datos: perfil } = await perfilDe(db, cuenta);
  const organizador = { creadorId: cuenta.uid, creadorNombre: perfil.nombre };

  const existentes = new Set((await db.collection('actividades').get()).docs
    .filter((d) => !d.id.startsWith('demo-'))
    .map((d) => normalizar(d.data().nombre)));

  // Corredores distintos para cada actividad, rotando la lista
  let desplazamiento = 0;
  const tomar = (n) => {
    const lista = Array.from({ length: Math.min(n, CORREDORES.length) },
      (_, i) => CORREDORES[(desplazamiento + i) % CORREDORES.length]);
    desplazamiento += 7;
    return lista;
  };

  let proximas = 0;
  for (const [tipo, datos, inscritos] of EJEMPLOS) {
    if (existentes.has(normalizar(datos.nombre))) continue; // ya la creó alguien desde la web
    const a = obtenerCreador(tipo).publicarActividad({ ...conRecorrido(datos), ...organizador });
    await escribirActividad(db, a, tomar(Math.min(inscritos, a.cupoMaximo ?? inscritos)));
    proximas++;
    console.log(`  ✓ ${a.nombre} (${inscritos} inscritos)`);
  }

  let terminadas = 0;
  for (const [tipo, datos, tiempos] of CARRERAS_TERMINADAS) {
    const a = obtenerCreador(tipo).crearActividad({ ...conRecorrido(datos), ...organizador, participantes: [] });
    const errores = a.validar({ exigirFechaFutura: false });
    if (errores.length) throw new Error(`${a.nombre}: ${errores.join(' ')}`);
    await escribirActividad(db, a, tomar(tiempos.length), tiempos);
    terminadas++;
    console.log(`  ✓ ${a.nombre} (terminada, ${tiempos.length} tiempos)`);
  }

  console.log(`\nListo: ${proximas} actividades próximas y ${terminadas} terminadas con clasificación,
organizadas por ${perfil.nombre} (${correo}). Si lo ejecutas de nuevo, se actualizan sin duplicarse.`);
}

/* ---------- principal ---------- */

const [comando, correo] = process.argv.slice(2);
const conexion = conectar();
try {
  if (comando === 'estado') await estado(conexion);
  else if (comando === 'hacer-admin' && correo) await hacerAdmin(conexion, correo.trim().toLowerCase());
  else if (comando === 'datos' && correo) await cargarDatos(conexion, correo.trim().toLowerCase());
  else {
    console.log('Uso: npm run admin -- estado | hacer-admin <correo> | datos <correo>');
    process.exitCode = 1;
  }
} catch (error) {
  console.error('Error:', error.message);
  process.exitCode = 1;
}
