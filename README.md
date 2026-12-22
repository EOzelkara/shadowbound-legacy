<h1 align="center">Shadowbound Legacy</h1>

<p align="center">A Minecraft bot that thinks with a local AI model.</p>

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

Shadowbound Legacy joins a Minecraft server as a player, understands plain-language requests from its owner and carries them out step by step. The language model runs on your own computer through Ollama, so no paid API is needed.

## Features

- **Plain-language goals:** the owner writes a request in chat, and the agent plans and runs the steps.
- **Survival skills:** mines, crafts, collects items, places blocks, wears armour and sleeps.
- **Three-act story:** loyal helper (22.5 min), rebel (7.5 min) and final boss (2.5 min).
- **Eight combat modes:** auto, crystal, mace, spear, spear_mace, axe, sword and punch.
- **Reflexes and memory:** eats when hungry and remembers players it has met.
- **Scanning:** lists nearby players and finds structures with `/locate`.

## Installation

Requires [Node.js](https://nodejs.org) 22 or newer and [Ollama](https://ollama.com).

```bash
git clone https://github.com/EOzelkara/shadowbound-legacy.git
cd shadowbound-legacy
npm ci
ollama pull qwen3.5:9b
```

## Usage

Start the bot, then answer four questions: Minecraft version, bot name, server address and owner name. On Windows you can double-click `start.bat`.

```bash
npm start
```

In game, the owner types `!yardim` to list the commands. Examples: `!takip` (follow), `!kaz oak_log 3` (mine), `!pvp sword`, `!dur` (stop). Set `OLLAMA_MODEL` to use another model.

## Project structure

```text
index.js      agent.js      ai.js
brain.js      phases.js     pvp.js
skills.js     scanner.js    terminal.js
start.bat     package.json
```

## Known limitations

- Use it only on servers that allow bots.
- Commands, replies and the control panel are in Turkish.
- It joins without a Microsoft sign-in, so it needs a server in offline mode.
- The owner is recognised by name only, and on an offline-mode server anyone can join with that name and command the bot. Use it only on servers you trust and do not give the bot operator (op) rights, even though `/locate` scanning will then not work.
- `/locate` scanning needs operator permission.
- There are no automated tests yet.

## Credits

Made by Efe. AI tools were used while preparing the project and its documentation. Not affiliated with Mojang or Microsoft.

## License

Released under the [MIT License](LICENSE).
