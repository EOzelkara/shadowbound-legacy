<h1 align="center">Shadowbound Legacy</h1>

<p align="center">Ein Minecraft-Bot, der mit einem lokalen KI-Modell denkt.</p>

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

Shadowbound Legacy tritt einem Minecraft-Server als Spieler bei, versteht Anweisungen seines Besitzers in Alltagssprache und führt sie Schritt für Schritt aus. Das Sprachmodell läuft über Ollama auf dem eigenen Computer, eine kostenpflichtige API ist nicht nötig.

## Funktionen

- **Ziele in Alltagssprache:** Der Besitzer schreibt in den Chat, der Agent plant die Schritte und führt sie aus.
- **Überlebensfähigkeiten:** baut ab, stellt her, sammelt, platziert Blöcke, legt Rüstung an und schläft.
- **Geschichte in drei Akten:** treuer Helfer (22,5 Min.), Rebell (7,5 Min.) und Endgegner (2,5 Min.).
- **Acht Kampfmodi:** auto, crystal, mace, spear, spear_mace, axe, sword und punch.
- **Reflexe und Gedächtnis:** isst bei Hunger und merkt sich Spieler.
- **Suche:** listet Spieler in der Nähe auf und findet Strukturen mit `/locate`.

## Installation

Benötigt [Node.js](https://nodejs.org) 22 oder neuer und [Ollama](https://ollama.com).

```bash
git clone https://github.com/EOzelkara/shadowbound-legacy.git
cd shadowbound-legacy
npm ci
ollama pull qwen3.5:9b
```

## Verwendung

Bot starten und vier Fragen beantworten: Minecraft-Version, Botname, Serveradresse und Name des Besitzers. Unter Windows genügt ein Doppelklick auf `start.bat`.

```bash
npm start
```

Im Spiel zeigt `!yardim` dem Besitzer alle Befehle. Beispiele: `!takip` (folgen), `!kaz oak_log 3` (abbauen), `!pvp sword`, `!dur` (stopp). Ein anderes Modell wird mit `OLLAMA_MODEL` gewählt.

## Projektstruktur

```text
index.js      agent.js      ai.js
brain.js      phases.js     pvp.js
skills.js     scanner.js    terminal.js
start.bat     package.json
```

## Bekannte Einschränkungen

- Nur auf Servern verwenden, die Bots erlauben.
- Befehle, Antworten und Bedienoberfläche sind auf Türkisch.
- Der Bot meldet sich ohne Microsoft-Konto an und braucht einen Server im Offline-Modus.
- Der Besitzer wird nur am Namen erkannt, und auf einem Server im Offline-Modus kann jeder mit diesem Namen beitreten und dem Bot Befehle geben. Nutze ihn nur auf Servern, denen du vertraust, und gib dem Bot keine Operatorrechte (op), auch wenn die Suche mit `/locate` dann nicht funktioniert.
- Die Suche mit `/locate` benötigt Operatorrechte.
- Es gibt noch keine automatischen Tests.

## Mitwirkung und Quellen

Erstellt von Efe. Bei der Vorbereitung des Projekts und der Dokumentation wurden KI-Werkzeuge verwendet. Nicht mit Mojang oder Microsoft verbunden.

## Lizenz

Veröffentlicht unter der [MIT-Lizenz](LICENSE).

---

<sub>Diese Übersetzung wurde maschinell erstellt.</sub>
