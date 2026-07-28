import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import {
  getFirestore,
  collection,
  deleteDoc,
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
const cancelEditBtn = document.getElementById("cancelEditBtn");
const topicsList = document.getElementById("topicsList");
const topicCount = document.getElementById("topicCount");
const emptyState = document.getElementById("emptyState");
const message = document.getElementById("message");
const connectionStatus = document.getElementById("connectionStatus");
const formTitle = document.getElementById("form-title");

let currentUser = null;
let listeningStarted = false;
let editingDocId = null;
let latestDocs = [];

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
  return parts.slice(0, 2).map((part) => part[0].toUpperCase()).join("");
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

function getMyTopic() {
  if (!currentUser) return null;
  return latestDocs.find(({ data }) => data.uid === currentUser.uid) || null;
}

function resetFormMode() {
  editingDocId = null;
  topicForm.reset();
  formTitle.textContent = "Registrar mi tema";
  submitBtn.textContent = "Registrar tema";
  cancelEditBtn.classList.add("hidden");
  clearMessage();
}

function startEdit(id, data) {
  editingDocId = id;
  nameInput.value = data.nombre || "";
  topicInput.value = data.tema || "";
  formTitle.textContent = "Editar mi tema";
  submitBtn.textContent = "Guardar cambios";
  cancelEditBtn.classList.remove("hidden");
  clearMessage();
  topicForm.scrollIntoView({ behavior: "smooth", block: "center" });
  nameInput.focus();
}

async function removeOwnTopic(id, data) {
  if (!currentUser || data.uid !== currentUser.uid) return;

  const confirmed = window.confirm(`¿Seguro que quieres eliminar tu tema “${data.tema}”?`);
  if (!confirmed) return;

  try {
    await deleteDoc(doc(db, "temas", id));
    if (editingDocId === id) resetFormMode();
    showMessage("Tu tema fue eliminado correctamente.", "success");
  } catch (error) {
    console.error(error);
    if (error.code === "permission-denied") {
      showMessage("Firebase no permitió eliminar el tema. Publica las reglas actualizadas.", "error");
    } else {
      showMessage("No se pudo eliminar el tema. Inténtalo de nuevo.", "error");
    }
  }
}

function makeActionButton(text, className, handler) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `topic-action-button ${className}`;
  button.textContent = text;
  button.addEventListener("click", handler);
  return button;
}

function renderTopics(snapshot) {
  topicsList.replaceChildren();
  latestDocs = [];

  const total = snapshot.size;
  topicCount.textContent = `${total} ${total === 1 ? "registrado" : "registrados"}`;
  emptyState.classList.toggle("hidden", total > 0);

  snapshot.forEach((item) => {
    const data = item.data();
    latestDocs.push({ id: item.id, data });

    const card = document.createElement("article");
    card.className = "topic-card";

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = getInitials(data.nombre || "?");

    const content = document.createElement("div");
    content.className = "topic-content";

    const nameRow = document.createElement("div");
    nameRow.className = "topic-name-row";

    const name = document.createElement("p");
    name.className = "topic-name";
    name.textContent = data.nombre || "Sin nombre";
    nameRow.append(name);

    const isMine = Boolean(currentUser && data.uid === currentUser.uid);
    if (isMine) {
      const badge = document.createElement("span");
      badge.className = "mine-badge";
      badge.textContent = "Tu tema";
      nameRow.append(badge);
      card.classList.add("topic-card-mine");
    }

    const topic = document.createElement("p");
    topic.className = "topic-title";
    topic.textContent = data.tema || "Sin tema";

    content.append(nameRow, topic);
    card.append(avatar, content);

    if (isMine) {
      const actions = document.createElement("div");
      actions.className = "topic-actions";

      const editButton = makeActionButton("Editar", "edit-button", () => startEdit(item.id, data));
      const deleteButton = makeActionButton("Eliminar", "delete-button", () => removeOwnTopic(item.id, data));

      actions.append(editButton, deleteButton);
      card.append(actions);
    }

    topicsList.append(card);
  });
}

function startRealtimeList() {
  if (listeningStarted) return;
  listeningStarted = true;

  const topicsQuery = query(collection(db, "temas"), orderBy("creadoEn", "desc"));

  onSnapshot(
    topicsQuery,
    (snapshot) => {
      renderTopics(snapshot);
      setStatus("En línea", "online");
    },
    (error) => {
      console.error(error);
      setStatus("Error", "error");
      showMessage("No se pudo cargar la lista. Revisa las reglas de Firestore.", "error");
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

cancelEditBtn.addEventListener("click", resetFormMode);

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
    showMessage("Aún no hay conexión con Firebase. Recarga la página.", "error");
    return;
  }

  if (!editingDocId) {
    const myTopic = getMyTopic();
    if (myTopic) {
      showMessage("Ya registraste un tema. Usa el botón Editar de tu registro.", "error");
      return;
    }
  }

  submitBtn.disabled = true;
  submitBtn.textContent = editingDocId ? "Guardando…" : "Registrando…";

  try {
    const newTopicId = await sha256(temaNormalizado);
    const newTopicRef = doc(db, "temas", newTopicId);

    if (!editingDocId) {
      await runTransaction(db, async (transaction) => {
        const existing = await transaction.get(newTopicRef);
        if (existing.exists()) throw new Error("TOPIC_TAKEN");

        transaction.set(newTopicRef, {
          nombre,
          tema,
          temaNormalizado,
          uid: currentUser.uid,
          creadoEn: serverTimestamp()
        });
      });

      topicForm.reset();
      showMessage("Tema registrado correctamente.", "success");
      return;
    }

    const oldTopicRef = doc(db, "temas", editingDocId);

    await runTransaction(db, async (transaction) => {
      const oldSnapshot = await transaction.get(oldTopicRef);
      if (!oldSnapshot.exists()) throw new Error("TOPIC_NOT_FOUND");
      if (oldSnapshot.data().uid !== currentUser.uid) throw new Error("NOT_OWNER");

      if (newTopicId === editingDocId) {
        transaction.update(oldTopicRef, {
          nombre,
          tema,
          temaNormalizado,
          uid: currentUser.uid,
          creadoEn: oldSnapshot.data().creadoEn
        });
        return;
      }

      const newSnapshot = await transaction.get(newTopicRef);
      if (newSnapshot.exists()) throw new Error("TOPIC_TAKEN");

      transaction.delete(oldTopicRef);
      transaction.set(newTopicRef, {
        nombre,
        tema,
        temaNormalizado,
        uid: currentUser.uid,
        creadoEn: serverTimestamp()
      });
    });

    resetFormMode();
    showMessage("Cambios guardados correctamente.", "success");
  } catch (error) {
    console.error(error);

    if (error.message === "TOPIC_TAKEN") {
      showMessage("Ese tema ya fue escogido. Elige uno diferente.", "error");
    } else if (error.message === "NOT_OWNER") {
      showMessage("No puedes editar el tema de otra persona.", "error");
    } else if (error.code === "permission-denied") {
      showMessage("Firebase rechazó el cambio. Publica las reglas nuevas de Firestore.", "error");
    } else {
      showMessage("No se pudo guardar. Revisa tu conexión e inténtalo otra vez.", "error");
    }
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = editingDocId ? "Guardar cambios" : "Registrar tema";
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
    showMessage("No se pudo iniciar Firebase. Verifica Authentication > Anónimo.", "error");
    submitBtn.disabled = true;
  }
})();
