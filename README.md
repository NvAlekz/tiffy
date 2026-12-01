# Tiffy

<p align="center">
  <img src="docs/logo.png" alt="Tiffy Logo" width="120" height="120">
</p>

<p align="center">
  <strong>Ventana flotante stealth para Windows: notas rápidas, imágenes en tiempo real, chat con IA consciente de pantalla y actualizaciones OTA.</strong>
</p>

<p align="center">
  <a href="#-características"><strong>Características</strong></a> •
  <a href="#-tech-stack"><strong>Tech Stack</strong></a> •
  <a href="#-arquitectura"><strong>Arquitectura</strong></a> •
  <a href="#-instalación-y-uso"><strong>Instalación</strong></a> •
  <a href="#-atajos-de-teclado"><strong>Atajos</strong></a> •
  <a href="#-seguridad-y-privacidad"><strong>Privacidad</strong></a> •
  <a href="#-build-y-distribución"><strong>Build</strong></a>
</p>

---

## ✨ Características

| Feature | Descripción |
|---------|-------------|
| **🪟 Ventana stealth** | Frameless 380×550, siempre visible (`Always on Top`), fuera de barra de tareas y `Alt+Tab`, `type: 'toolbar'` |
| **🛡️ Invisible a capturas** | `setContentProtection(true)` → `WDA_EXCLUDEFROMCAPTURE` en Windows 10 2004+. No aparece en Zoom, Teams, Discord, OBS, Game Bar, PrintScreen |
| **⚡ Tiempo real** | Firebase Realtime Database — latencia < 100 ms típica, salas privadas por código + alias |
| **🖼️ Imágenes comprimidas** | WebP adaptativo en canvas (máx 1000px, calidad 0.75), drag & drop + paste (Ctrl+V) como Base64 |
| **🤖 Chat con IA (Gemini 2.5 Flash)** | Pestaña dedicada, envía texto + captura de pantalla (inline_data), historial de sesión, toggle "ver pantalla" |
| **👻 Modo fantasma** | `setIgnoreMouseEvents(clickThrough, { forward: true })` — clics atraviesan + banner visual "Clics atravesando" |
| **🎚️ Opacidad adaptable** | Ciclo 100% → 75% → 45% → 20% |
| **🌈 5 temas oscuros** | *Obsidian*, *Emerald*, *Cybernetic*, *Crimson*, *Amber* — glassmorphism, guardados en `localStorage` |
| **🔄 OTA Auto-Update** | Escucha `system/update` en Firebase, modal flotante con progreso, descarga `.exe` siguiendo redirects, instala y reinicia |
| **👑 Panel Admin** | En Ajustes → PIN (default `1234`) → publicar versión, changelog, URL descarga, notificar a todos |
| **⌨️ 6 atajos globales rebindeables** | Funcionan incluso con ventana oculta, persistidos en `localStorage` |
| **🔒 Arquitectura segura** | `contextIsolation`, `sandbox`, `nodeIntegration: false`, CSP en producción, preload mínimo |

---

## 🛠 Tech Stack

| Capa | Tecnología |
|------|------------|
| **Desktop** | Electron 45 (latest stable) |
| **Frontend** | React 19 + Vite 8 |
| **Estilos** | Tailwind CSS 4 (JIT) + CSS Variables para temas |
| **Iconos** | Lucide React |
| **Backend** | Firebase Realtime Database (SDK modular v13) |
| **IA** | Gemini 2.5 Flash via REST API (`fetch` nativo) |
| **Build** | electron-builder (portable `.exe` x64) |
| **Lint/Format** | ESLint + Prettier (config incluido) |

---

## 🏗 Arquitectura

```
┌─────────────────────────────────────────────────────────────────┐
│                        PROCESS: MAIN                            │
│  electron/main.js                                               │
│  ├─ BrowserWindow (380×550, frameless, transparent, toolbar)   │
│  ├─ setContentProtection(true)  ← WDA_EXCLUDEFROMCAPTURE        │
│  ├─ setAlwaysOnTop(true, 'screen-saver')                        │
│  ├─ Global Shortcuts (6, rebindeables, funcionan ocultos)       │
│  ├─ IPC Handlers:                                               │
│  │   ├─ capture-screen → desktopCapturer (1280×720, JPEG 75%)  │
│  │   ├─ install-update → download + shell.openPath + app.quit() │
│  │   ├─ update-shortcuts → globalShortcut.unregisterAll + register │
│  │   └─ copy-text/image, opacity, theme, ghost, hide, quit      │
│  └─ contextBridge → preload.js                                  │
└─────────────────────────────────────────────────────────────────┘
                              │ IPC (contextBridge)
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      PROCESS: RENDERER                          │
│  src/                                                           │
│  ├─ App.jsx          → Routing: Setup → Join → Dual Tabs       │
│  ├─ components/      → TitleBar, FriendChat, AIChat, Settings, │
│  │                    Lightbox, Composer, MessageList, Toast    │
│  ├─ hooks/           → useDesktopBridge, useRoomMessages,      │
│  │                    useShortcuts, useSettings, useUpdateChecker │
│  ├─ lib/             → firebase, messages, images, storage,    │
│  │                    gemini, constants, utils                  │
│  └─ styles.css       → Tailwind + CSS Variables (5 temas)      │
└─────────────────────────────────────────────────────────────────┘
                              │ Firebase SDK (modular)
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    FIREBASE REALTIME DATABASE                   │
│  rooms/{roomCode}/                                              │
│  ├─ messages/     ← .read/.write=true, .indexOn=createdAt       │
│  │   └─ $msg     ← .validate estricta (text ≤4000, img ≤1.5MB) │
│  └─ commands/    ← .read/.write=true, capture_request          │
│      └─ $cmd     ← .validate (type, requestedBy, timestamp)    │
│  system/update/  ← .read/.write=true, OTA updates              │
└─────────────────────────────────────────────────────────────────┘
```

### Flujo de datos

```
Usuario A                          Usuario B
   │                                 │
   ├─ Escribe nota / pega imagen    │
   │                                 │
   ▼                                 ▼
Compresión WebP (canvas)      ◄──►  Firebase RTDB
   │                                 │
   ├─ push({type, text/image,      │
   │     alias, senderId,           │  onValue(rooms/{code}/messages)
   │     createdAt: serverTime})    │       │
   │                                 │       ▼
   │                                 │  Render MessageList
   │                                 │  (rise animation)
   │                                 │
   └────────────── Real-time ────────┘

IA Chat (Gemini):
┌──────────────────────────────────────────────────────────────┐
│  Usuario → Texto + Imagen (Base64 inline_data)               │
│       ↓ POST https://generativelanguage.googleapis.com/...   │
│  Gemini 2.5 Flash → Respuesta formateada                     │
│       ↓                                                      │
│  Render en burbuja con botón Copy, zoom en imágenes          │
└──────────────────────────────────────────────────────────────┘
```

---

## 🚀 Instalación y uso

### Prerrequisitos

- **Windows 10 versión 2004+** / **Windows 11** (para `WDA_EXCLUDEFROMCAPTURE`)
- **Node.js 22.12+** (LTS recomendado)
- Cuenta **Firebase** (plan Spark gratuito basta)
- **API Key de Gemini** (opcional, para chat IA) — [Google AI Studio](https://aistudio.google.com/apikey)

---

### 1. Clonar y dependencias

```powershell
git clone https://github.com/TU_USUARIO/tiffy.git
cd tiffy
npm install
```

> `npm install` ejecuta `postinstall: install-electron` automáticamente.

---

### 2. Configurar Firebase

1. **Crear proyecto** en [Firebase Console](https://console.firebase.google.com/)
2. **Build → Realtime Database** → **Crear base de datos**
   - Ubicación: `us-central1` (o la más cercana)
   - Modo: **Modo de prueba** (cambiarás las reglas después)
3. **⚙️ Configuración del proyecto → Tus apps** → **Web (`</>`)**
   - Nombre: `Tiffy Desktop`
   - Copiar `firebaseConfig`
4. **Publicar reglas** (pestaña **Reglas**):

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "rooms": {
      "$room": {
        "messages": {
          ".read": true,
          ".write": true,
          ".indexOn": ["createdAt"],
          "$message": {
            ".validate": "newData.hasChildren(['alias','senderId','type','createdAt']) && newData.child('alias').isString() && newData.child('alias').val().length > 0 && newData.child('alias').val().length <= 24 && newData.child('senderId').isString() && newData.child('senderId').val().length > 0 && newData.child('senderId').val().length <= 64 && newData.child('createdAt').isNumber() && ((newData.child('type').val() === 'text' && newData.child('text').isString() && newData.child('text').val().length <= 4000) || (newData.child('type').val() === 'image' && newData.child('image/dataUrl').isString() && newData.child('image/dataUrl').val().length <= 1500000 && newData.child('image/width').isNumber() && newData.child('image/height').isNumber()))"
          }
        },
        "commands": {
          ".read": true,
          ".write": true,
          "$command": {
            ".validate": "newData.hasChildren(['type','requestedBy','timestamp']) && newData.child('type').isString() && newData.child('type').val() === 'capture_request' && newData.child('requestedBy').isString() && newData.child('requestedBy').val().length > 0 && newData.child('timestamp').isNumber()"
          }
        }
      }
    },
    "system": {
      "update": {
        ".read": true,
        ".write": true,
        ".validate": "newData.hasChildren(['version','changelog','downloadUrl','updatedAt']) && newData.child('version').isString() && newData.child('changelog').isString() && newData.child('downloadUrl').isString() && newData.child('updatedAt').isNumber()"
      }
    }
  }
}
```

> ⚠️ **Importante**: Sin estas reglas, la app mostrará `permission_denied`.

---

### 3. Variables de entorno

```powershell
Copy-Item .env.example .env.local
```

Edita `.env.local` con **tus valores**:

```dotenv
# Firebase (requerido)
VITE_FIREBASE_API_KEY=AIzaSy...
VITE_FIREBASE_AUTH_DOMAIN=tu-proyecto.firebaseapp.com
VITE_FIREBASE_DATABASE_URL=https://tu-proyecto-default-rtdb.firebaseio.com
VITE_FIREBASE_PROJECT_ID=tu-proyecto
VITE_FIREBASE_APP_ID=1:123456789012:web:abcdef123456

# Gemini AI (opcional - para chat IA)
VITE_GEMINI_API_KEY=tu-gemini-api-key

# Admin PIN para OTA updates (default: 1234)
VITE_ADMIN_PIN=1234
```

> **Nunca comitees `.env.local`** — está en `.gitignore`.

---

### 4. Desarrollo (Hot Reload)

```powershell
npm run dev
```

- Vite en `http://127.0.0.1:5173/`
- Electron carga esa URL con `VITE_DEV_SERVER_URL`
- Cambios en `src/` → recarga instantánea

---

### 5. Producción

```powershell
# Compilar renderer
npm run build

# Ejecutar build de producción
npm run start

# Generar portable .exe (release/Tiffy-1.0.0-portable.exe)
npm run dist:win
```

---

## ⌨️ Atajos de teclado (Globales, Rebindeables)

| Atajo por defecto | Acción | ID interno |
|-------------------|--------|------------|
| `Ctrl + Shift + H` | **Ocultar / Mostrar** (`showInactive` — no roba foco) | `toggleWindow` |
| `Ctrl + Shift + J` | **Modo fantasma** — clics atraviesan + banner | `toggleGhost` |
| `Ctrl + Shift + O` | **Ciclo opacidad** — 100% → 75% → 45% → 20% | `cycleOpacity` |
| `Ctrl + Shift + I` | **Capturar y preguntar a IA** — abre pestaña IA, adjunta pantalla | `captureAskAI` |
| `Ctrl + Shift + S` | **Enviar captura a chat** — captura silenciosa, comprime, envía a `rooms/{room}/messages` | `captureSelfToChat` |
| `Ctrl + Shift + R` | **Pedir captura remota** — escribe `capture_request` a `rooms/{room}/commands` | `captureRemoteToChat` |

> Se registran al arrancar y se desregistran en `will-quit`. Funcionan **incluso con la ventana oculta**.

### Dentro de la app

| Tecla | Acción |
|-------|--------|
| `Enter` | Enviar mensaje (Chat Amigo / IA) |
| `Shift + Enter` | Salto de línea |
| `Ctrl + V` | Pegar imagen (ambos chats) |
| Drag & Drop | Soltar archivo de imagen (ambos chats) |
| `Esc` | Cerrar modales / Lightbox |

### Personalizar atajos

1. Abre **Ajustes** (⚙️ en TitleBar o menú `···`)
2. Haz clic en el atajo que quieras cambiar
3. Presiona la nueva combinación (ej: `Ctrl+Alt+K`)
4. Se guarda automáticamente en `localStorage` y se recarga en caliente

---

## 🎨 Temas (5 paletas dark glass)

| Tema | Color principal | Uso recomendado |
|------|-----------------|-----------------|
| **Obsidian** | `#35dfb2` (Mint) | Default, bajo en luz |
| **Emerald** | `#34d399` (Verde) | Naturaleza, enfoque |
| **Cybernetic** | `#00d4ff` (Cian) | Noche, gaming |
| **Crimson** | `#f43f5e` (Rosa) | Alerta, creatividad |
| **Amber** | `#fbbf24` (Ámbar) | Calidez, lectura |

Se cambian desde el **TitleBar** → icono de controles deslizantes. Persisten en `localStorage`.

---

## 🤖 Chat con IA (Gemini 2.5 Flash)

### Cómo funciona
1. Pestaña **IA** en el TitleBar
2. Escribe tu pregunta
3. **Toggle "Compartir pantalla"**: ON = adjunta captura automática al enviar
4. Botón **📷 Ver pantalla ahora**: captura manual inmediata
5. Respuesta formateada con botones **Copy** y **Zoom** en imágenes

### Configuración
- **API Key**: En Ajustes → "API Key de Gemini" (se guarda en `localStorage`, no en `.env`)
- **Obtener key**: [Google AI Studio](https://aistudio.google.com/apikey) → Create API Key
- **Modelo**: `gemini-2.5-flash` (rápido, 1M tokens contexto)

### Límites
- Imagen: max 1000px, WebP 0.75 calidad, Base64 inline_data
- Historial: se envía completo cada turno (hasta límite de tokens)
- Clear Chat: botón 🗑️ en composer

---

## 🔄 OTA Auto-Update (1-Click)

### Para usuarios
1. La app escucha `system/update` en Firebase en tiempo real
2. Si `remote.version > local.version` (semver) y no fue descartada:
   - Trae ventana al frente (`showInactive`)
   - Modal flotante: "Nueva actualización vX.X.X" + changelog
   - Botones: **Actualizar ahora** / **Luego**
3. Al clickar **Actualizar ahora**:
   - Descarga `.exe` a `%TEMP%` siguiendo redirects 301/302
   - Barra de progreso en modal
   - `shell.openPath(filePath)` → `app.quit()`

### Para admins (Publicar versión)
1. **Ajustes** → Sección colapsable **"Publicar Nueva Versión (Admin)"**
2. Introduce **PIN** (default `1234`, configurable en `.env` → `VITE_ADMIN_PIN`)
3. Campos:
   - **Versión**: ej. `1.1.0` (semver)
   - **Changelog**: notas de la versión
   - **URL descarga**: enlace directo al `.exe` (GitHub Releases, S3, etc.)
4. Botón **"Notificar a todos"** → escribe en `system/update`

> La URL de descarga debe servir el archivo directamente (no página HTML). GitHub Releases funciona con `https://github.com/user/repo/releases/download/v1.1.0/Tiffy-1.1.0-portable.exe`

---

## 🔒 Seguridad y privacidad

| Capa | Medida |
|------|--------|
| **Captura de pantalla** | `BrowserWindow.setContentProtection(true)` → `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` en Windows 10 2004+. Bloquea capturas por software (Zoom, Teams, Discord, OBS, Game Bar, PrintScreen). **No bloquea** cámaras externas ni miradas físicas. |
| **Barra de tareas / Alt+Tab** | `skipTaskbar: true`, `type: 'toolbar'` |
| **Siempre arriba** | `setAlwaysOnTop(true, 'screen-saver')` — por encima de ventanas normales y juegos en ventana sin bordes |
| **Aislamiento Electron** | `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `devTools: false` (prod), navegación externa bloqueada |
| **CSP (Producción)** | Inyectada por Vite solo en build: `default-src 'self'; script-src 'self'; connect-src Firebase + Gemini endpoints` |
| **Datos en tránsito** | HTTPS/TLS 1.3 (Firebase + Gemini) |
| **Datos en reposo** | Firebase Realtime Database (cifrado en reposo por Google). **No hay cifrado extremo a extremo** — no compartas secretos. |
| **Reglas Firebase** | Validación estricta por mensaje (tipo, longitud, campos requeridos). Acceso solo a `rooms/{room}/messages` y `rooms/{room}/commands`. |
| **Atajos globales** | Registrados via `globalShortcut` — solo combinaciones con modificadores, sin conflictos de sistema |

> ⚠️ **Limitaciones**: Una cámara apuntando a la pantalla **sí ve** la ventana. La protección es contra *software* de captura, no contra ojos físicos.

---

## 📦 Build y distribución

### Scripts disponibles

```json
{
  "dev": "concurrently vite + electron (hot reload)",
  "build": "vite build (renderer → dist/)",
  "start": "npm run build && electron . (prod)",
  "dist:win": "npm run build && electron-builder --win portable (portable .exe)",
  "preview": "vite preview (static serve dist/)"
}
```

### Salida `dist:win`

```
release/
├── Tiffy-1.0.0-portable.exe        # Portable .exe (~140 MB)
└── builder-debug.yml
```

### Instalador portable
- Sin instalación: ejecuta directamente
- Guarda datos en `%APPDATA%\Tiffy` (config, localStorage via Electron)
- Compatible con Windows 10 2004+ / Windows 11 x64

### Firma de código (opcional, para evitar SmartScreen)

```powershell
# Variables de entorno para electron-builder
$env:CSC_LINK = "ruta/a/certificado.p12"
$env:CSC_KEY_PASSWORD = "password-del-cert"
npm run dist:win
```

> Requiere certificado **EV Code Signing** (DigiCert, Sectigo, etc.) para reputación inmediata.

---

## 📁 Estructura del proyecto

```
tiffy/
├── electron/
│   ├── main.js        # Ventana, shortcuts, IPC, content protection, OTA
│   └── preload.js     # contextBridge API (window.tiffy)
├── src/
│   ├── App.jsx        # Routing: Setup → Join → Dual Tabs
│   ├── main.jsx       # Entry point React
│   ├── styles.css     # Tailwind + CSS Variables (temas)
│   ├── components/    # 14 componentes
│   │   ├── TitleBar.jsx        # Tabs, theme, opacity, ghost, capture, settings
│   │   ├── FriendChat.jsx      # Sala tiempo real, imágenes, clear room
│   │   ├── AIChat.jsx          # Gemini 2.5 Flash, screen-aware
│   │   ├── SettingsModal.jsx   # Tema, Gemini key, shortcuts, admin OTA
│   │   ├── Composer.jsx        # Input texto + imagen, paste/drag
│   │   ├── MessageList.jsx     # Burbujas, day dividers, scroll, zoom
│   │   ├── Lightbox.jsx        # Overlay zoom 1x-5x, pan, copy
│   │   ├── JoinScreen.jsx      # Room code + alias, persistence
│   │   ├── SetupScreen.jsx     # Firebase config guide
│   │   ├── GhostBanner.jsx     # Click-through indicator
│   │   ├── ConfirmDialog.jsx   # Modal confirmación
│   │   ├── Toast.jsx           # Notificaciones
│   │   ├── Logo.jsx            # SVG logo
│   │   └── ThemeProvider.jsx   # Context + CSS Variables
│   ├── hooks/         # 5 hooks personalizados
│   │   ├── useDesktopBridge.js   # IPC state + actions
│   │   ├── useRoomMessages.js    # Firebase messages + commands
│   │   ├── useShortcuts.js       # Global shortcuts persistence
│   │   ├── useSettings.js        # Theme, Gemini key, admin PIN
│   │   └── useUpdateChecker.js   # OTA update listener
│   └── lib/           # 8 utilidades
│       ├── firebase.js       # Init modular + serverTimeOffset
│       ├── messages.js       # RTDB subscribe/send/clear
│       ├── images.js         # Canvas WebP compression
│       ├── storage.js        # localStorage session/draft/settings
│       ├── gemini.js         # REST API fetch
│       ├── constants.js      # Límites y config
│       └── utils.js          # Helpers (format, color, semver)
├── database.rules.json    # Reglas Firebase (publicar en Console)
├── firebase.json          # Config Firebase CLI
├── vite.config.mjs        # Vite + React + Tailwind + CSP plugin
├── package.json           # Scripts, deps, electron-builder config
├── .env.example           # Template de variables
├── .gitignore
└── README.md
```

---

## 🧪 Testing rápido

```powershell
# 1. Abre dos instancias (dev o build)
npm run dev
# En otra terminal/pestaña:
npm run dev

# 2. Usa mismo código de sala, alias distintos
# 3. Prueba Friend Chat: escribe, pega imágenes (Ctrl+V), arrastra
# 4. Prueba AI Chat: configura API key, pregunta con/sin pantalla
# 5. Prueba atajos: H (hide), J (ghost), O (opacity), I (ask AI), S (self capture), R (remote capture)
# 6. Prueba OTA: en Firebase Console → system/update → publica versión mayor
# 7. Verifica en OBS/Zoom: ventana NO aparece en captura
```

---

## 🤝 Contribuir

1. Fork → rama `feature/nueva-cosa`
2. `npm run lint` (si configuras ESLint)
3. Commit convencional: `feat: add image compression quality slider`
4. PR → revisión → merge

### Ideas para contribuir

- [ ] Cifrado extremo a extremo (Web Crypto API + clave derivada de sala)
- [ ] Soporte macOS/Linux (ajustar `type`, `contentProtection`)
- [ ] Notificaciones push nativas (Electron `Notification` + Firebase Cloud Messaging)
- [ ] Temas de color personalizables (color picker)
- [ ] Historial de salas recientes en JoinScreen
- [ ] Tests E2E (Playwright + Electron)
- [ ] Soporte para múltiples imágenes por mensaje
- [ ] Respuestas de voz (TTS) en AI Chat

---

## 📄 Licencia

MIT License — ver [LICENSE](LICENSE) (añadir si deseas).

---

## 🙏 Créditos

- **Electron** — Framework desktop
- **React** + **Vite** — Frontend moderno
- **Tailwind CSS** — Utility-first styling
- **Firebase** — Backend realtime sin servidor
- **Gemini (Google AI)** — IA generativa
- **Lucide** — Iconos limpios
- **Comunidad open source** — Issues, PRs, feedback

---

<p align="center">
  <strong>Hecho con ❤️ para dos personas que quieren su espacio privado... y una IA que ve lo que ven.</strong>
</p>

<p align="center">
  <a href="https://github.com/TU_USUARIO/tiffy/issues">Reportar bug</a> •
  <a href="https://github.com/TU_USUARIO/tiffy/discussions">Preguntar</a> •
  <a href="https://github.com/TU_USUARIO/tiffy/pulls">Contribuir</a>
</p>