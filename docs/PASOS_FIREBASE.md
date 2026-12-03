# TRAZA: paso en Firebase para el dueño del proyecto

La web nueva de TRAZA guarda sus datos en colecciones nuevas de Firestore (`actividades`, `inscripciones`, `notificaciones` y `reportes`). Firebase todavía tiene publicadas las reglas de la versión anterior, que no permiten usar esas colecciones. Por eso la web solo muestra 2 carreras y no deja guardar nada.

Solo lo puede hacer quien tiene permisos sobre el proyecto **traza-project**. Toma unos 2 minutos y no borra ningún dato.

Necesitas el archivo **`firestore.rules`** que te envió tu compañero.

## Publicar las reglas de seguridad

1. Entra a <https://console.firebase.google.com> y abre **traza-project**.
2. En el menú de la izquierda: **Compilación → Firestore Database**.
3. Abre la pestaña **Reglas**.
4. Borra todo el texto que aparece en el editor.
5. Abre `firestore.rules` con un editor de texto (Bloc de notas o VS Code), selecciona **todo** con Ctrl + A y cópialo.
   - La primera línea debe ser `rules_version = '2';`.
   - La última línea debe ser `}`.
6. Pégalo en el editor de la consola y pulsa **Publicar**.
7. Debe aparecer el aviso "Reglas publicadas". Si sale un error de sintaxis, casi siempre es porque se copió incompleto: repite el punto 5.

Con eso basta: avísale a tu compañero que ya está.
