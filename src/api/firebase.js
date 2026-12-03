import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDIlYSmsT8E2CY1AFIfuTS9L7n-W-pm9WY',
  authDomain: 'traza-project.firebaseapp.com',
  projectId: 'traza-project',
  storageBucket: 'traza-project.firebasestorage.app',
  messagingSenderId: '66546932504',
  appId: '1:66546932504:web:baf06cc97b6185739b5c6d'
};

const app = initializeApp(firebaseConfig);

export const fbAuth = getAuth(app);
export const db = getFirestore(app);
