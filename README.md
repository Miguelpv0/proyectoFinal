# TRAZA — Sistema web para la gestión integral de carreras de running

Plataforma web comunitaria para crear, publicar, buscar e inscribirse en carreras y entrenamientos de running por ciudad o municipio.
Proyecto de Ingeniería de Software II, Universidad de la Amazonia.

## Ejecución

Los módulos de JavaScript no funcionan si abres `index.html` con doble clic. Sirve la carpeta con un servidor local:

```bash
npm install          # solo la primera vez (herramientas de desarrollo)
npm start            # http://localhost:3000
npm test             # pruebas del dominio y de los patrones
npm run lint         # revisión de calidad del código (ESLint)
npm run reglas       # publicar las reglas de seguridad de Firestore
```

### Administrador y datos de demostración (desde la terminal)
Nadie puede registrarse como administrador desde la página. Para eso está `scripts/admin.mjs`, que usa el SDK de administrador de Firebase:

1. Consola de Firebase → Configuración del proyecto → Cuentas de servicio → **Generar nueva clave privada**.
2. Guarda el archivo como `clave-servicio.json` en la raíz del proyecto. Está en `.gitignore` y excluido de Firebase Hosting: **no lo compartas**.
3. Ejecuta:

```bash
npm run admin -- estado                      # cuentas, quién es administrador y cuántos datos hay
npm run admin -- hacer-admin correo@ejemplo   # da el rol de administrador (la cuenta debe existir)
npm run admin -- datos correo@ejemplo         # actividades de Florencia con inscritos y carreras terminadas con tiempos
```

Los datos de demostración (`src/api/datosDemostracion.js`) usan lugares reales de Florencia, Caquetá; los recorridos son aproximados.
También se pueden cargar las actividades próximas desde la web: **Mi perfil → Cargar datos de demostración**.

## Arquitectura

Aplicación web estática con **Firebase**: Authentication para las cuentas y Cloud Firestore para los datos.
JavaScript con módulos nativos del navegador (sin framework ni empaquetador). Cada página tiene su carpeta con su HTML, su CSS y su JS.

```
index.html                        Página de inicio (portada, populares y mi ciudad)
src/
├─ app.js                         Arranque común de las páginas: cabecera, sesión, acciones y datos en tiempo real
├─ api/
│  ├─ firebase.js                 Conexión con Firebase
│  └─ traza.js                    Servicio de datos (única capa que lee y escribe en Firebase)
├─ assets/
│  ├─ styles/                     Estilos compartidos
│  │  ├─ global.css               Punto de entrada: importa los demás
│  │  └─ base, animaciones, botones, formularios, avisos, tarjetas, listas (.css)
│  └─ vendor/leaflet/             Librería de mapas (terceros, sin modificar)
├─ components/                    Piezas reutilizables (JS + CSS)
│  ├─ cabecera/                   Navegación, tema, sesión y campana de notificaciones
│  ├─ iconos/                     Iconos SVG de línea
│  ├─ mapa/                       Trazado y vista del recorrido (Leaflet)
│  └─ navegacion/                 Guía paso a paso: simulación del recorrido y GPS, con voz
├─ hooks/                         Estado y comportamiento compartido
│  ├─ estado.js                   Estado de la página y aviso de cambios
│  ├─ sesion.js                   Sesión, páginas protegidas y notificaciones
│  └─ acciones.js                 Botones de acción (delegación de eventos)
├─ models/                        Clases del dominio
│  ├─ usuarios.js                 Usuario, UsuarioRegistrado, Administrador
│  ├─ inscripcion.js              Inscripcion y reglas de inscripción y retiro
│  ├─ rutaMapa.js                 RutaMapa (recorrido y distancia)
│  └─ guiaRuta.js                 GuiaRuta (posición en la ruta, giros, desvío y llegada)
├─ patterns/                      Patrones de diseño
│  ├─ factoryActividad.js         Factory Method + jerarquía Actividad
│  ├─ adaptadorTiempo.js          Adapter + RegistroTiempo
│  └─ observer.js                 IObservador / ISujetoActividad
├─ pages/                         Una carpeta por página: nombre.html + nombre.css + nombre.js
│  ├─ inicio/                     (su HTML es el index.html de la raíz)
│  ├─ buscar/                     RF-06 búsqueda por ciudad o municipio
│  ├─ crear/                      RF-03, RF-04 crear y editar actividades
│  ├─ actividad/                  RF-09 detalle, participantes, tiempos y clasificación
│  ├─ perfil/                     RF-10 perfil, historial y notificaciones
│  ├─ admin/                      Supervisión de publicaciones y usuarios
│  └─ acceso/                     RF-01, RF-02 crear cuenta e iniciar sesión
├─ routes/rutas.js                Direcciones de las páginas y parámetros (?id=, ?ciudad=...)
├─ templates/plantillas.js        Fragmentos HTML (tarjetas, botones, listas)
├─ themes/
│  ├─ variables.css               Colores de cada tema
│  ├─ tema.js                     Selector de tema
│  └─ tema-inicial.js             Aplica el tema guardado antes de pintar
├─ utils/utilidades.js            DOM, avisos, almacenamiento local y mensajes de error
└─ validators/acceso.js           Reglas de contraseña, datos de registro y límite de intentos
tests/                            Pruebas (node:test)
docs/                             Documento del proyecto
firestore.rules                   Reglas de seguridad (permisos reales del sistema)
eslint.config.js                  Revisión de calidad del código
```

Dependencias entre capas (sin ciclos): `pages → components / hooks / templates → api → models / patterns`.
Los patrones, el modelo y los validadores no dependen de Firebase ni del navegador, por eso se pueden probar con `npm test`.

### Equivalencia con la estructura de referencia (Vite + React)

| Referencia | En TRAZA | Nota |
|---|---|---|
| `src/api` | `src/api` | Firebase en lugar de un API REST |
| `src/assets` | `src/assets` | Estilos compartidos y Leaflet |
| `src/components` | `src/components` | Cabecera y mapa |
| `src/hooks` | `src/hooks` | Estado, sesión y acciones (sin React) |
| `src/pages` | `src/pages` | Una carpeta por página con HTML, CSS y JS |
| `src/routes` | `src/routes` | Varias páginas HTML en lugar de un enrutador |
| `src/templates` | `src/templates` | Plantillas HTML en cadenas |
| `src/themes` | `src/themes` | Temas con variables CSS |
| `src/utils`, `src/validators` | iguales | |
| `src/app.tsx`, `src/main.tsx` | `src/app.js` | Cada página tiene su propio punto de entrada |
| `biome.json` | `eslint.config.js` | |
| `index.html`, `package.json`, `.gitignore`, `readme.md` | iguales | |
| `@types`, `vite-env.d.ts`, `tailwind.config.ts`, `.env` | no aplican | No se usa TypeScript, Vite ni Tailwind; la configuración web de Firebase es pública |
| — | `src/models`, `src/patterns` | Añadidas: dominio y patrones del documento del proyecto |

## Patrones de diseño

| Patrón | Clasificación | Dónde | Uso en TRAZA |
|---|---|---|---|
| **Factory Method** | Creacional | `src/patterns/factoryActividad.js` | `CreadorActividad` y sus subclases (`CreadorCarreraRecreativa`, `CreadorCompetenciaOficial`, `CreadorEntrenamientoGrupal`) crean la actividad concreta según el tipo elegido en el formulario. |
| **Adapter** | Estructural | `src/patterns/adaptadorTiempo.js` | `AdaptadorTiempo` convierte el tiempo escrito por el corredor (`1:05:30`, `45:10`, `45m 10s`) a segundos, el formato que usa `RegistroTiempo`. |
| **Observer** | Comportamiento | `src/patterns/observer.js`, `Actividad`, `UsuarioRegistrado` | Cuando el creador edita datos importantes o cancela una actividad, `Actividad` (sujeto) avisa a cada `UsuarioRegistrado` inscrito (observador), y el aviso queda como notificación. |

## Requerimientos funcionales implementados

| ID | Requerimiento | Implementación |
|---|---|---|
| RF-01 | Registrar cuenta | `registrarCuenta()`. Perfil con rol `usuario` y estado `activo`. |
| RF-02 | Iniciar sesión | `iniciarSesion()`. Firebase recuerda la sesión. |
| RF-03 | Crear y publicar carreras | Formulario y Factory Method. Recorrido opcional en el mapa. |
| RF-04 | Editar carreras propias | Solo el creador. Avisa a los inscritos (Observer). |
| RF-05 | Cancelar carreras propias | Cambia el estado a `cancelada` (no se borra) y avisa a los inscritos. |
| RF-06 | Buscar actividades | Por ciudad o municipio (sin distinguir tildes) y por tipo. |
| RF-07 | Inscribirse | Valida disponibilidad, cupo e inscripción previa. |
| RF-08 | Retirarse | Antes de que empiece la actividad y sin tiempo registrado. |
| RF-09 | Consultar participantes | Página de detalle de la actividad. |
| RF-10 | Perfil e historial | Mis actividades, inscripciones, historial y notificaciones. |
| — | Registrar tiempo y clasificación | Solo inscritos y cuando la actividad terminó (Adapter). |
| — | Administración | Suspender o restablecer publicaciones, atender reportes, suspender o reactivar usuarios. |

## Modelo de datos (Cloud Firestore)

| Colección | Documento | Contenido |
|---|---|---|
| `usuarios` | `{uid}` | nombre, correo, ciudad, pais, rol, estado |
| `actividades` | `{id}` | tipo, nombre, descripcion, fecha, hora, ciudad, pais, puntoEncuentro, distanciaKm, cupoMaximo, urlImagen, estado, creadorId, participantes[], ruta, más el campo propio del tipo (nivelDificultad / categoria / enfoque) |
| `inscripciones` | `{idActividad}_{uid}` | actividadId, usuarioId, usuarioNombre, activa, fechaInscripcion, tiempoSegundos, ritmoPromedio |
| `notificaciones` | `{id}` | usuarioId, actividadId, mensaje, leida |
| `reportes` | `{id}` | actividadId, usuarioId, motivo, atendido |
