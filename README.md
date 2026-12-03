# 🏃‍♂️ TRAZA - Plataforma de Running & Rutas Deportivas

Plataforma web comunitaria full-stack diseñada para runners que permite trazar rutas en el mapa interactivo, calcular distancias y ritmos estimados, inscribirse en carreras globales y compartir circuitos locales con autenticación y seguridad de nivel empresarial.

---

## 🚀 Inicio Rápido

### Opción 1: Modo Full-Stack (Recomendado con API REST)
1. Instala las dependencias:
   ```bash
   npm install
   ```
2. Inicia el servidor:
   ```bash
   npm start
   ```
3. Abre tu navegador en [http://localhost:3000](http://localhost:3000).

### Opción 2: Modo Frontend Directo
Haz doble clic en [index.html](file:///c:/Users/danie/OneDrive/Desktop/proyectofinal/index.html) para abrirlo directamente en cualquier navegador (Chrome, Edge, Firefox, Safari). La aplicación funciona 100% autónoma con almacenamiento seguro local y activos empaquetados.

---

## 📐 Arquitectura y Módulos del Sistema

### 1. Sistema de Autenticación y Seguridad
- **Navegación Pública:** Cualquier usuario puede explorar la landing, buscar carreras y visualizar rutas sin restricciones.
- **Acceso Protegido e Intercepción Inteligente:** Al intentar **Guardar una Ruta** o **Inscribirse a una Carrera**, el sistema pausa la acción, guarda el estado y abre el modal de autenticación. Al iniciar sesión o registrarse, **completa automáticamente la acción** sin recargar la página.
- **Validación de Contraseña Fuerte:** Frontend y backend exigen mínimo 8 caracteres, al menos 1 letra mayúscula, 1 número y 1 carácter especial (`@$!%*?&#/._-`).
- **Seguridad en Backend:**
  - Hashing seguro con `bcrypt`/`PBKDF2` y sal única de 16 bytes.
  - Generación de **JWT** (JSON Web Tokens) transmitidos por cabecera `Authorization: Bearer` o cookies `HttpOnly; SameSite=Strict`.
  - **Rate Limiting:** Máximo 5 intentos por minuto por IP para mitigar ataques de fuerza bruta.
  - Sanitización estricta contra **Inyección SQL** y **XSS** en todos los campos.

### 2. Estructura de Secciones (UI/UX)
1. **Creador de Rutas en el Mapa:** Trazador interactivo con cálculo en tiempo real de kilómetros y **ritmo runner promedio (5:30 min/km)**.
2. **Sección 1 - Ejemplos de Carreras:** Circuitos fijos de demostración mundial con barras de cupos e inscripción.
3. **Sección 2 - Búsqueda y Filtrado Geográfico:** Buscador por texto y selector por Ciudad / País con chips de ubicación rápida y contador dinámico.
4. **Sección 3 - Rutas Populares:** Listado clasificado automáticamente de mayor a menor número de corredores inscritos (`inscritos_count DESC`).
5. **Sección 4 - Rutas en tu Ciudad:** Rutas creadas por la comunidad local para la ciudad del usuario activo, con estado vacío (*Empty State*) amigable cuando no hay rutas aún.

### 3. Mapa Interactivo (Leaflet.js)
- **Marcador de Salida (A):** Badge verde/neón con la letra **"A"** que se posiciona automáticamente en el primer punto.
- **Marcador de Meta (🏁 B):** Badge rojo con la bandera a cuadros **"🏁"** que se asigna automáticamente al último punto.
- **Puntos Intermedios:** Nodos circulares discretos a lo largo de la trayectoria.
- **Selector de Capas:**
  - 🗺️ **Calles:** OpenStreetMap estándar.
  - 🛰️ **Satélite:** Fotografía aérea global de alta resolución de Esri.
  - 🌲 **Parques:** Capa Humanitarian OSM con relieve y senderos.

---

## 🗄️ Esquema de Base de Datos Relacional (PostgreSQL / SQLite)

```sql
CREATE TABLE users (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  city VARCHAR(100) NOT NULL,
  country VARCHAR(100) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE routes (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  place VARCHAR(150) NOT NULL,
  city VARCHAR(100) NOT NULL,
  country VARCHAR(100) NOT NULL,
  author_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
  distance_km DECIMAL(6,2) NOT NULL,
  capacity INT DEFAULT 50,
  points_json TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE route_participants (
  route_id VARCHAR(50) REFERENCES routes(id) ON DELETE CASCADE,
  user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (route_id, user_id)
);
```

---

## 📡 Endpoints de la API REST

| Método | Endpoint | Autenticación | Descripción |
|---|---|---|---|
| `POST` | `/api/auth/register` | Pública | Registra un nuevo corredor con validación de contraseña |
| `POST` | `/api/auth/login` | Pública | Inicia sesión (Rate-limited, máx 5/min) |
| `POST` | `/api/auth/logout` | Pública | Cierra la sesión y limpia cookies |
| `GET` | `/api/auth/me` | Requerida (JWT) | Retorna los datos del usuario autenticado |
| `GET` | `/api/rutas` | Pública | Lista rutas con filtros (`?ciudad=`, `?pais=`, `?sort=popularidad`) |
| `POST` | `/api/rutas` | Requerida (JWT) | Guarda una nueva ruta trazada |
| `POST` | `/api/rutas/:id/join` | Requerida (JWT) | Inscribe al usuario en una carrera |
| `DELETE` | `/api/rutas/:id/join` | Requerida (JWT) | Cancela la inscripción del usuario |

# Proyecto-Miguel-Traza-Web
