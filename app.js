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

// Proyecto Firebase: registro-de-temas-acc8c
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
const formTitle = document.getElementById("form-title");
const nameInput = document.getElementById("name");
const topicInput = document.getElementById("topic");
const submitBtn = document.getElementById("submitBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const topicsList = document.getElementById("topicsList");
const topicCount = document.getElementById("topicCount");
const emptyState = document.getElementById("emptyState");
const message = document.getElementById("message");
const connectionStatus = document.getElementById("connectionStatus");

let currentUser = null;
let listeningStarted = false;
let editingTopicId = null;
let ownedTopicIds = new Set();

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

function resetEditMode({ clearForm = true } = {}) {
  editingTopicId = null;
  formTitle.textContent = "Registrar mi tema";
  submitBtn.textContent = "Registrar tema";
  cancelEditBtn.classList.add("hidden");

  if (clearForm) {
    topicForm.reset();
  }
}

function beginEdit(id, data) {
  if (!currentUser || data.uid !== currentUser.uid) {
    showMessage("Solo puedes editar el tema que registraste tú.", "error");
    return;
  }

  editingTopicId = id;
  nameInput.value = data.nombre || "";
  topicInput.value = data.tema || "";
  formTitle.textContent = "Editar mi tema";
  submitBtn.textContent = "Guardar cambios";
  cancelEditBtn.classList.remove("hidden");
  clearMessage();

  document.querySelector(".form-panel")?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

  topicInput.focus({ preventScroll: true });
}

async function deleteOwnTopic(id) {
  if (!currentUser) {
    showMessage("No hay una sesión activa con Firebase.", "error");
    return;
  }

  const confirmed = window.confirm("¿Seguro que quieres eliminar tu tema? Esta acción no se puede deshacer.");
  if (!confirmed) return;

  const topicRef = doc(db, "temas", id);

  try {
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(topicRef);

      if (!snapshot.exists()) {
        throw new Error("TOPIC_NOT_FOUND");
      }

      if (snapshot.data().uid !== currentUser.uid) {
        throw new Error("NOT_OWNER");
      }

      transaction.delete(topicRef);
    });

    if (editingTopicId === id) {
      resetEditMode();
    }

    showMessage("Tu tema fue eliminado correctamente.", "success");
  } catch (error) {
    console.error(error);

    if (error.message === "NOT_OWNER" || error.code === "permission-denied") {
      showMessage("Solo puedes eliminar el tema que registraste tú.", "error");
    } else if (error.message === "TOPIC_NOT_FOUND") {
      showMessage("Ese tema ya no existe.", "error");
    } else {
      showMessage("No se pudo eliminar el tema. Inténtalo nuevamente.", "error");
    }
  }
}

function renderTopics(snapshot) {
  topicsList.replaceChildren();
  ownedTopicIds = new Set();

  const total = snapshot.size;
  topicCount.textContent = `${total} ${total === 1 ? "registrado" : "registrados"}`;
  emptyState.classList.toggle("hidden", total > 0);

  snapshot.forEach((item) => {
    const data = item.data();
    const isOwner = Boolean(currentUser && data.uid === currentUser.uid);

    if (isOwner) {
      ownedTopicIds.add(item.id);
    }

    const card = document.createElement("article");
    card.className = `topic-card${isOwner ? " topic-card-own" : ""}`;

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

    if (isOwner) {
      const badge = document.createElement("span");
      badge.className = "owner-badge";
      badge.textContent = "Tu tema";
      nameRow.append(badge);
    }

    const topic = document.createElement("p");
    topic.className = "topic-title";
    topic.textContent = data.tema || "Sin tema";

    content.append(nameRow, topic);
    card.append(avatar, content);

    // Los botones solo se crean en el tema del usuario autenticado actual.
    if (isOwner) {
      const actions = document.createElement("div");
      actions.className = "topic-actions";

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "action-button action-edit";
      editButton.textContent = "Editar";
      editButton.addEventListener("click", () => beginEdit(item.id, data));

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "action-button action-delete";
      deleteButton.textContent = "Eliminar";
      deleteButton.addEventListener("click", () => deleteOwnTopic(item.id));

      actions.append(editButton, deleteButton);
      card.append(actions);
    }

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

  // En el uso normal de la página, cada sesión anónima registra un solo tema.
  if (!editingTopicId && ownedTopicIds.size > 0) {
    showMessage("Ya tienes un tema registrado. Usa el botón Editar en tu tema para cambiarlo.", "error");
    return;
  }

  submitBtn.disabled = true;
  cancelEditBtn.disabled = true;
  submitBtn.textContent = editingTopicId ? "Guardando…" : "Registrando…";

  try {
    const newTopicId = await sha256(temaNormalizado);
    const newTopicRef = doc(db, "temas", newTopicId);

    if (editingTopicId) {
      const oldTopicId = editingTopicId;
      const oldTopicRef = doc(db, "temas", oldTopicId);

      await runTransaction(db, async (transaction) => {
        const oldSnapshot = await transaction.get(oldTopicRef);

        if (!oldSnapshot.exists()) {
          throw new Error("TOPIC_NOT_FOUND");
        }

        const oldData = oldSnapshot.data();
        if (oldData.uid !== currentUser.uid) {
          throw new Error("NOT_OWNER");
        }

        if (newTopicId === oldTopicId) {
          // Mismo tema normalizado: se actualizan nombre y forma de escribir el tema.
          transaction.update(oldTopicRef, {
            nombre,
            tema,
            temaNormalizado
          });
          return;
        }

        // Si cambió el tema, se reserva primero el nuevo ID para evitar duplicados.
        const newSnapshot = await transaction.get(newTopicRef);
        if (newSnapshot.exists()) {
          throw new Error("TOPIC_TAKEN");
        }

        transaction.set(newTopicRef, {
          nombre,
          tema,
          temaNormalizado,
          uid: currentUser.uid,
          creadoEn: serverTimestamp()
        });

        transaction.delete(oldTopicRef);
      });

      resetEditMode();
      showMessage("Tu tema fue actualizado correctamente.", "success");
    } else {
      await runTransaction(db, async (transaction) => {
        const existing = await transaction.get(newTopicRef);

        if (existing.exists()) {
          throw new Error("TOPIC_TAKEN");
        }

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
    }
  } catch (error) {
    console.error(error);

    if (error.message === "TOPIC_TAKEN") {
      showMessage("Ese tema ya fue escogido. Elige uno diferente.", "error");
    } else if (error.message === "NOT_OWNER" || error.code === "permission-denied") {
      showMessage("Firebase rechazó el cambio. Solo puedes modificar tu propio tema.", "error");
    } else if (error.message === "TOPIC_NOT_FOUND") {
      resetEditMode();
      showMessage("El tema que intentabas editar ya no existe.", "error");
    } else {
      showMessage("No se pudo guardar el tema. Revisa tu conexión e inténtalo otra vez.", "error");
    }
  } finally {
    submitBtn.disabled = false;
    cancelEditBtn.disabled = false;
    submitBtn.textContent = editingTopicId ? "Guardar cambios" : "Registrar tema";
  }
});

cancelEditBtn.addEventListener("click", () => {
  resetEditMode();
  clearMessage();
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
