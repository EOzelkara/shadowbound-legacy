const { log, logRaw, COLORS } = require('./terminal');

const STRUCTURES = [
  { key: 'minecraft:trial_chambers', label: 'Trial Chambers' },
  { key: 'minecraft:village', label: 'Village (Köy)' },
  { key: 'minecraft:stronghold', label: 'Stronghold' },
];

const GAMEMODE_MAP = {
  0: 'Survival',
  1: 'Creative',
  2: 'Adventure',
  3: 'Spectator',
  survival: 'Survival',
  creative: 'Creative',
  adventure: 'Adventure',
  spectator: 'Spectator',
};

/**
 * Tek bir /locate komutunu çalıştırıp sunucu yanıtını yakalar.
 * @param {import('mineflayer').Bot} bot
 * @param {string} structureId
 * @returns {Promise<{ coords: string | null, noPermission: boolean }>}
 */
function locateSingleStructure(bot, structureId) {
  return new Promise((resolve) => {
    let settled = false;
    const timeoutMs = 2500;

    const cleanup = () => {
      bot.removeListener('messagestr', onMessage);
      clearTimeout(timer);
    };

    const finish = (result) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const onMessage = (message) => {
      const lower = message.toLowerCase();

      // Yetki veya bilinmeyen komut kontrolü
      if (
        lower.includes('unknown or incomplete command') ||
        lower.includes('do not have permission') ||
        lower.includes('no permission') ||
        lower.includes('yetki') ||
        lower.includes('izniniz yok') ||
        lower.includes('incorrect argument')
      ) {
        finish({ coords: null, noPermission: true });
        return;
      }

      // Koordinat ayrıştırma: [123, ~, -456] veya [123, 64, -456]
      const coordMatch = message.match(/\[\s*(-?\d+)\s*,\s*(-?\d+|~)\s*,\s*(-?\d+)\s*\]/);
      if (coordMatch) {
        const [, x, y, z] = coordMatch;
        finish({ coords: `X: ${x}, Y: ${y}, Z: ${z}`, noPermission: false });
        return;
      }

      // Yapı bulunamadı durumu
      if (
        lower.includes('could not find') ||
        lower.includes('bulunamadı') ||
        lower.includes('not found')
      ) {
        finish({ coords: 'Yakında bulunamadı', noPermission: false });
      }
    };

    const timer = setTimeout(() => {
      finish({ coords: null, noPermission: true });
    }, timeoutMs);

    bot.on('messagestr', onMessage);

    try {
      bot.chat(`/locate structure ${structureId}`);
    } catch (err) {
      finish({ coords: null, noPermission: true });
    }
  });
}

/**
 * Yapı koordinatlarını sırayla tarar ve tablo halinde yazdırır.
 * @param {import('mineflayer').Bot} bot
 */
async function scanStructures(bot) {
  log('TARAMA', 'Yapı koordinatları taranıyor...', 'cyan');
  const results = [];
  let permissionDeniedCount = 0;

  for (const struct of STRUCTURES) {
    try {
      const res = await locateSingleStructure(bot, struct.key);
      if (res.noPermission) {
        permissionDeniedCount++;
        results.push({
          Yapi: struct.label,
          Koordinat: 'Komut yetkisi yok, yapı koordinatları alınamadı',
        });
      } else {
        results.push({
          Yapi: struct.label,
          Koordinat: res.coords || 'Alınamadı',
        });
      }
    } catch (err) {
      results.push({
        Yapi: struct.label,
        Koordinat: `Hata: ${err.message}`,
      });
    }
  }

  if (permissionDeniedCount === STRUCTURES.length) {
    log('UYARI', 'Komut yetkisi yok, yapı koordinatları alınamadı.', 'yellow');
  }

  const lines = [
    `${COLORS.cyan}--- YAPI KOORDİNATLARI ---${COLORS.reset}`,
    ...results.map((r) => `  • ${COLORS.bright}${r.Yapi.padEnd(18)}${COLORS.reset}: ${r.Koordinat}`),
  ];
  logRaw(lines.join('\n'));
}

/**
 * Oyuncunun elindeki ve üzerindeki ekipmanları okunabilir metne çevirir.
 * @param {import('mineflayer').Player} player
 * @returns {{ held: string, armor: string }}
 */
function formatPlayerEquipment(player) {
  if (!player.entity) {
    return { held: 'Menzil dışında', armor: 'Menzil dışında' };
  }

  const heldItem = player.entity.heldItem;
  const held = heldItem ? `${heldItem.displayName || heldItem.name}${heldItem.count > 1 ? ` x${heldItem.count}` : ''}` : 'Boş';

  const equipment = Array.isArray(player.entity.equipment) ? player.entity.equipment : [];
  const wornItems = equipment
    .filter((item, idx) => item && idx !== 0 && item !== heldItem)
    .map((item) => item.displayName || item.name);

  const armor = wornItems.length > 0 ? wornItems.join(', ') : 'Yok';
  return { held, armor };
}

/**
 * Sunucudaki tüm çevrimiçi oyuncuları tarayıp tablo halinde terminale yazar.
 * @param {import('mineflayer').Bot} bot
 */
function scanPlayers(bot) {
  const players = Object.values(bot.players || {});
  if (players.length === 0) {
    log('OYUNCULAR', 'Sunucuda çevrimiçi oyuncu bulunamadı.', 'yellow');
    return;
  }

  const header = `${COLORS.cyan}--- ÇEVRİMİÇİ OYUNCULAR (${players.length}) ---${COLORS.reset}`;
  const divider = `${COLORS.gray}${'─'.repeat(92)}${COLORS.reset}`;
  const colHeader =
    `${COLORS.bright}${'Kullanıcı'.padEnd(18)} | ${'Mod'.padEnd(10)} | ${'Konum (X, Y, Z)'.padEnd(22)} | ${'Elindeki'.padEnd(16)} | Ekipman${COLORS.reset}`;

  const rows = players.map((p) => {
    const name = (p.username || 'Bilinmiyor').slice(0, 17).padEnd(18);
    const gmKey = p.gamemode !== undefined ? String(p.gamemode).toLowerCase() : '';
    const gamemode = (GAMEMODE_MAP[gmKey] || 'Bilinmiyor').padEnd(10);

    let coords = 'Menzil dışında';
    if (p.entity && p.entity.position) {
      const pos = p.entity.position;
      coords = `${Math.round(pos.x)}, ${Math.round(pos.y)}, ${Math.round(pos.z)}`;
    }
    const coordsCol = coords.slice(0, 21).padEnd(22);

    const { held, armor } = formatPlayerEquipment(p);
    const heldCol = held.slice(0, 15).padEnd(16);

    return `${name} | ${gamemode} | ${coordsCol} | ${heldCol} | ${armor}`;
  });

  logRaw([header, divider, colHeader, divider, ...rows, divider].join('\n'));
}

/**
 * İlk girişte tüm başlangıç taramalarını çalıştırır.
 * @param {import('mineflayer').Bot} bot
 */
async function runInitialScan(bot) {
  // Oyuncu verilerinin ve tab listesinin dolması için kısa bekleme
  await new Promise((r) => setTimeout(r, 1000));
  scanPlayers(bot);
  await scanStructures(bot);
}

module.exports = {
  runInitialScan,
  scanStructures,
  scanPlayers,
};
