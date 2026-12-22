const { goals } = require('mineflayer-pathfinder');
const { log } = require('./terminal');

const SWORD_PRIORITY = [
  'netherite_sword',
  'diamond_sword',
  'iron_sword',
  'stone_sword',
  'golden_sword',
  'wooden_sword',
];

const AXE_PRIORITY = [
  'netherite_axe',
  'diamond_axe',
  'iron_axe',
  'stone_axe',
  'golden_axe',
  'wooden_axe',
];

const SPEAR_PRIORITY = [
  'netherite_spear',
  'diamond_spear',
  'iron_spear',
  'golden_spear',
  'stone_spear',
  'wooden_spear',
  'spear',
  'trident',
];

const VALID_MODES = ['auto', 'crystal', 'mace', 'spear', 'spear_mace', 'axe', 'sword', 'punch'];

class AdvancedPvP {
  /**
   * @param {import('mineflayer').Bot} bot
   */
  constructor(bot) {
    this.bot = bot;
    this.mode = 'auto';
    this.target = null;
    this.loopTimer = null;
    this.lastAttackTime = 0;
    this.lastCrystalTime = 0;
    this.lastWindChargeTime = 0;
    this.lastEatTime = 0;
    this.strafeDir = 1;
    this.lastStrafeSwitch = 0;
    this.isBusy = false;
  }

  /**
   * PvP modunu ayarlar.
   * @param {string} mode
   */
  setMode(mode) {
    const normalized = (mode || 'auto').toLowerCase().replace('-', '_');
    if (!VALID_MODES.includes(normalized)) {
      return false;
    }
    this.mode = normalized;
    log('PVP', `PvP modu ayarlandı: ${this.mode.toUpperCase()}`, 'magenta');
    return true;
  }

  getMode() {
    return this.mode;
  }

  /**
   * Belirtilen hedefe gelişmiş PvP saldırısı başlatır.
   * @param {import('prismarine-entity').Entity} entity
   */
  attack(entity) {
    if (!entity || !entity.isValid) return;
    this.target = entity;

    if (!this.loopTimer) {
      this.loopTimer = setInterval(() => {
        this.tick().catch(() => {});
      }, 120);
    }
  }

  /**
   * Tüm PvP saldırı ve hareketlerini durdurur.
   */
  stop() {
    this.target = null;
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    try {
      this.bot.setControlState('sprint', false);
      this.bot.setControlState('jump', false);
      this.bot.setControlState('left', false);
      this.bot.setControlState('right', false);
      this.bot.setControlState('forward', false);
      if (this.bot.pvp) this.bot.pvp.stop();
      if (this.bot.pathfinder) this.bot.pathfinder.setGoal(null);
    } catch (_) {}
  }

  findItem(nameOrList) {
    const items = this.bot.inventory ? this.bot.inventory.items() : [];
    if (Array.isArray(nameOrList)) {
      for (const n of nameOrList) {
        const found = items.find((i) => i.name === n);
        if (found) return found;
      }
      return null;
    }
    return items.find((i) => i.name === nameOrList) || null;
  }

  findSpear() {
    const exact = this.findItem(SPEAR_PRIORITY);
    if (exact) return exact;
    const items = this.bot.inventory ? this.bot.inventory.items() : [];
    return items.find((i) => i.name.includes('spear')) || null;
  }

  async safeEquip(item, destination = 'hand') {
    if (!item) return false;
    try {
      if (destination === 'hand' && this.bot.heldItem && this.bot.heldItem.type === item.type) {
        return true;
      }
      await this.bot.equip(item, destination);
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * Savaş sırasında off-hand (Totem öncelikli, yoksa Kalkan) ve acil Gapples yönetimi.
   */
  async handleSurvivalInCombat() {
    const now = Date.now();
    const totem = this.findItem('totem_of_undying');
    const shield = this.findItem('shield');

    // Can kritikse veya Crystal PvP'deysek Totem kuşan
    if (totem && (this.bot.health <= 12 || this.mode === 'crystal')) {
      await this.safeEquip(totem, 'off-hand');
    } else if (shield && !this.bot.inventory.slots[45]) {
      await this.safeEquip(shield, 'off-hand');
    }

    // Can düşükse Golden Apple ye
    if (this.bot.health <= 11 && now - this.lastEatTime > 4000) {
      const gapple = this.findItem(['enchanted_golden_apple', 'golden_apple']);
      if (gapple) {
        this.lastEatTime = now;
        try {
          await this.safeEquip(gapple, 'hand');
          await this.bot.consume();
        } catch (_) {}
      }
    }
  }

  /**
   * Envanter ve duruma göre en mantıklı PvP stilini seçer.
   */
  resolveActiveStyle(dist) {
    if (this.mode !== 'auto') return this.mode;

    const hasCrystal = this.findItem('end_crystal');
    const hasMace = this.findItem('mace');
    const hasSpear = this.findSpear();
    const hasSword = this.findItem(SWORD_PRIORITY);
    const hasAxe = this.findItem(AXE_PRIORITY);

    // 1. Crystal PvP (yakın/orta menzilde kristal varsa)
    if (hasCrystal && dist <= 7.5 && (this.findItem('obsidian') || this.findNearbyObsidian(this.target.position))) {
      return 'crystal';
    }
    // 2. Spear-Mace kombosu (ikisi de varsa)
    if (hasSpear && hasMace) {
      return 'spear_mace';
    }
    // 3. Mace PvP
    if (hasMace) {
      return 'mace';
    }
    // 4. Spear PvP
    if (hasSpear) {
      return 'spear';
    }
    // 5. Kalkan kıran Axe veya Sword PvP
    if (hasAxe && this.targetHasShield()) {
      return 'axe';
    }
    if (hasSword) return 'sword';
    if (hasAxe) return 'axe';

    return 'punch';
  }

  targetHasShield() {
    if (!this.target || !Array.isArray(this.target.equipment)) return false;
    return this.target.equipment.some((eq) => eq && eq.name === 'shield');
  }

  findNearbyObsidian(centerPos) {
    return this.bot.findBlock({
      point: centerPos,
      matching: (b) => b.name === 'obsidian' || b.name === 'bedrock',
      maxDistance: 4.5,
      useExtraInfo: (b) => {
        const above = this.bot.blockAt(b.position.offset(0, 1, 0));
        return above && above.name === 'air';
      },
    });
  }

  /**
   * Ana PvP döngü adımı.
   */
  async tick() {
    if (this.isBusy) return;
    if (!this.target || !this.target.isValid || !this.bot.entity) {
      this.stop();
      return;
    }

    this.isBusy = true;
    try {
      await this.handleSurvivalInCombat();

      const dist = this.bot.entity.position.distanceTo(this.target.position);
      await this.bot.lookAt(this.target.position.offset(0, (this.target.height || 1.8) * 0.85, 0), true);

      const style = this.resolveActiveStyle(dist);

      switch (style) {
        case 'crystal':
          await this.runCrystalPvP(dist);
          break;
        case 'mace':
          await this.runMacePvP(dist);
          break;
        case 'spear':
          await this.runSpearPvP(dist);
          break;
        case 'spear_mace':
          await this.runSpearMacePvP(dist);
          break;
        case 'axe':
          await this.runMeleePvP(dist, 'axe');
          break;
        case 'sword':
          await this.runMeleePvP(dist, 'sword');
          break;
        case 'punch':
        default:
          await this.runMeleePvP(dist, 'punch');
          break;
      }
    } finally {
      this.isBusy = false;
    }
  }

  /**
   * Hedefe doğru pathfinder + strafe hareketi uygular.
   */
  moveTowardsTarget(dist, idealRange = 2.8) {
    const now = Date.now();
    if (now - this.lastStrafeSwitch > 1400) {
      this.strafeDir = -this.strafeDir;
      this.lastStrafeSwitch = now;
    }

    if (dist > idealRange + 1.5) {
      this.bot.setControlState('left', false);
      this.bot.setControlState('right', false);
      if (this.bot.pathfinder) {
        this.bot.pathfinder.setGoal(new goals.GoalFollow(this.target, Math.max(1, idealRange - 0.5)), true);
      }
    } else {
      if (this.bot.pathfinder) this.bot.pathfinder.setGoal(null);
      this.bot.setControlState('forward', dist > idealRange);
      this.bot.setControlState('sprint', dist > idealRange);
      this.bot.setControlState('left', this.strafeDir > 0);
      this.bot.setControlState('right', this.strafeDir < 0);
    }
  }

  /**
   * Crystal PvP: Obsidian yerleştir/bul -> End Crystal koy -> Kristali patlat.
   */
  async runCrystalPvP(dist) {
    const now = Date.now();
    if (dist > 5.5) {
      this.moveTowardsTarget(dist, 3.5);
      return;
    }

    // 1. Etrafta patlatılmamış End Crystal varsa hemen vur!
    const crystalEntity = this.bot.nearestEntity(
      (e) => e.name === 'end_crystal' && e.position.distanceTo(this.target.position) <= 5.5
    );
    if (crystalEntity) {
      try {
        await this.bot.lookAt(crystalEntity.position.offset(0, 0.5, 0), true);
        this.bot.attack(crystalEntity);
        this.lastCrystalTime = now;
        return;
      } catch (_) {}
    }

    if (now - this.lastCrystalTime < 350) return;

    // 2. Hedefin yanında uygun Obsidian/Bedrock bul veya Obsidian koy
    let baseBlock = this.findNearbyObsidian(this.target.position);
    if (!baseBlock) {
      const obsidian = this.findItem('obsidian');
      if (obsidian) {
        const Vec3 = this.bot.entity.position.constructor;
        const tPos = this.target.position.floored();
        const candidates = [tPos.offset(1, -1, 0), tPos.offset(-1, -1, 0), tPos.offset(0, -1, 1), tPos.offset(0, -1, -1)];
        for (const p of candidates) {
          const ground = this.bot.blockAt(p);
          const above = this.bot.blockAt(p.offset(0, 1, 0));
          if (ground && ground.boundingBox === 'block' && above && above.name === 'air' && this.bot.entity.position.distanceTo(p) <= 4.5) {
            try {
              await this.safeEquip(obsidian, 'hand');
              await this.bot.placeBlock(ground, new Vec3(0, 1, 0));
              baseBlock = this.bot.blockAt(above.position);
              break;
            } catch (_) {}
          }
        }
      }
    }

    // 3. End Crystal yerleştir
    const crystalItem = this.findItem('end_crystal');
    if (baseBlock && crystalItem) {
      try {
        const Vec3 = this.bot.entity.position.constructor;
        await this.safeEquip(crystalItem, 'hand');
        await this.bot.lookAt(baseBlock.position.offset(0.5, 1, 0.5), true);
        await this.bot.activateBlock(baseBlock, new Vec3(0, 1, 0));
        this.lastCrystalTime = now;
      } catch (_) {}
    } else {
      // Kristal/Obsidian koyulamıyorsa Melee'ye düş
      await this.runMeleePvP(dist, this.findItem(SWORD_PRIORITY) ? 'sword' : 'axe');
    }
  }

  /**
   * Mace PvP: Wind Charge / zıplama ile yükselip düşerken Mace Smash vuruşu yapar.
   */
  async runMacePvP(dist) {
    const now = Date.now();
    const mace = this.findItem('mace');
    if (!mace) {
      await this.runMeleePvP(dist, 'sword');
      return;
    }

    this.moveTowardsTarget(dist, 2.8);

    // Wind Charge varsa ve yerdeysek yukarı fırlat!
    const windCharge = this.findItem('wind_charge');
    if (windCharge && this.bot.entity.onGround && dist <= 6 && now - this.lastWindChargeTime > 1600) {
      this.lastWindChargeTime = now;
      try {
        await this.safeEquip(windCharge, 'hand');
        await this.bot.look(this.bot.entity.yaw, -Math.PI / 2, true); // Tam aşağı bak
        this.bot.setControlState('jump', true);
        this.bot.activateItem();
        setTimeout(() => {
          try { this.bot.setControlState('jump', false); } catch (_) {}
        }, 250);
        return;
      } catch (_) {}
    }

    // Havadaysak veya düşüyorsak Mace kuşanıp Smash vuruşu yap!
    const isFalling = !this.bot.entity.onGround && this.bot.entity.velocity.y < -0.05;
    if (dist <= 3.6 && (isFalling || now - this.lastAttackTime > 850)) {
      if (this.bot.entity.onGround && !windCharge) {
        this.bot.setControlState('jump', true);
        setTimeout(() => {
          try { this.bot.setControlState('jump', false); } catch (_) {}
        }, 180);
      }
      await this.safeEquip(mace, 'hand');
      this.performTimedAttack(800);
    }
  }

  /**
   * Spear PvP: Mesafe kontrolü + sprint hız bonusu + strafe.
   */
  async runSpearPvP(dist) {
    const spear = this.findSpear();
    if (!spear) {
      await this.runMeleePvP(dist, 'sword');
      return;
    }

    await this.safeEquip(spear, 'hand');
    // Mızrak için biraz daha geniş menzil (3.4 blok) + sprint charge
    this.moveTowardsTarget(dist, 3.4);

    if (dist <= 4.4) {
      this.bot.setControlState('sprint', true);
      this.performTimedAttack(750);
    }
  }

  /**
   * Spear-Mace PvP: Mızrak ile yaklaşma/dürtme + Wind Charge / zıplama ile Mace Smash + Kalkan kırma.
   */
  async runSpearMacePvP(dist) {
    const now = Date.now();
    const spear = this.findSpear();
    const mace = this.findItem('mace');
    const windCharge = this.findItem('wind_charge');

    // Hedef kalkan tutuyorsa önce Axe ile kalkanı kır
    if (dist <= 3.4 && this.targetHasShield()) {
      const axe = this.findItem(AXE_PRIORITY);
      if (axe) {
        await this.safeEquip(axe, 'hand');
        this.performTimedAttack(900);
        return;
      }
    }

    // Havada düşerken kesinlikle Mace ile vur (Smash Attack!)
    const isFalling = !this.bot.entity.onGround && this.bot.entity.velocity.y < -0.05;
    if (isFalling && mace && dist <= 3.8) {
      await this.safeEquip(mace, 'hand');
      this.performTimedAttack(650);
      return;
    }

    // Wind Charge ile yükselme fırsatı
    if (windCharge && mace && this.bot.entity.onGround && dist <= 5.5 && now - this.lastWindChargeTime > 1800) {
      this.lastWindChargeTime = now;
      try {
        await this.safeEquip(windCharge, 'hand');
        await this.bot.look(this.bot.entity.yaw, -Math.PI / 2, true);
        this.bot.setControlState('jump', true);
        this.bot.activateItem();
        setTimeout(() => {
          try { this.bot.setControlState('jump', false); } catch (_) {}
        }, 250);
        return;
      } catch (_) {}
    }

    // Orta mesafede (3.2 - 4.5m) Spear ile dürt/charge yap
    if (spear) {
      this.moveTowardsTarget(dist, 3.3);
      if (dist <= 4.3) {
        this.bot.setControlState('sprint', true);
        await this.safeEquip(spear, 'hand');
        this.performTimedAttack(700);
      }
    } else if (mace) {
      await this.runMacePvP(dist);
    } else {
      await this.runMeleePvP(dist, 'sword');
    }
  }

  /**
   * Gelişmiş Axe / Sword / Punch PvP:
   * Kalkan kırma, zıplayarak kritik vuruş (Crit), W-Tap sprint reseti ve Strafe.
   */
  async runMeleePvP(dist, subStyle) {
    this.moveTowardsTarget(dist, 2.7);

    // Hedef kalkan tutuyorsa otomatik Axe'a geç
    let chosenStyle = subStyle;
    if (this.targetHasShield() && this.findItem(AXE_PRIORITY)) {
      chosenStyle = 'axe';
    }

    let cooldownMs = 600;
    if (chosenStyle === 'axe') {
      const axe = this.findItem(AXE_PRIORITY);
      if (axe) {
        await this.safeEquip(axe, 'hand');
        cooldownMs = 950;
      }
    } else if (chosenStyle === 'sword') {
      const sword = this.findItem(SWORD_PRIORITY);
      if (sword) {
        await this.safeEquip(sword, 'hand');
        cooldownMs = 620;
      }
    } else {
      // Punch PvP (el boş)
      cooldownMs = 450;
      if (this.bot.heldItem) {
        try {
          await this.bot.unequip('hand');
        } catch (_) {}
      }
    }

    if (dist <= 3.4) {
      // Kritik vuruş için zıpla
      if (this.bot.entity.onGround && Math.random() < 0.7) {
        this.bot.setControlState('jump', true);
        setTimeout(() => {
          try { this.bot.setControlState('jump', false); } catch (_) {}
        }, 180);
      }
      this.performTimedAttack(cooldownMs);
    }
  }

  /**
   * 1.9+ saldırı bekleme süresine uyarak W-Tap (sprint reset) ile vurur.
   */
  performTimedAttack(cooldownMs) {
    const now = Date.now();
    if (now - this.lastAttackTime < cooldownMs) return;
    if (!this.target || !this.target.isValid) return;

    try {
      // W-Tap knockback sıfırlama
      this.bot.setControlState('sprint', false);
      this.bot.attack(this.target);
      this.lastAttackTime = now;
      setTimeout(() => {
        try {
          if (this.target) this.bot.setControlState('sprint', true);
        } catch (_) {}
      }, 60);
    } catch (_) {}
  }
}

module.exports = {
  AdvancedPvP,
  VALID_MODES,
};
