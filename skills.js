const { goals } = require('mineflayer-pathfinder');
const mcDataLoader = require('minecraft-data');
const { log } = require('./terminal');

const ARMOR_SLOTS = {
  head: ['netherite_helmet', 'diamond_helmet', 'iron_helmet', 'golden_helmet', 'chainmail_helmet', 'leather_helmet'],
  torso: ['netherite_chestplate', 'diamond_chestplate', 'iron_chestplate', 'golden_chestplate', 'chainmail_chestplate', 'leather_chestplate'],
  legs: ['netherite_leggings', 'diamond_leggings', 'iron_leggings', 'golden_leggings', 'chainmail_leggings', 'leather_leggings'],
  feet: ['netherite_boots', 'diamond_boots', 'iron_boots', 'golden_boots', 'chainmail_boots', 'leather_boots'],
};

const ORE_ALIASES = {
  iron_ore: ['iron_ore', 'deepslate_iron_ore'],
  coal_ore: ['coal_ore', 'deepslate_coal_ore'],
  gold_ore: ['gold_ore', 'deepslate_gold_ore'],
  diamond_ore: ['diamond_ore', 'deepslate_diamond_ore'],
  copper_ore: ['copper_ore', 'deepslate_copper_ore'],
  redstone_ore: ['redstone_ore', 'deepslate_redstone_ore'],
  lapis_ore: ['lapis_ore', 'deepslate_lapis_ore'],
  any_log: ['oak_log', 'birch_log', 'spruce_log', 'dark_oak_log', 'acacia_log', 'jungle_log', 'mangrove_log', 'cherry_log'],
  any_ore: ['coal_ore', 'deepslate_coal_ore', 'iron_ore', 'deepslate_iron_ore', 'copper_ore', 'deepslate_copper_ore', 'gold_ore', 'deepslate_gold_ore', 'diamond_ore', 'deepslate_diamond_ore'],
};

async function equipBestArmor(bot) {
  let equippedCount = 0;
  for (const [slot, priorityList] of Object.entries(ARMOR_SLOTS)) {
    for (const itemName of priorityList) {
      const item = bot.inventory.items().find((i) => i.name === itemName);
      if (item) {
        try {
          await bot.equip(item, slot);
          equippedCount++;
        } catch (_) {}
        break;
      }
    }
  }

  const shield = bot.inventory.items().find((i) => i.name === 'shield');
  if (shield) {
    try {
      await bot.equip(shield, 'off-hand');
      equippedCount++;
    } catch (_) {}
  }
  return equippedCount;
}

/**
 * Zaman aşımı ve takılma korumalı güvenli pathfinder hareketi.
 */
async function safeGoto(bot, goal, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      bot.removeListener('goal_reached', onReached);
      bot.removeListener('path_update', onPathUpdate);
      if (err) reject(err);
      else resolve();
    };

    const onReached = () => done();
    const onPathUpdate = (r) => {
      if (r.status === 'noPath') {
        try {
          bot.setControlState('jump', true);
          setTimeout(() => bot.setControlState('jump', false), 300);
        } catch (_) {}
      }
    };

    const timer = setTimeout(() => {
      try {
        bot.pathfinder.setGoal(null);
      } catch (_) {}
      done(new Error('Hedefe ulaşma zaman aşımına uğradı'));
    }, timeoutMs);

    bot.once('goal_reached', onReached);
    bot.on('path_update', onPathUpdate);

    try {
      bot.pathfinder.setGoal(goal);
    } catch (err) {
      done(err);
    }
  });
}

/**
 * Kazılacak blok için en uygun aleti (kazma/balta/kürek) kuşanır.
 */
async function equipBestToolForBlock(bot, block) {
  try {
    if (bot.pathfinder && typeof bot.pathfinder.bestHarvestTool === 'function') {
      const tool = bot.pathfinder.bestHarvestTool(block);
      if (tool) {
        await bot.equip(tool, 'hand');
      }
    }
  } catch (_) {}
}

/**
 * Maden için güvenli merdiven şeklinde aşağı kazar.
 */
async function digStaircaseDown(bot, steps = 8, isCancelled = () => false) {
  const Vec3 = bot.entity.position.constructor;
  let dug = 0;

  for (let s = 0; s < steps; s++) {
    if (isCancelled()) break;
    const pos = bot.entity.position.floored();
    // İleri +1, aşağı -1 yönünde güvenli 3 blok yüksekliğinde merdiven aç
    const targetCols = [
      pos.offset(1, 1, 0),
      pos.offset(1, 0, 0),
      pos.offset(1, -1, 0),
    ];

    for (const p of targetCols) {
      const b = bot.blockAt(p);
      if (b && b.name !== 'air' && b.name !== 'water' && b.name !== 'lava' && b.name !== 'bedrock') {
        try {
          await equipBestToolForBlock(bot, b);
          await bot.dig(b);
          dug++;
        } catch (_) {}
      }
    }

    // Bir adım ileri-aşağı in
    try {
      const nextStep = pos.offset(1, -1, 0);
      await bot.pathfinder.goto(new goals.GoalBlock(nextStep.x, nextStep.y + 1, nextStep.z));
    } catch (_) {
      break;
    }
  }
  return dug;
}

/**
 * Hedef bloğu bulamazsa pes etmez: etrafta keşif yapar veya maden ise aşağı iner!
 */
async function mineBlockByName(bot, blockName, count = 1, isCancelled = () => false) {
  const mcData = mcDataLoader(bot.version) || mcDataLoader(bot.majorVersion) || mcDataLoader('1.21.4');
  const candidateNames = ORE_ALIASES[blockName] || [blockName];
  const candidateIds = candidateNames
    .map((n) => mcData?.blocksByName?.[n]?.id)
    .filter((id) => id !== undefined);

  if (candidateIds.length === 0) {
    return `Bilinmeyen blok adı: ${blockName}`;
  }

  const isOreSearch = blockName.includes('ore') || blockName === 'any_ore';
  let mined = 0;
  let searchAttempts = 0;
  const maxSearchAttempts = 6;

  while (mined < count && searchAttempts < maxSearchAttempts) {
    if (isCancelled()) break;

    const block = bot.findBlock({
      matching: (b) => candidateIds.includes(b.type),
      maxDistance: 48,
    });

    if (block) {
      try {
        if (bot.collectBlock && typeof bot.collectBlock.collect === 'function') {
          await bot.collectBlock.collect(block);
        } else {
          await safeGoto(bot, new goals.GoalGetToBlock(block.position.x, block.position.y, block.position.z));
          await equipBestToolForBlock(bot, block);
          await bot.dig(block);
          await collectNearbyItems(bot);
        }
        mined++;
      } catch (err) {
        log('KAZI', `Bloka ulaşırken/kazarken engel: ${err.message}, başka blok aranıyor...`, 'yellow');
        searchAttempts++;
      }
    } else {
      searchAttempts++;
      log('ARAMA', `${blockName} yakında görülmedi (Deneme ${searchAttempts}/${maxSearchAttempts}), bölge taranıyor...`, 'cyan');

      if (isOreSearch && bot.entity.position.y > 16) {
        log('MADEN', 'Yüzeyde maden yok, güvenli merdiven kazısıyla yeraltına iniliyor...', 'yellow');
        await digStaircaseDown(bot, 6, isCancelled);
      } else {
        const angle = Math.random() * Math.PI * 2;
        const dist = 28;
        const tx = Math.round(bot.entity.position.x + Math.cos(angle) * dist);
        const tz = Math.round(bot.entity.position.z + Math.sin(angle) * dist);
        try {
          await safeGoto(bot, new goals.GoalXZ(tx, tz), 12000);
        } catch (_) {}
      }
    }
  }

  return mined > 0
    ? `${mined} adet ${blockName} kazıldı ve toplandı.`
    : `${maxSearchAttempts} arama turuna rağmen ${blockName} bulunamadı (konum değiştirildi).`;
}

async function collectNearbyItems(bot) {
  const dropped = Object.values(bot.entities).filter(
    (e) => e.name === 'item' && e.position.distanceTo(bot.entity.position) <= 12
  );

  if (dropped.length === 0) return 'Yakında toplanacak eşya yok.';

  let collected = 0;
  for (const itemEntity of dropped.slice(0, 6)) {
    if (!itemEntity.isValid) continue;
    try {
      await bot.pathfinder.goto(new goals.GoalNear(itemEntity.position.x, itemEntity.position.y, itemEntity.position.z, 1));
      collected++;
    } catch (_) {}
  }
  return `${collected} eşya toplandı.`;
}

async function giveItemToPlayer(bot, playerName, itemName, count = 1) {
  const target = bot.players[playerName]?.entity;
  if (!target) return `${playerName} menzilde bulunamadı.`;

  const item = bot.inventory.items().find((i) => i.name.includes(itemName.toLowerCase()));
  if (!item) return `Envanterimde "${itemName}" bulunamadı.`;

  try {
    await bot.pathfinder.goto(new goals.GoalNear(target.position.x, target.position.y, target.position.z, 2));
    await bot.lookAt(target.position.offset(0, target.height * 0.8, 0));
    const amount = Math.min(count, item.count);
    await bot.toss(item.type, null, amount);
    return `${playerName} adlı oyuncuya ${amount}x ${item.name} verildi.`;
  } catch (err) {
    return `Eşya verilemedi: ${err.message}`;
  }
}

async function craftItemByName(bot, itemName, count = 1) {
  const mcData = mcDataLoader(bot.version) || mcDataLoader(bot.majorVersion) || mcDataLoader('1.21.4');
  const itemDef = mcData?.itemsByName?.[itemName];
  if (!itemDef) return `Bilinmeyen eşya adı: ${itemName}`;

  const craftingTableId = mcData.blocksByName.crafting_table?.id;
  const tableBlock = craftingTableId
    ? bot.findBlock({ matching: craftingTableId, maxDistance: 24 })
    : null;

  const recipes = bot.recipesFor(itemDef.id, null, 1, tableBlock);
  if (!recipes || recipes.length === 0) {
    return `${itemName} üretmek için yeterli malzeme veya çalışma masası yok.`;
  }

  try {
    if (tableBlock && recipes[0].requiresTable) {
      await bot.pathfinder.goto(new goals.GoalGetToBlock(tableBlock.position.x, tableBlock.position.y, tableBlock.position.z));
    }
    await bot.craft(recipes[0], count, tableBlock);
    return `${count}x ${itemName} üretildi!`;
  } catch (err) {
    return `Üretim başarısız: ${err.message}`;
  }
}

async function placeBlockByName(bot, itemName) {
  const item = bot.inventory.items().find((i) => i.name === itemName);
  if (!item) return `Envanterimde ${itemName} yok.`;

  const Vec3 = bot.entity.position.constructor;
  const basePos = bot.entity.position.floored();
  const offsets = [
    new Vec3(1, -1, 0),
    new Vec3(-1, -1, 0),
    new Vec3(0, -1, 1),
    new Vec3(0, -1, -1),
  ];

  for (const off of offsets) {
    const ground = bot.blockAt(basePos.plus(off));
    const above = bot.blockAt(basePos.plus(off).offset(0, 1, 0));
    if (ground && ground.boundingBox === 'block' && above && above.name === 'air') {
      try {
        await bot.equip(item, 'hand');
        await bot.placeBlock(ground, new Vec3(0, 1, 0));
        return `${itemName} yerleştirildi.`;
      } catch (err) {
        return `${itemName} yerleştirilemedi: ${err.message}`;
      }
    }
  }
  return `${itemName} koymak için uygun boş zemin bulunamadı.`;
}

async function sleepInNearbyBed(bot) {
  const bed = bot.findBlock({ matching: (b) => bot.isABed(b), maxDistance: 24 });
  if (!bed) return 'Yakında yatak bulunamadı.';

  try {
    await bot.pathfinder.goto(new goals.GoalNear(bed.position.x, bed.position.y, bed.position.z, 2));
    await bot.sleep(bed);
    return 'Yatağa yatıldı, uyunuyor...';
  } catch (err) {
    return `Uyuma başarısız: ${err.message}`;
  }
}

module.exports = {
  safeGoto,
  equipBestArmor,
  mineBlockByName,
  digStaircaseDown,
  collectNearbyItems,
  giveItemToPlayer,
  craftItemByName,
  placeBlockByName,
  sleepInNearbyBed,
};
