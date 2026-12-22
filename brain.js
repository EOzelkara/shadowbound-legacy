const fs = require('fs');
const path = require('path');
const { goals } = require('mineflayer-pathfinder');
const { log } = require('./terminal');
const { decideAutonomousAction, generateReply, cleanChatText } = require('./ai');
const { equipBestArmor } = require('./skills');

const MEMORY_PATH = path.join(__dirname, 'memory.json');

const EDIBLE_FOODS = new Set([
  'cooked_beef',
  'cooked_porkchop',
  'cooked_chicken',
  'cooked_mutton',
  'bread',
  'apple',
  'golden_apple',
  'baked_potato',
  'carrot',
  'cooked_cod',
  'cooked_salmon',
]);

const SWORD_PRIORITY = [
  'netherite_sword',
  'diamond_sword',
  'iron_sword',
  'stone_sword',
  'golden_sword',
  'wooden_sword',
  'netherite_axe',
  'diamond_axe',
  'iron_axe',
];

class AutonomousBrain {
  /**
   * @param {import('mineflayer').Bot} bot
   * @param {import('./phases').PhaseManager} phaseManager
   * @param {string} ownerName
   * @param {import('./pvp').AdvancedPvP} [advPvp]
   */
  constructor(bot, phaseManager, ownerName, advPvp = null) {
    this.bot = bot;
    this.phaseManager = phaseManager;
    this.ownerName = ownerName;
    this.advPvp = advPvp;
    this.memory = this.loadMemory();

    this.reflexInterval = null;
    this.thoughtInterval = null;
    this.isThinking = false;
    this.isEating = false;
    this.stopped = false;
  }

  loadMemory() {
    try {
      if (fs.existsSync(MEMORY_PATH)) {
        const raw = fs.readFileSync(MEMORY_PATH, 'utf8');
        return JSON.parse(raw);
      }
    } catch (_) {
      // Bozuk bellek dosyası varsa sıfırdan başla
    }
    return { players: {}, events: [] };
  }

  saveMemory() {
    try {
      fs.writeFileSync(MEMORY_PATH, JSON.stringify(this.memory, null, 2), 'utf8');
    } catch (_) {
      // Yoksay
    }
  }

  recordPlayerInteraction(username) {
    if (!username || username === this.bot.username) return;
    if (!this.memory.players[username]) {
      this.memory.players[username] = { firstSeen: new Date().toISOString(), chats: 0 };
    }
    this.memory.players[username].chats += 1;
    this.memory.players[username].lastSeen = new Date().toISOString();
    this.saveMemory();
  }

  start() {
    // 1. Hızlı refleks döngüsü (her 6 saniyede bir): yemek yeme, bakış, ekipman
    this.reflexInterval = setInterval(() => {
      if (this.stopped || !this.bot.entity) return;
      this.runReflexes().catch(() => {});
    }, 6000);

    // 2. Otonom AI düşünce döngüsü (her 45 saniyede bir)
    this.thoughtInterval = setInterval(() => {
      if (this.stopped || !this.bot.entity) return;
      this.runAutonomousThought().catch(() => {});
    }, 45000);

    log('BEYİN', 'Otonom zeka, uzun süreli hafıza ve refleks sistemi aktif!', 'cyan');
  }

  stop() {
    this.stopped = true;
    if (this.reflexInterval) clearInterval(this.reflexInterval);
    if (this.thoughtInterval) clearInterval(this.thoughtInterval);
    this.saveMemory();
  }

  async runReflexes() {
    // Açlık düşükse envanterden yemek ye
    if (!this.isEating && this.bot.food !== undefined && this.bot.food < 16) {
      const foodItem = this.bot.inventory.items().find((i) => EDIBLE_FOODS.has(i.name));
      if (foodItem) {
        this.isEating = true;
        try {
          await this.bot.equip(foodItem, 'hand');
          await this.bot.consume();
          log('BEYİN', `Açlık giderildi (${foodItem.name} yendi).`, 'green');
        } catch (_) {
          // Yoksay
        } finally {
          this.isEating = false;
        }
      }
    }

    // Envanterdeki en iyi zırh ve kalkanı otomatik kuşan
    await equipBestArmor(this.bot);

    // Yakındaki creeper'dan kaçınma ve düşman mob savunması
    const hostileMob = this.bot.nearestEntity(
      (e) =>
        e.type === 'mob' &&
        ['creeper', 'zombie', 'skeleton', 'spider', 'pillager', 'vindicator'].includes(e.name) &&
        e.position.distanceTo(this.bot.entity.position) < 5
    );
    if (hostileMob) {
      if (hostileMob.name === 'creeper') {
        const pos = this.bot.entity.position;
        const dx = pos.x - hostileMob.position.x;
        const dz = pos.z - hostileMob.position.z;
        this.bot.pathfinder.setGoal(new goals.GoalXZ(Math.round(pos.x + dx * 3), Math.round(pos.z + dz * 3)));
        log('SAVUNMA', 'Creeper tespit edildi, uzaklaşılıyor!', 'yellow');
        return;
      } else if ((this.advPvp || this.bot.pvp) && !(this.advPvp?.target || this.bot.pvp?.target)) {
        const pvpCtrl = this.advPvp || this.bot.pvp;
        pvpCtrl.attack(hostileMob);
        log('SAVUNMA', `Yakındaki ${hostileMob.name} hedefine karşı savunma yapılıyor!`, 'yellow');
        return;
      }
    }

    // Faz 2 veya 3'te en iyi silahı kuşan
    if (this.phaseManager.currentPhase >= 2) {
      for (const swordName of SWORD_PRIORITY) {
        const weapon = this.bot.inventory.items().find((i) => i.name === swordName);
        if (weapon && (!this.bot.heldItem || this.bot.heldItem.name !== swordName)) {
          try {
            await this.bot.equip(weapon, 'hand');
          } catch (_) {}
          break;
        }
      }
    }

    // Boştayken yakındaki oyuncuya doğru bak (canlılık hissi)
    const isMoving = this.bot.pathfinder && this.bot.pathfinder.isMoving();
    const isFighting = this.bot.pvp && this.bot.pvp.target;
    if (!isMoving && !isFighting) {
      const nearest = this.bot.nearestEntity(
        (e) => e.type === 'player' && e.username !== this.bot.username && e.position.distanceTo(this.bot.entity.position) < 12
      );
      if (nearest) {
        try {
          await this.bot.lookAt(nearest.position.offset(0, nearest.height * 0.85, 0));
        } catch (_) {}
      }
    }
  }

  async runAutonomousThought() {
    if (this.isThinking) return;
    // PvP veya aktif takip sırasında dikkatini dağıtma
    if (this.bot.pvp && this.bot.pvp.target) return;
    if (this.bot.pathfinder && this.bot.pathfinder.isMoving()) return;

    this.isThinking = true;
    try {
      const nearbyPlayers = Object.values(this.bot.players || {})
        .filter((p) => p.entity && p.username !== this.bot.username)
        .map((p) => p.username);

      const items = this.bot.inventory.items();
      const inventorySummary = items.slice(0, 6).map((i) => `${i.name}x${i.count}`).join(', ');
      const timeTicks = this.bot.time ? this.bot.time.timeOfDay : 0;
      const timeOfDay = timeTicks >= 13000 && timeTicks <= 23000 ? 'Gece' : 'Gündüz';

      const decision = await decideAutonomousAction(
        this.phaseManager.currentPhase,
        this.bot.username,
        {
          health: Math.round(this.bot.health || 20),
          food: Math.round(this.bot.food || 20),
          timeOfDay,
          nearbyPlayers,
          inventorySummary,
        }
      );

      if (this.stopped) return;

      if (decision.action === 'SAY' && decision.arg) {
        const words = cleanChatText(decision.arg);
        if (words) {
          this.bot.chat(words);
          log('OTONOM-SÖZ', words, 'cyan');
        }
      } else if (decision.action === 'APPROACH' && decision.arg && this.phaseManager.currentPhase === 1) {
        const target = this.bot.players[decision.arg]?.entity;
        if (target) {
          this.bot.pathfinder.setGoal(new goals.GoalNear(target.position.x, target.position.y, target.position.z, 2));
          log('OTONOM-HAREKET', `${decision.arg} adlı oyuncunun yanına yaklaşılıyor.`, 'green');
        }
      } else if (decision.action === 'WANDER' && this.phaseManager.currentPhase !== 3) {
        const pos = this.bot.entity.position;
        const dx = Math.round((Math.random() - 0.5) * 12);
        const dz = Math.round((Math.random() - 0.5) * 12);
        this.bot.pathfinder.setGoal(new goals.GoalXZ(pos.x + dx, pos.z + dz));
        log('OTONOM-HAREKET', 'Etrafı keşfetmek için kısa bir yürüyüşe çıkıldı.', 'gray');
      }
    } finally {
      this.isThinking = false;
    }
  }

  /**
   * Yeni oyuncu sunucuya girdiğinde hafızaya göre karşılar.
   */
  async onPlayerJoined(player) {
    if (this.stopped || !player || player.username === this.bot.username) return;
    const known = this.memory.players[player.username];
    const hint = known
      ? `${player.username} sunucuya geri döndü (daha önce ${known.chats} kez konuştunuz).`
      : `${player.username} sunucuya ilk kez katıldı.`;

    const rawReply = await generateReply(
      this.phaseManager.currentPhase,
      this.bot.username,
      'SİSTEM',
      `${hint} Ona faza uygun tek cümlelik bir karşılama söyle.`
    );
    const reply = cleanChatText(rawReply);
    if (reply && !this.stopped) {
      try {
        this.bot.chat(reply);
        log('KARŞILAMA', reply, 'cyan');
      } catch (_) {}
    }
  }

  /**
   * Bot hasar aldığında faza göre akıllı tepki verir.
   */
  onBotHurt() {
    if (this.stopped) return;
    const attacker = this.bot.nearestEntity(
      (e) => e.type === 'player' && e.username !== this.bot.username && e.position.distanceTo(this.bot.entity.position) < 6
    );
    if (!attacker) return;

    if (this.phaseManager.currentPhase === 1) {
      try {
        this.bot.chat(cleanChatText(`${attacker.username}, neden vurdun? Ben sadece Efe'nin sadık yardımcısıyım!`));
      } catch (_) {}
    } else if (this.phaseManager.currentPhase >= 2 && (this.advPvp || this.bot.pvp)) {
      try {
        (this.advPvp || this.bot.pvp).attack(attacker);
        log('SAVUNMA', `${attacker.username} saldırısına karşılık veriliyor!`, 'red');
      } catch (_) {}
    }
  }
}

module.exports = {
  AutonomousBrain,
};
