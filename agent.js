const { goals } = require('mineflayer-pathfinder');
const mcDataLoader = require('minecraft-data');
const { log } = require('./terminal');
const { askAgentStep, clampNumber } = require('./ai');
const {
  safeGoto,
  equipBestArmor,
  mineBlockByName,
  digStaircaseDown,
  collectNearbyItems,
  giveItemToPlayer,
  craftItemByName,
  placeBlockByName,
  sleepInNearbyBed,
} = require('./skills');

const RADAR_BLOCKS = [
  'oak_log',
  'birch_log',
  'spruce_log',
  'coal_ore',
  'iron_ore',
  'copper_ore',
  'gold_ore',
  'diamond_ore',
  'deepslate_iron_ore',
  'deepslate_diamond_ore',
  'crafting_table',
  'furnace',
  'chest',
  'water',
];

/**
 * Botun çevresindeki blokları, oyuncuları, mobları ve envanteri tarar.
 */
function buildSurroundingsRadar(bot) {
  const pos = bot.entity.position;
  const mcData = mcDataLoader(bot.version) || mcDataLoader(bot.majorVersion) || mcDataLoader('1.21.4');

  const foundBlocks = [];
  for (const name of RADAR_BLOCKS) {
    const id = mcData?.blocksByName?.[name]?.id;
    if (!id) continue;
    const b = bot.findBlock({ matching: id, maxDistance: 24 });
    if (b) {
      const dist = Math.round(b.position.distanceTo(pos));
      foundBlocks.push(`${name}(${dist}m)`);
    }
  }

  const players = Object.values(bot.players || {})
    .filter((p) => p.entity && p.username !== bot.username)
    .map((p) => `${p.username}(${Math.round(p.entity.position.distanceTo(pos))}m)`);

  const items = bot.inventory.items().map((i) => `${i.name}x${i.count}`);

  return [
    `Konum: X=${Math.round(pos.x)}, Y=${Math.round(pos.y)}, Z=${Math.round(pos.z)}`,
    `Can: ${Math.round(bot.health || 20)}/20 | Açlık: ${Math.round(bot.food || 20)}/20`,
    `Yakın Bloklar (24m): ${foundBlocks.length > 0 ? foundBlocks.join(', ') : 'Özel blok/maden görünmüyor'}`,
    `Yakın Oyuncular: ${players.length > 0 ? players.join(', ') : 'Yok'}`,
    `Envanter: ${items.length > 0 ? items.slice(0, 12).join(', ') : 'Boş'}`,
  ].join('\n');
}

class AgentRunner {
  constructor(bot) {
    this.bot = bot;
    this.active = false;
    this.cancelled = false;
  }

  cancel() {
    if (this.active) {
      this.cancelled = true;
      try {
        if (this.bot.pathfinder) this.bot.pathfinder.setGoal(null);
      } catch (_) {}
      log('AJAN', 'Aktif yapay zeka görevi durduruldu.', 'yellow');
    }
  }

  async runGoal(goalText, senderName, onMessage) {
    if (this.active) {
      this.cancel();
      await new Promise((r) => setTimeout(r, 400));
    }

    this.active = true;
    this.cancelled = false;
    const stepHistory = [];
    const maxSteps = 12;

    log('AJAN', `Yeni hedef başlatıldı: "${goalText}"`, 'cyan');

    try {
      for (let step = 1; step <= maxSteps; step++) {
        if (this.cancelled) break;

        const radar = buildSurroundingsRadar(this.bot);
        const decision = await askAgentStep(goalText, this.bot.username, senderName, radar, stepHistory);

        if (this.cancelled) break;

        log('AJAN-DÜŞÜNCE', `[Adım ${step}/${maxSteps}] ${decision.thought} -> ${decision.action}`, 'magenta');

        if (decision.say) {
          onMessage(decision.say);
        }

        if (decision.action === 'DONE') {
          const finalMsg = decision.args?.reply || 'Hedef tamamlandı!';
          onMessage(finalMsg);
          break;
        }

        let result = 'Tamamlandı.';
        const a = decision.args || {};

        try {
          switch (decision.action) {
            case 'MINE':
              result = await mineBlockByName(this.bot, a.block || 'any_ore', clampNumber(a.count, 1, 64, 1), () => this.cancelled);
              break;
            case 'STAIRCASE_DOWN': {
              const dug = await digStaircaseDown(this.bot, clampNumber(a.steps, 1, 64, 8), () => this.cancelled);
              result = `Yeraltına inildi (${dug} blok kazıldı, yeni Y=${Math.round(this.bot.entity.position.y)}).`;
              break;
            }
            case 'EXPLORE': {
              const dist = clampNumber(a.distance, 1, 128, 28);
              const angle = Math.random() * Math.PI * 2;
              const tx = Math.round(this.bot.entity.position.x + Math.cos(angle) * dist);
              const tz = Math.round(this.bot.entity.position.z + Math.sin(angle) * dist);
              await safeGoto(this.bot, new goals.GoalXZ(tx, tz), 12000);
              result = `Yeni bölgeye gidildi (${tx}, ${tz}).`;
              break;
            }
            case 'CRAFT':
              result = await craftItemByName(this.bot, a.item || 'oak_planks', clampNumber(a.count, 1, 64, 1));
              break;
            case 'PLACE':
              result = await placeBlockByName(this.bot, a.item || 'crafting_table');
              break;
            case 'COLLECT':
              result = await collectNearbyItems(this.bot);
              break;
            case 'EQUIP_ARMOR': {
              const count = await equipBestArmor(this.bot);
              result = `${count} parça zırh/kalkan kuşanıldı.`;
              break;
            }
            case 'SLEEP':
              result = await sleepInNearbyBed(this.bot);
              break;
            case 'COME': {
              const targetName = a.target || senderName;
              const player = this.bot.players[targetName]?.entity;
              if (!player) {
                result = `${targetName} menzilde değil.`;
              } else {
                await safeGoto(this.bot, new goals.GoalNear(player.position.x, player.position.y, player.position.z, 2), 15000);
                result = `${targetName} yanına gidildi.`;
              }
              break;
            }
            case 'FOLLOW': {
              const targetName = a.target || senderName;
              const player = this.bot.players[targetName]?.entity;
              if (!player) {
                result = `${targetName} menzilde değil.`;
              } else {
                this.bot.pathfinder.setGoal(new goals.GoalFollow(player, 2), true);
                result = `${targetName} takip ediliyor.`;
              }
              break;
            }
            case 'GIVE':
              result = await giveItemToPlayer(this.bot, a.target || senderName, a.item || '', clampNumber(a.count, 1, 64, 1));
              break;
            case 'ATTACK': {
              const target = this.bot.players[a.target]?.entity;
              if (target && this.bot.pvp) {
                this.bot.pvp.attack(target);
                result = `${a.target} hedefine saldırılıyor.`;
              } else {
                result = `${a.target} yakında değil.`;
              }
              break;
            }
            default:
              result = `Bilinmeyen aksiyon: ${decision.action}`;
          }
        } catch (err) {
          result = `Hata: ${err.message}`;
        }

        log('AJAN-SONUÇ', result, 'green');
        stepHistory.push({ action: `${decision.action}(${JSON.stringify(a)})`, result });
      }
    } finally {
      this.active = false;
    }
  }
}

module.exports = {
  AgentRunner,
  buildSurroundingsRadar,
};
