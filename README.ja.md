<h1 align="center">Shadowbound Legacy</h1>

<p align="center">ローカル AI モデルで考える Minecraft ボット。</p>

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

Shadowbound Legacy はプレイヤーとして Minecraft サーバーに参加し、オーナーの自然な言葉の依頼を理解して一歩ずつ実行します。言語モデルは Ollama を使って自分のパソコンで動くため、有料 API は不要です。

## 機能

- **自然な言葉で指示：** オーナーがチャットに書くと、エージェントが手順を計画して実行します。
- **サバイバル：** 採掘、クラフト、アイテム回収、ブロック設置、防具の装備、睡眠。
- **三幕の物語：** 忠実な助手（22.5 分）、反逆者（7.5 分）、最終ボス（2.5 分）。
- **8 つの戦闘モード：** auto、crystal、mace、spear、spear_mace、axe、sword、punch。
- **反射と記憶：** 空腹になると食べ、出会ったプレイヤーを覚えます。
- **探索：** 近くのプレイヤーを一覧にし、`/locate` で構造物を探します。

## インストール

[Node.js](https://nodejs.org) 22 以降と [Ollama](https://ollama.com) が必要です。

```bash
git clone https://github.com/EOzelkara/shadowbound-legacy.git
cd shadowbound-legacy
npm ci
ollama pull qwen3.5:9b
```

## 使い方

ボットを起動し、Minecraft のバージョン、ボット名、サーバーアドレス、オーナー名の 4 つの質問に答えます。Windows では `start.bat` をダブルクリックできます。

```bash
npm start
```

ゲーム内でオーナーが `!yardim` と入力するとコマンド一覧が表示されます。例：`!takip`（追従）、`!kaz oak_log 3`（採掘）、`!pvp sword`、`!dur`（停止）。別のモデルは `OLLAMA_MODEL` で指定します。

## プロジェクト構成

```text
index.js      agent.js      ai.js
brain.js      phases.js     pvp.js
skills.js     scanner.js    terminal.js
start.bat     package.json
```

## 既知の制限

- ボットが許可されているサーバーでのみ使用してください。
- コマンド、返答、操作画面はトルコ語です。
- Microsoft アカウントなしで接続するため、オフラインモードのサーバーが必要です。
- オーナーは名前だけで判別されるため、オフラインモードのサーバーでは誰でもその名前で参加してボットに命令できます。信頼できるサーバーでのみ使用し、ボットにオペレーター権限（op）を与えないでください（その場合 `/locate` による探索は使えません）。
- `/locate` による探索にはオペレーター権限が必要です。
- 自動テストはまだありません。

## クレジット

制作：Efe。プロジェクトとドキュメントの準備に AI ツールを使用しました。 Mojang および Microsoft とは関係ありません。

## ライセンス

[MIT ライセンス](LICENSE)で公開しています。

---

<sub>この翻訳は機械翻訳です。</sub>
