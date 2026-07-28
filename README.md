# Registro de temas con Firebase

Página sencilla y responsiva para que cada compañero registre su nombre y tema, mientras todos ven en tiempo real los temas que ya fueron escogidos.

## Qué hace

- Nombre + tema.
- Lista en tiempo real con Firestore.
- Evita registrar el mismo tema dos veces, ignorando mayúsculas, acentos y espacios extra.
- Autenticación anónima: nadie necesita crear una cuenta.
- Sin backend propio; funciona en GitHub Pages.
- Diseño responsive para celular.

## 1. Crear el proyecto en Firebase

1. Entra a Firebase Console y crea un proyecto.
2. Agrega una aplicación **Web**.
3. Copia el objeto `firebaseConfig` que Firebase te muestra.
4. Abre `app.js` y sustituye los valores de ejemplo dentro de `firebaseConfig`.

## 2. Crear Firestore

1. En Firebase Console abre **Firestore Database**.
2. Crea la base de datos.
3. No necesitas crear manualmente la colección `temas`; la página la creará al registrar el primer tema.

## 3. Activar Authentication anónimo

1. Abre **Authentication**.
2. En **Sign-in method / Método de acceso**, activa **Anonymous / Anónimo**.

## 4. Publicar las reglas

En Firestore > **Rules / Reglas**, sustituye el contenido por el archivo `firestore.rules` de este proyecto y pulsa **Publish / Publicar**.

Estas reglas permiten leer y crear registros autenticados, pero bloquean edición y eliminación desde la página pública.

## 5. Subir a GitHub Pages

Sube estos archivos a tu repositorio:

- `index.html`
- `styles.css`
- `app.js`

Después ve a:

**GitHub > Settings > Pages > Deploy from a branch > main > /root > Save**

GitHub te mostrará la dirección pública de la página.

## Estructura de Firestore

Colección: `temas`

Cada documento guarda algo parecido a:

```text
nombre: "Eric Somoza"
tema: "Arquitectura de software"
temaNormalizado: "arquitectura de software"
uid: "..."
creadoEn: timestamp
```

El ID del documento se calcula a partir del tema normalizado para impedir que dos registros utilicen el mismo tema.

## Nota

La página usa Firebase JavaScript SDK mediante módulos del navegador para que no tengas que instalar npm ni compilar nada antes de publicarla en GitHub Pages.

## Editar y eliminar el tema propio

La app identifica al dueño de cada registro mediante el `uid` de Firebase Authentication anónimo.
Solo el usuario cuyo `uid` coincide con el del documento ve los botones **Editar** y **Eliminar**.
Las reglas de Firestore también impiden modificar o borrar registros de otros usuarios.

Importante: una sesión anónima identifica al navegador/dispositivo. Si se borran los datos del navegador o se abre la página desde otro dispositivo, Firebase crea otro UID y ese dispositivo no será reconocido como dueño del registro anterior.
