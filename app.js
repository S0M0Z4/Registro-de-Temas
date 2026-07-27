import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import {
  getFirestore,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";
import {
  getAuth,
  onAuthStateChanged,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";

// Configuración real del proyecto Firebase: registro-de-temas-acc8c
const firebaseConfig = {
  apiKey: "AIzaSyCgdXvaE7J87wOUiD09tIXMtkS06VxntiM",
  authDomain: "registro-de-temas-acc8c.firebaseapp.com",
  projectId: "registro-de-temas-acc8c",
  storageBucket: "registro-de-temas-acc8c.firebasestorage.app",
  messagingSenderId: "783811532144",
  appId: "1:783811532144:web:0c939675027d9c306febb5",
  measurementId: "G-SDD9JKVCQQ"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

const topicForm = document.getElementById("topicForm");
const nameInput = document.getElementById("name");
const topicInput = document.getElementById("topic");
const submitBtn = document.getElementById("submitBtn");
const topicsList = document.getElementById("topicsList");
const topicCount = document.getElementById("topicCount");
const emptyState = document.getElementById("emptyState");
const message = document.getElementById("message");
const connectionStatus = document.getElementById("connectionStatus");

let currentUser = null;
let listeningStarted = false;

function normalizeTopic(value) {
  return value
    .trim()
    .toLocaleLowerCase("es-MX")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function getInitials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function setStatus(text, type) {
  connectionStatus.textContent = text;
  connectionStatus.className = `status status-${type}`;
}

function showMessage(text, type) {
  message.textContent = text;
  message.className = `message visible ${type}`;
}

function clearMessage() {
  message.textContent = "";
  message.className = "message";
}

function renderTopics(snapshot) {
  topicsList.replaceChildren();

  const total = snapshot.size;
  topicCount.textContent = `${total} ${total === 1 ? "registrado" : "registrados"}`;
  emptyState.classList.toggle("hidden", total > 0);

  snapshot.forEach((item) => {
    const data = item.data();

    const card = document.createElement("article");
    card.className = "topic-card";

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = getInitials(data.nombre || "?");

    const content = document.createElement("div");
    content.className = "topic-content";

    const name = document.createElement("p");
    name.className = "topic-name";
    name.textContent = data.nombre || "Sin nombre";

    const topic = document.createElement("p");
    topic.className = "topic-title";
    topic.textContent = data.tema || "Sin tema";

    content.append(name, topic);
    card.append(avatar, content);
    topicsList.append(card);
  });
}

function startRealtimeList() {
  if (listeningStarted) return;
  listeningStarted = true;

  const topicsQuery = query(
    collection(db, "temas"),
    orderBy("creadoEn", "desc")
  );

  onSnapshot(
    topicsQuery,
    (snapshot) => {
      renderTopics(snapshot);
      setStatus("En línea", "online");
    },
    (error) => {
      console.error(error);
      setStatus("Error", "error");
      showMessage("No se pudo cargar la lista. Revisa la configuración y las reglas de Firestore.", "error");
    }
  );
}

async function ensureAnonymousSession() {
  return new Promise((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        currentUser = user;
        unsubscribe();
        resolve(user);
        return;
      }

      try {
        await signInAnonymously(auth);
      } catch (error) {
        unsubscribe();
        reject(error);
      }
    });
  });
}

topicForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage();

  const nombre = nameInput.value.trim().replace(/\s+/g, " ");
  const tema = topicInput.value.trim().replace(/\s+/g, " ");
  const temaNormalizado = normalizeTopic(tema);

  if (nombre.length < 2) {
    showMessage("Escribe un nombre válido.", "error");
    nameInput.focus();
    return;
  }

  if (temaNormalizado.length < 3) {
    showMessage("Escribe un tema válido.", "error");
    topicInput.focus();
    return;
  }

  if (!currentUser) {
    showMessage("Aún no hay conexión con Firebase. Recarga la página e inténtalo de nuevo.", "error");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Registrando…";

  try {
    // El ID se deriva del tema normalizado. Así dos personas no pueden
    // reservar el mismo tema aunque cambien mayúsculas, acentos o espacios.
    const topicId = await sha256(temaNormalizado);
    const topicRef = doc(db, "temas", topicId);

    await runTransaction(db, async (transaction) => {
      const existing = await transaction.get(topicRef);

      if (existing.exists()) {
        throw new Error("TOPIC_TAKEN");
      }

      transaction.set(topicRef, {
        nombre,
        tema,
        temaNormalizado,
        uid: currentUser.uid,
        creadoEn: serverTimestamp()
      });
    });

    topicForm.reset();
    showMessage("Tema registrado correctamente.", "success");
  } catch (error) {
    console.error(error);

    if (error.message === "TOPIC_TAKEN") {
      showMessage("Ese tema ya fue escogido. Elige uno diferente.", "error");
    } else if (error.code === "permission-denied") {
      showMessage("Firebase rechazó el registro. Revisa que hayas publicado las reglas y activado el acceso anónimo.", "error");
    } else {
      showMessage("No se pudo registrar el tema. Revisa tu conexión e inténtalo otra vez.", "error");
    }
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Registrar tema";
  }
});

(async function init() {
  try {
    setStatus("Conectando…", "loading");
    await ensureAnonymousSession();
    startRealtimeList();
  } catch (error) {
    console.error(error);
    setStatus("Sin conexión", "error");
    showMessage("No se pudo iniciar Firebase. Verifica firebaseConfig y activa Authentication > Anónimo.", "error");
    submitBtn.disabled = true;
  }
})();
