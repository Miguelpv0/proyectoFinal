/* ============================================================================
   CONEXIÓN CON FIREBASE
   Se carga desde el CDN oficial de Google (no necesita npm ni bundler).
   ============================================================================ */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

// La apiKey de una app web de Firebase es pública (viaja al navegador de todos).
// Lo que protege los datos son las reglas de seguridad de Firestore.
const firebaseConfig = {
  apiKey: 'AIzaSyDIlYSmsT8E2CY1AFIfuTS9L7n-W-pm9WY',
  authDomain: 'traza-project.firebaseapp.com',
  projectId: 'traza-project',
  storageBucket: 'traza-project.firebasestorage.app',
  messagingSenderId: '66546932504',
  appId: '1:66546932504:web:baf06cc97b6185739b5c6d'
};

const app = initializeApp(firebaseConfig);

export const fbAuth = getAuth(app);   // Usuarios y contraseñas (Firebase Authentication)
export const db = getFirestore(app);  // Base de datos (Cloud Firestore)
