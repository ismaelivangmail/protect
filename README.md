# Protect · Mapa familiar privado

Cada integrante de la familia aparece en un mapa con su nombre, la hora de su última ubicación y su batería.
Las ubicaciones viajan **solo a tu propio servidor**: nada pasa por Google, Apple ni Life360.

- **Seguimiento en segundo plano** con la app gratuita y de código abierto [OwnTracks](https://owntracks.org) (Android e iPhone), configurada para enviar únicamente a tu servidor.
- **Mapa web** (se puede "instalar" en la pantalla de inicio del teléfono) con recorrido de las últimas 6 o 24 horas.
- **Acceso con usuario y contraseña** para cada integrante. Las contraseñas se guardan cifradas (scrypt).
- **Historial que se borra solo** después de 7 días (configurable; con `0` solo se guarda la última ubicación).
- Sin base de datos externa: todo vive en la carpeta `data/` de tu servidor.

---

## 1. Lo que necesitas

| Opción | Qué es | Costo aprox. |
|---|---|---|
| **A. Servidor en la nube (recomendado)** | Un VPS pequeño con Ubuntu (Hetzner, DigitalOcean, Vultr…) + un dominio o subdominio | 4–6 USD/mes + dominio |
| **B. Computadora o Raspberry Pi en casa** | Encendida siempre, con [Tailscale](https://tailscale.com) para que los teléfonos la alcancen sin abrir puertos | Gratis |

> **Importante:** los teléfonos solo envían la ubicación por **HTTPS**. La opción A obtiene el certificado automáticamente; la opción B usa el HTTPS de Tailscale.

---

## 2A. Instalación en un servidor en la nube (Docker)

1. Apunta tu dominio (por ejemplo `familia.midominio.com`) a la IP del servidor con un registro **A**.
2. Entra al servidor por SSH e instala Docker:
   ```bash
   curl -fsSL https://get.docker.com | sh
   ```
3. Descarga el proyecto y configúralo:
   ```bash
   git clone https://github.com/ismaelivangmail/protect.git
   cd protect
   cp .env.example .env
   nano .env            # escribe tu dominio en DOMINIO=
   mkdir -p data && sudo chown 1000:1000 data
   docker compose up -d --build
   ```
4. Agrega a cada integrante (usuario sin espacios ni acentos, contraseña de 8+ caracteres):
   ```bash
   docker compose exec protect node usuarios.js agregar mama 'UnaClaveLarga123' "Mamá"
   docker compose exec protect node usuarios.js agregar papa 'OtraClaveLarga456' "Papá"
   docker compose exec protect node usuarios.js agregar sofi 'ClaveDeSofi789' "Sofi"
   ```
5. Abre `https://familia.midominio.com` e inicia sesión. ✅

## 2B. Instalación en casa (sin Docker)

1. Instala [Node.js 18 o más nuevo](https://nodejs.org) y [Tailscale](https://tailscale.com/download) en la compu y en cada teléfono (todos con la misma cuenta de Tailscale o invitados a tu red).
2. En la compu:
   ```bash
   git clone https://github.com/ismaelivangmail/protect.git
   cd protect
   npm install
   node usuarios.js agregar mama 'UnaClaveLarga123' "Mamá"
   npm start
   ```
3. Activa HTTPS de Tailscale (en otra terminal):
   ```bash
   tailscale serve --bg 8080
   ```
   Te dará una dirección del tipo `https://tu-compu.tu-red.ts.net`. Esa es la dirección de tu app.

---

## 3. Configurar OwnTracks en cada teléfono

1. Instala **OwnTracks** desde la App Store o Google Play.
2. Abre **Ajustes / Preferencias → Conexión** y pon:
   - **Modo:** `HTTP` (no MQTT)
   - **URL / Host:** `https://familia.midominio.com/owntracks` (o tu dirección de Tailscale + `/owntracks`)
   - **Identificación → Usuario:** el usuario de esa persona (ej. `mama`)
   - **Contraseña:** su contraseña
   - **Device ID:** `telefono`  ·  **Tracker ID:** dos letras (ej. `MA`)
3. Da permiso de ubicación **"Siempre"** (iPhone: Ajustes → OwnTracks → Ubicación → Siempre; Android: Permitir todo el tiempo) y quita la optimización de batería para OwnTracks en Android.
4. En el modo de seguimiento elige **Significativo** (ahorra batería) o **Movimiento** (más preciso).

Listo: esa persona aparecerá en el mapa web, y dentro de OwnTracks también verás al resto de la familia.

> Sin instalar nada, también puedes tocar **"Compartir desde aquí"** en el mapa web; eso solo envía la ubicación mientras la página esté abierta.

---

## Administrar integrantes

```bash
node usuarios.js lista
node usuarios.js agregar sofi 'NuevaClave123'        # cambia la contraseña
node usuarios.js borrar sofi
```
(Con Docker, antepón `docker compose exec protect`.)

## Privacidad y seguridad

- Las ubicaciones se guardan solo en `data/` dentro de tu servidor. Haz respaldo de esa carpeta si quieres conservarlas.
- `HISTORIAL_DIAS` en `.env` controla cuántos días se guarda el recorrido (por defecto 7; `0` = ninguno).
- Tras 10 intentos fallidos de contraseña, esa IP queda bloqueada 15 minutos.
- El mapa de fondo viene de OpenStreetMap: el navegador descarga los mosaicos del mapa, pero **nunca** envía las ubicaciones de tu familia a ellos.
- Usa esta app solo con el consentimiento de cada integrante. Cualquiera puede dejar de compartir apagando OwnTracks.
