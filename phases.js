const { goals } = require('mineflayer-pathfinder');
const { log } = require('./terminal');
const { generateBossTaunt, resetHistory, cleanChatText } = require('./ai');

const MINUTE_MS = 60 * 1000;

// Faz süreleri (1/4 ölçek: toplam 32.5 dakika)
const PHASE_DURATIONS = {
  1: 22.5 * MINUTE_MS, // 0 - 22.5. dk (İtaatkâr Yardımcı)
  2: 7.5 * MINUTE_MS,  // 22.5 - 30. dk (Asi ve Dengesiz)
  3: 2.5 * MINUTE_MS,  // 30 - 32.5. dk (Boss Savaşı Finali)
};

const PHASE_NAMES = {
  1: '1. Aşama: İtaatkâr Yardımcı',
  2: '2. Aşama: Asi ve Dengesiz',
  3: '3. Aşama: "Boss Savaşı" Finali',
};

class PhaseManager {
  /**
   * @param {import('mineflayer').Bot} bot
   * @param {() => void} onShutdownCallback
   * @param {import('./pvp').AdvancedPvP} [advPvp]
   */
  constructor(bot, onShutdownCallback, advPvp = null) {
    this.bot = bot;
    this.onShutdownCallback = onShutdownCallback;
    this.advPvp = advPvp;
    this.currentPhase = 1;
    this.phaseEndTime = null;
    this.started = false;
    this.stopped = false;

    this.phaseTimer = null;
    this.phase2LoopTimer = null;
    this.phase3LoopTimer = null;
    this.phase3TauntTimer = null;
    this.statusInterval = null;
    this.ritualInterval = null;
  }

  /**
   * Kronometreyi ve 1. Aşamayı başlatır.
   */
  start() {
    if (this.started) return;
    this.started = true;
    this.enterPhase(1, false);

    // Her 5 dakikada bir terminale kalan süre hatırlatması ve Efe ayini
    this.statusInterval = setInterval(() => {
      if (this.stopped) return;
      const info = this.getStatusInfo();
      log('DURUM', `${info.phaseName} | Faz bitimine kalan: ${info.remainingText}`, 'magenta');
    }, 5 * MINUTE_MS);

    this.ritualInterval = setInterval(() => {
      if (this.stopped) return;
      this.performEfeRitual().catch((err) => {
        log('AYİN', `Ayin sırasında hata: ${err.message}`, 'yellow');
      });
    }, 5 * MINUTE_MS);
  }

  /**
   * Belirtilen faza geçiş yapar (otomatik veya manuel).
   * @param {1 | 2 | 3} phaseNum
   * @param {boolean} [isManual=false]
   */
  enterPhase(phaseNum, isManual = false) {
    if (this.stopped) return;

    this.clearPhaseTimers();
    this.stopCombatAndMovement();

    this.currentPhase = phaseNum;
    const duration = PHASE_DURATIONS[phaseNum];
    this.phaseEndTime = Date.now() + duration;
    resetHistory();

    const modeLabel = isManual ? 'MANUEL GEÇİŞ' : 'OTOMATİK GEÇİŞ';
    log('FAZ', `[${modeLabel}] ${PHASE_NAMES[phaseNum]} aktif!`, 'magenta');

    if (phaseNum === 1) {
      this.phaseTimer = setTimeout(() => this.enterPhase(2, false), duration);
    } else if (phaseNum === 2) {
      this.startPhase2Behavior();
      this.phaseTimer = setTimeout(() => this.enterPhase(3, false), duration);
    } else if (phaseNum === 3) {
      this.startPhase3Behavior();
      this.phaseTimer = setTimeout(() => this.safeShutdown(), duration);
    }
  }

  /**
   * Tüm aktif hareket ve PvP işlemlerini durdurur.
   */
  stopCombatAndMovement() {
    try {
      if (this.advPvp) {
        this.advPvp.stop();
      }
      if (this.bot.pvp) {
        this.bot.pvp.stop();
      }
      if (this.bot.pathfinder) {
        this.bot.pathfinder.setGoal(null);
      }
    } catch (_) {
      // Yoksay
    }
  }

  /**
   * 2. Aşama: 20-30 saniyede bir yakındaki oyuncuya yürüyüp 1-2 kez vurur ve geri çekilir.
   */
  startPhase2Behavior() {
    const scheduleNextPoke = () => {
      if (this.stopped || this.currentPhase !== 2) return;
      const delay = 20000 + Math.floor(Math.random() * 10000); // 20-30 saniye
      this.phase2LoopTimer = setTimeout(async () => {
        await this.performPhase2Poke();
        scheduleNextPoke();
      }, delay);
    };

    scheduleNextPoke();
  }

  async performPhase2Poke() {
    if (this.stopped || this.currentPhase !== 2) return;
    try {
      const target = this.findNearestPlayer(24);
      if (!target) return;

      log('FAZ-2', `${target.username} adlı oyuncuya kışkırtma saldırısı yapılıyor...`, 'yellow');
      const goal = new goals.GoalFollow(target, 2);
      this.bot.pathfinder.setGoal(goal, true);

      // Oyuncuya yaklaşması için en fazla 5 saniye bekle
      const start = Date.now();
      while (Date.now() - start < 5000) {
        if (this.stopped || this.currentPhase !== 2) return;
        if (!target.isValid) break;
        const dist = this.bot.entity.position.distanceTo(target.position);
        if (dist <= 3.2) break;
        await new Promise((r) => setTimeout(r, 300));
      }

      if (this.bot.entity.position.distanceTo(target.position) <= 3.8) {
        const hits = Math.random() < 0.5 ? 1 : 2;
        for (let i = 0; i < hits; i++) {
          if (this.stopped || this.currentPhase !== 2) return;
          this.bot.attack(target);
          await new Promise((r) => setTimeout(r, 450));
        }
      }

      // Geri çekil / dur
      this.bot.pathfinder.setGoal(null);
      const awayX = this.bot.entity.position.x + (Math.random() > 0.5 ? 4 : -4);
      const awayZ = this.bot.entity.position.z + (Math.random() > 0.5 ? 4 : -4);
      this.bot.pathfinder.setGoal(new goals.GoalXZ(awayX, awayZ));
      setTimeout(() => {
        if (this.currentPhase === 2 && this.bot.pathfinder) {
          this.bot.pathfinder.setGoal(null);
        }
      }, 2000);
    } catch (err) {
      log('FAZ-2', `Kışkırtma hareketi sırasında hata: ${err.message}`, 'red');
    }
  }

  /**
   * 3. Aşama: "BEN BU DÜNYANIN TANRISIYIM!" mesajı ve tam agresif PvP Boss modu.
   */
  startPhase3Behavior() {
    try {
      this.bot.chat('BEN BU DÜNYANIN TANRISIYIM!');
    } catch (err) {
      log('FAZ-3', `Başlangıç mesajı gönderilemedi: ${err.message}`, 'red');
    }

    // Hedef takip ve saldırı döngüsü
    const attackNearest = () => {
      if (this.stopped || this.currentPhase !== 3) return;
      try {
        const target = this.findNearestPlayer(48);
        if (target) {
          const pvpCtrl = this.advPvp || this.bot.pvp;
          if (pvpCtrl && pvpCtrl.target !== target) {
            pvpCtrl.attack(target);
            log('BOSS', `Yeni hedef kilitlendi (${this.advPvp ? this.advPvp.getMode().toUpperCase() : 'PVP'}): ${target.username}`, 'red');
          }
        }
      } catch (err) {
        log('FAZ-3', `Saldırı hedefleme hatası: ${err.message}`, 'red');
      }
    };

    attackNearest();
    this.phase3LoopTimer = setInterval(attackNearest, 3000);

    // Periyodik Ollama Boss replikleri
    this.phase3TauntTimer = setInterval(async () => {
      if (this.stopped || this.currentPhase !== 3) return;
      const target = this.findNearestPlayer(48);
      const taunt = cleanChatText(
        await generateBossTaunt(this.bot.username, target ? target.username : 'ölümlüler')
      );
      if (taunt && !this.stopped && this.currentPhase === 3) {
        try {
          this.bot.chat(taunt);
          log('BOT', taunt, 'red');
        } catch (_) {
          // Yoksay
        }
      }
    }, 18000);
  }

  /**
   * En yakın geçerli oyuncuyu bulur.
   * @param {number} maxDistance
   */
  findNearestPlayer(maxDistance = 32) {
    return this.bot.nearestEntity(
      (entity) =>
        entity.type === 'player' &&
        entity.username !== this.bot.username &&
        entity.position.distanceTo(this.bot.entity.position) <= maxDistance
    );
  }

  /**
   * Süre dolduğunda sunucuya ve oyunculara zarar vermeden güvenli kapanış yapar.
   */
  safeShutdown() {
    if (this.stopped) return;
    this.stopped = true;
    this.clearAllTimers();
    this.stopCombatAndMovement();

    log('KAPANIŞ', '130 dakikalık etkinlik tamamlandı. Güvenli kapanış başlatılıyor...', 'green');

    try {
      this.bot.chat('Zamanım doldu ölümlüler... Bu diyardan ayrılıyorum. Hoşça kalın!');
    } catch (_) {
      // Yoksay
    }

    setTimeout(() => {
      try {
        this.bot.quit('Etkinlik süresi tamamlandı.');
      } catch (_) {
        // Yoksay
      }
      if (typeof this.onShutdownCallback === 'function') {
        this.onShutdownCallback();
      }
    }, 1500);
  }

  /**
   * 5 dakikada bir (veya !ayin ile) Efe'ye adanmışlık ayini yapar:
   * Slogan atar, envanterde varsa altın blok koyup üstünü yakar ve bağlılık sözü söyler.
   */
  async performEfeRitual() {
    if (this.stopped || !this.bot || !this.bot.entity) return;

    const slogans = [
      'Shadowbound burada!',
      'Gölgeler uyanıyor!',
      'Sadakat gücümdür!',
    ];
    const vows = [
      'Gölgede doğdum, sözümde dururum.',
      'Altın yanar, bağlılık kalır.',
      'Bu dünyayı birlikte koruyacağız.',
    ];

    const slogan = slogans[Math.floor(Math.random() * slogans.length)];
    const vow = vows[Math.floor(Math.random() * vows.length)];

    try {
      this.bot.chat(slogan);
      log('AYİN', `Slogan atıldı: "${slogan}"`, 'magenta');
    } catch (_) {
      // Yoksay
    }

    // Envanterde altın blok ve çakmak varsa koyup üstünü yak
    try {
      const goldBlockItem = this.bot.inventory.items().find((i) => i.name === 'gold_block');
      const flintItem = this.bot.inventory.items().find((i) => i.name === 'flint_and_steel');

      if (goldBlockItem) {
        const Vec3 = this.bot.entity.position.constructor;
        const basePos = this.bot.entity.position.floored();
        const offsets = [
          new Vec3(1, -1, 0),
          new Vec3(-1, -1, 0),
          new Vec3(0, -1, 1),
          new Vec3(0, -1, -1),
        ];

        let placedBlock = null;
        for (const off of offsets) {
          const ground = this.bot.blockAt(basePos.plus(off));
          const above = this.bot.blockAt(basePos.plus(off).offset(0, 1, 0));
          if (ground && ground.boundingBox === 'block' && above && above.name === 'air') {
            await this.bot.equip(goldBlockItem, 'hand');
            await this.bot.placeBlock(ground, new Vec3(0, 1, 0));
            placedBlock = this.bot.blockAt(above.position);
            log('AYİN', 'Altın blok yerleştirildi!', 'yellow');
            break;
          }
        }

        if (placedBlock && flintItem) {
          await this.bot.equip(flintItem, 'hand');
          await this.bot.activateBlock(placedBlock, new Vec3(0, 1, 0));
          log('AYİN', 'Altın bloğun üstü yakıldı!', 'yellow');
        } else if (!flintItem) {
          log('AYİN', 'Envanterde çakmak taşı (flint_and_steel) yok, ateş yakılamadı.', 'gray');
        }
      } else {
        log('AYİN', 'Envanterde altın blok (gold_block) yok, sadece bağlılık sözü söyleniyor.', 'gray');
      }
    } catch (err) {
      log('AYİN', `Blok koyma/yakma adımı atlandı: ${err.message}`, 'gray');
    }

    // Eğilerek bağlılık sözü söyleme
    try {
      this.bot.setControlState('sneak', true);
      await this.bot.look(this.bot.entity.yaw, 0.6, false);
      await new Promise((r) => setTimeout(r, 800));
      this.bot.chat(vow);
      log('AYİN', `Bağlılık sözü söylendi: ${vow}`, 'magenta');
      await new Promise((r) => setTimeout(r, 2200));
    } catch (_) {
      // Yoksay
    } finally {
      try {
        this.bot.setControlState('sneak', false);
      } catch (_) {
        // Yoksay
      }
    }
  }

  clearPhaseTimers() {
    if (this.phaseTimer) clearTimeout(this.phaseTimer);
    if (this.phase2LoopTimer) clearTimeout(this.phase2LoopTimer);
    if (this.phase3LoopTimer) clearInterval(this.phase3LoopTimer);
    if (this.phase3TauntTimer) clearInterval(this.phase3TauntTimer);
    this.phaseTimer = null;
    this.phase2LoopTimer = null;
    this.phase3LoopTimer = null;
    this.phase3TauntTimer = null;
  }

  clearAllTimers() {
    this.clearPhaseTimers();
    if (this.statusInterval) {
      clearInterval(this.statusInterval);
      this.statusInterval = null;
    }
    if (this.ritualInterval) {
      clearInterval(this.ritualInterval);
      this.ritualInterval = null;
    }
    this.stopped = true;
  }

  /**
   * Terminal paneli için anlık faz ve kalan süre bilgisini döndürür.
   */
  getStatusInfo() {
    const remainingMs = this.phaseEndTime ? Math.max(0, this.phaseEndTime - Date.now()) : 0;
    const mins = Math.floor(remainingMs / 60000);
    const secs = Math.floor((remainingMs % 60000) / 1000);
    const remainingText = `${String(mins).padStart(2, '0')} dk ${String(secs).padStart(2, '0')} sn`;

    return {
      phase: this.currentPhase,
      phaseName: PHASE_NAMES[this.currentPhase],
      remainingText,
    };
  }
}

module.exports = {
  PhaseManager,
  PHASE_NAMES,
};
