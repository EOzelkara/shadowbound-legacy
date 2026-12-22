<h1 align="center">Shadowbound Legacy</h1>

<p align="center">Un bot de Minecraft que piensa con un modelo de IA local.</p>

<p align="center">
  <a href="README.md">🇺🇸 English</a> |
  <a href="README.tr.md">🇹🇷 Türkçe</a> |
  <a href="README.de.md">🇩🇪 Deutsch</a> |
  <a href="README.es.md">🇪🇸 Español</a> |
  <a href="README.ja.md">🇯🇵 日本語</a> |
  <a href="README.ar.md">🇸🇦 العربية</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.0.0-blue?style=for-the-badge" alt="Version 1.0.0">
  <img src="https://img.shields.io/badge/Node.js-22%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js 22+">
  <img src="https://img.shields.io/badge/Mineflayer-4.39-yellow?style=for-the-badge" alt="Mineflayer 4.39">
  <img src="https://img.shields.io/badge/AI-Ollama%20(local)-purple?style=for-the-badge&logo=ollama&logoColor=white" alt="Local AI with Ollama">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green?style=for-the-badge" alt="MIT License"></a>
</p>

Shadowbound Legacy entra en un servidor de Minecraft como un jugador, entiende las peticiones de su dueño en lenguaje cotidiano y las realiza paso a paso. El modelo de lenguaje funciona en tu propio ordenador con Ollama, sin API de pago.

## Funciones

- **Objetivos en lenguaje cotidiano:** el dueño escribe en el chat y el agente planifica y ejecuta los pasos.
- **Supervivencia:** mina, fabrica, recoge objetos, coloca bloques, se pone armadura y duerme.
- **Historia en tres actos:** ayudante leal (22,5 min), rebelde (7,5 min) y jefe final (2,5 min).
- **Ocho modos de combate:** auto, crystal, mace, spear, spear_mace, axe, sword y punch.
- **Reflejos y memoria:** come cuando tiene hambre y recuerda a los jugadores.
- **Exploración:** muestra los jugadores cercanos y busca estructuras con `/locate`.

## Instalación

Requiere [Node.js](https://nodejs.org) 22 o posterior y [Ollama](https://ollama.com).

```bash
git clone https://github.com/EOzelkara/shadowbound-legacy.git
cd shadowbound-legacy
npm ci
ollama pull qwen3.5:9b
```

## Uso

Inicia el bot y responde a cuatro preguntas: versión de Minecraft, nombre del bot, dirección del servidor y nombre del dueño. En Windows puedes hacer doble clic en `start.bat`.

```bash
npm start
```

En el juego, el dueño escribe `!yardim` para ver los comandos. Ejemplos: `!takip` (seguir), `!kaz oak_log 3` (minar), `!pvp sword`, `!dur` (parar). Usa `OLLAMA_MODEL` para elegir otro modelo.

## Estructura del proyecto

```text
index.js      agent.js      ai.js
brain.js      phases.js     pvp.js
skills.js     scanner.js    terminal.js
start.bat     package.json
```

## Limitaciones conocidas

- Úsalo solo en servidores que permitan bots.
- Los comandos, las respuestas y el panel están en turco.
- Entra sin cuenta de Microsoft, por lo que necesita un servidor en modo sin conexión.
- Al propietario solo se le reconoce por el nombre y, en un servidor en modo sin conexión, cualquiera puede entrar con ese nombre y dar órdenes al bot. Úsalo solo en servidores de confianza y no des permisos de operador (op) al bot, aunque entonces la búsqueda con `/locate` no funcione.
- La búsqueda con `/locate` necesita permisos de operador.
- Todavía no hay pruebas automáticas.

## Créditos

Creado por Efe. Se usaron herramientas de IA al preparar el proyecto y su documentación. Sin relación con Mojang ni Microsoft.

## Licencia

Publicado bajo la [licencia MIT](LICENSE).

---

<sub>Esta traducción se hizo de forma automática.</sub>
