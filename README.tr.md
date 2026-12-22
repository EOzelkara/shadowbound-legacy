<h1 align="center">Shadowbound Legacy</h1>

<p align="center">Yerel yapay zekâ modeliyle düşünen bir Minecraft botu.</p>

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

Shadowbound Legacy sunucuya bir oyuncu gibi girer, sahibinin günlük dille yazdığı istekleri anlar ve adım adım yapar. Dil modeli Ollama ile kendi bilgisayarında çalışır, ücretli bir API gerekmez.

## Özellikler

- **Günlük dille hedef:** sahibi sohbete isteğini yazar, ajan adımları planlayıp uygular.
- **Hayatta kalma becerileri:** kazar, üretir, eşya toplar, blok koyar, zırh giyer ve uyur.
- **Üç perdelik hikâye:** sadık yardımcı (22,5 dk), asi (7,5 dk) ve son boss (2,5 dk).
- **Sekiz savaş modu:** auto, crystal, mace, spear, spear_mace, axe, sword ve punch.
- **Refleks ve hafıza:** acıkınca yemek yer, tanıştığı oyuncuları hatırlar.
- **Tarama:** yakındaki oyuncuları listeler, `/locate` ile yapıları bulur.

## Kurulum

[Node.js](https://nodejs.org) 22 veya üstü ve [Ollama](https://ollama.com) gerekir.

```bash
git clone https://github.com/EOzelkara/shadowbound-legacy.git
cd shadowbound-legacy
npm ci
ollama pull qwen3.5:9b
```

## Kullanım

Botu başlat ve dört soruyu yanıtla: Minecraft sürümü, bot adı, sunucu adresi ve sahibinin adı. Windows'ta `start.bat` dosyasına çift tıklayabilirsin.

```bash
npm start
```

Oyunda sahibi `!yardim` yazarak komutları görür. Örnekler: `!takip`, `!kaz oak_log 3`, `!pvp sword`, `!dur`. Başka bir model için `OLLAMA_MODEL` değişkenini ayarla.

## Proje yapısı

```text
index.js      agent.js      ai.js
brain.js      phases.js     pvp.js
skills.js     scanner.js    terminal.js
start.bat     package.json
```

## Bilinen sınırlar

- Yalnızca botlara izin veren sunucularda kullan.
- Komutlar, yanıtlar ve kontrol paneli Türkçedir.
- Microsoft girişi yapmadan bağlanır, bu yüzden sunucunun çevrimdışı modda olması gerekir.
- Sahip yalnızca isminden tanınır; çevrimdışı modlu bir sunucuda herkes bu adla girip bota komut verebilir. Yalnızca güvendiğin sunucuda kullan ve bota yetki (op) verme; bu durumda `/locate` taraması çalışmaz.
- `/locate` taraması operatör yetkisi ister.
- Henüz otomatik test yok.

## Katkılar ve kaynaklar

Efe tarafından yapıldı. Projenin ve belgelerin hazırlanmasında yapay zekâ araçlarından yararlanıldı. Mojang veya Microsoft ile bağlantılı değildir.

## Lisans

Bu proje [MIT Lisansı](LICENSE) ile yayınlanır.
