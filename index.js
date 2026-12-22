const mineflayer = require('mineflayer');
const { pathfinder, Movements, goals } = require('mineflayer-pathfinder');
const pvp = require('mineflayer-pvp').plugin;
const collectBlock = require('mineflayer-collectblock').plugin;
const autoEat = require('mineflayer-auto-eat').loader;
const mcDataLoader = require('minecraft-data');

const {
  askQuestion,
  log,
  printStatusBanner,
  startCommandLoop,
  closeTerminal,
} = require('./terminal');
const {
  resolveModel,
  setModel,
  getActiveModel,
  generateReply,
  interpretNaturalCommand,
  classifyOwnerIntent,
  diagnoseAndRecoverError,
  detectActionIntent,
  resetHistory,
  cleanChatText,
  clampNumber,
} = require('./ai');
const { runInitialScan, scanPlayers, scanStructures } = require('./scanner');
const { PhaseManager } = require('./phases');
const { AutonomousBrain } = require('./brain');
const { AgentRunner } = require('./agent');
const { AdvancedPvP, VALID_MODES } = require('./pvp');
const {
  equipBestArmor,
  mineBlockByName,
  collectNearbyItems,
  giveItemToPlayer,
  craftItemByName,
  sleepInNearbyBed,
} = require('./skills');

/**
 * IP:Port bilgisini ayrıştırır. Port yazılmazsa 25565 kullanılır.
 * @param {string} address
 * @returns {{ host: string, port: number } | { error: string }}
 */
function parseServerAddress(address) {
  const parts = address.split(':');
  const host = parts[0].trim();
  if (!host) {
    return { error: 'Sunucu adı boş olamaz. Örnek: localhost:25565' };
  }
  const portText = parts.length > 1 ? parts.slice(1).join(':').trim() : '25565';
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || port < 1 || port > 65535) {
    return { error: `Geçersiz port: "${portText}". 1 ile 65535 arasında bir sayı yazın.` };
  }
  return { host, port };
}

/**
 * AI için botun anlık durum özetini toplar.
 * @param {import('mineflayer').Bot} bot
 */
function getBotContext(bot) {
  if (!bot || !bot.entity) return null;
  const pos = bot.entity.position;
  const nearbyPlayers = Object.values(bot.players || {})
    .filter((p) => p.entity && p.username !== bot.username)
    .map((p) => p.username);

  const items = bot.inventory ? bot.inventory.items() : [];
  const inventorySummary = items.slice(0, 8).map((i) => `${i.name}x${i.count}`).join(', ');

  return {
    health: bot.health,
    food: bot.food,
    pos: `${Math.round(pos.x)}, ${Math.round(pos.y)}, ${Math.round(pos.z)}`,
    nearbyPlayers,
    inventorySummary,
  };
}

/**
 * 1. Aşamada veya uzaktan kumandada fiziksel hareket komutlarını uygular.
 */
function executeMovementAction(bot, targetUsername, action) {
  try {
    if (action === 'stop') {
      if (bot.pvp) bot.pvp.stop();
      if (bot.pathfinder) bot.pathfinder.setGoal(null);
      log('HAREKET', 'Bot durduruldu ve PvP kapatıldı.', 'green');
      return 'Durdum.';
    }

    const player = bot.players[targetUsername];
    if (!player || !player.entity) {
      log('HAREKET', `${targetUsername} menzilde olmadığı için yanına gidilemedi.`, 'yellow');
      return `${targetUsername} menzilde değil.`;
    }

    if (action === 'come') {
      const pos = player.entity.position;
      bot.pathfinder.setGoal(new goals.GoalNear(pos.x, pos.y, pos.z, 2));
      log('HAREKET', `${targetUsername} adlı oyuncunun yanına gidiliyor...`, 'green');
      return `${targetUsername} yanına geliyorum.`;
    } else if (action === 'follow') {
      bot.pathfinder.setGoal(new goals.GoalFollow(player.entity, 2), true);
      log('HAREKET', `${targetUsername} adlı oyuncu takip ediliyor...`, 'green');
      return `${targetUsername} seni takip ediyorum.`;
    }
  } catch (err) {
    log('HAREKET', `Pathfinder hatası: ${err.message}`, 'red');
  }
  return null;
}

async function main() {
  console.clear();
  log('BAŞLATMA', 'Shadowbound Minecraft Bot Kontrol Paneli hazırlanıyor...', 'cyan');

  const versionInput = await askQuestion('1. Minecraft Sürümü (auto = Otomatik, örn: 1.21.4, 1.21.11, 26.1)', 'auto');
  const username = await askQuestion('2. Bot Kullanıcı Adı (Username)', 'ShadowBot');
  let serverAddress;
  do {
    serverAddress = parseServerAddress(await askQuestion('3. Sunucu IP Adresi ve Portu', 'localhost:25565'));
    if (serverAddress.error) log('BAĞLANTI', serverAddress.error, 'red');
  } while (serverAddress.error);
  const ownerName = await askQuestion('4. Uzaktan Kontrol Sahibi (Oyun içi Nick)', 'Efe');

  const isAutoVersion = versionInput.toLowerCase() === 'auto' || versionInput.toLowerCase() === 'otomatik';
  const botVersion = isAutoVersion ? false : versionInput;
  const { host, port } = serverAddress;
  log('BAĞLANTI', `${host}:${port} (${isAutoVersion ? 'Otomatik Sürüm' : versionInput}) sunucusuna "${username}" olarak bağlanılıyor...`, 'yellow');

  let bot;
  try {
    bot = mineflayer.createBot({
      host,
      port,
      username,
      version: botVersion,
      checkTimeoutInterval: 60 * 1000,
    });
  } catch (err) {
    log('HATA', `Bot oluşturulamadı: ${err.message}`, 'red');
    closeTerminal();
    process.exit(1);
  }

  bot.loadPlugin(pathfinder);
  bot.loadPlugin(pvp);
  bot.loadPlugin(collectBlock);
  bot.loadPlugin(autoEat);

  let phaseManager = null;
  let brain = null;
  let agentRunner = null;
  let advPvp = null;
  let initialized = false;
  let isReplying = false;

  const cleanExit = (code = 0) => {
    if (advPvp) advPvp.stop();
    if (agentRunner) agentRunner.cancel();
    if (brain) brain.stop();
    if (phaseManager) phaseManager.clearAllTimers();
    closeTerminal();
    process.exit(code);
  };

  /**
   * Herhangi bir hatayı AI ile analiz edip otomatik kurtarma aksiyonu uygular.
   */
  const autoHealError = async (err, context = 'genel') => {
    const msg = err && err.message ? err.message : String(err);
    log('OTO-ONARIM', `Hata yakalandı (${context}): ${msg}. AI analiz ediyor...`, 'yellow');
    const diagnosis = await diagnoseAndRecoverError(msg, context);
    log('AI-TEŞHİS', `[${diagnosis.action}] ${diagnosis.explanation}`, 'cyan');

    try {
      if (diagnosis.action === 'reset_movement') {
        if (bot.pathfinder) bot.pathfinder.setGoal(null);
      } else if (diagnosis.action === 'stop_pvp') {
        if (advPvp) advPvp.stop();
        if (bot.pvp) bot.pvp.stop();
        if (bot.pathfinder) bot.pathfinder.setGoal(null);
      } else if (diagnosis.action === 'clear_history') {
        resetHistory();
      }
    } catch (_) {
      // Kurtarma sırasında ikincil hatayı yoksay
    }
  };

  /**
   * Hem terminalden hem oyun içi sahip sohbetinden gelen komutları işler.
   */
  const handleControlCommand = async (rawInput, sourcePlayer = null) => {
    const parts = rawInput.trim().split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const args = parts.slice(1);
    const targetPlayer = args[0] || sourcePlayer || ownerName;

    const replyToSource = (text) => {
      if (!text) return;
      const safeText = cleanChatText(text);
      if (sourcePlayer && safeText) {
        try {
          bot.chat(safeText);
        } catch (err) {
          log('KOMUT', `Yanıt sohbete yazılamadı: ${err.message}. Bağlantıyı kontrol edin.`, 'yellow');
        }
      }
      log('KOMUT', text, 'green');
    };

    switch (cmd) {
      case '!yardim': {
        const helpText =
          'Komutlar: !durum | !tara | !faz1..3 | !pvp <mod> | !gel | !takip | !dur | !git <x> <y> <z> | !saldir <nick> | !kac | !kaz <blok> [adet] | !yap <esya> [adet] | !ver <nick> <esya> | !topla | !zirh | !uyu | !envanter | !ayin | !model | !cikis';
        // Sabit metin: 220 karakter sınırına takılmaması için doğrudan yazılır
        if (sourcePlayer) bot.chat(helpText);
        log('KOMUT', helpText, 'green');
        break;
      }
      case '!pvp': {
        const modeArg = args[0];
        if (!modeArg) {
          replyToSource(`Aktif PvP modu: ${advPvp.getMode()} | Modlar: ${VALID_MODES.join(', ')}`);
          break;
        }
        if (advPvp.setMode(modeArg)) {
          replyToSource(`PvP modu "${advPvp.getMode()}" olarak ayarlandı.`);
        } else {
          replyToSource(`Geçersiz mod! Seçenekler: ${VALID_MODES.join(', ')}`);
        }
        break;
      }
      case '!durum': {
        const info = phaseManager.getStatusInfo();
        printStatusBanner({
          username: bot.username,
          host,
          port,
          phaseName: info.phaseName,
          remainingText: info.remainingText,
        });
        scanPlayers(bot);
        if (sourcePlayer) {
          replyToSource(`${info.phaseName} | Kalan: ${info.remainingText}`);
        }
        break;
      }
      case '!tara': {
        scanPlayers(bot);
        await scanStructures(bot);
        if (sourcePlayer) replyToSource('Tarama tamamlandı, sonuçlar terminalde.');
        break;
      }
      case '!faz1':
        phaseManager.enterPhase(1, true);
        if (sourcePlayer) replyToSource('1. Aşamaya geçildi.');
        break;
      case '!faz2':
        phaseManager.enterPhase(2, true);
        if (sourcePlayer) replyToSource('2. Aşamaya geçildi.');
        break;
      case '!faz3':
        phaseManager.enterPhase(3, true);
        break;
      case '!gel': {
        const msg = executeMovementAction(bot, targetPlayer, 'come');
        if (sourcePlayer && msg) replyToSource(msg);
        break;
      }
      case '!takip': {
        const msg = executeMovementAction(bot, targetPlayer, 'follow');
        if (sourcePlayer && msg) replyToSource(msg);
        break;
      }
      case '!dur': {
        if (advPvp) advPvp.stop();
        if (agentRunner) agentRunner.cancel();
        const msg = executeMovementAction(bot, targetPlayer, 'stop');
        if (sourcePlayer && msg) replyToSource(msg);
        break;
      }
      case '!git': {
        const [x, y, z] = args.map(Number);
        if (![x, y, z].every(Number.isFinite)) {
          replyToSource('Kullanım: !git <x> <y> <z>');
          break;
        }
        bot.pathfinder.setGoal(new goals.GoalBlock(x, y, z));
        replyToSource(`Konuma gidiliyor: ${x}, ${y}, ${z}`);
        break;
      }
      case '!saldir': {
        const victimName = args[0];
        if (!victimName) {
          replyToSource('Kullanım: !saldir <oyuncu>');
          break;
        }
        const target = bot.players[victimName]?.entity;
        if (!target) {
          replyToSource(`${victimName} menzilde bulunamadı.`);
          break;
        }
        advPvp.attack(target);
        replyToSource(`${victimName} hedefine ${advPvp.getMode().toUpperCase()} PvP ile saldırılıyor!`);
        break;
      }
      case '!kac': {
        if (!bot.entity) break;
        const pos = bot.entity.position;
        const rx = Math.round(pos.x + (Math.random() > 0.5 ? 10 : -10));
        const rz = Math.round(pos.z + (Math.random() > 0.5 ? 10 : -10));
        if (advPvp) advPvp.stop();
        if (bot.pvp) bot.pvp.stop();
        bot.pathfinder.setGoal(new goals.GoalXZ(rx, rz));
        replyToSource('Hızla uzaklaşıyorum!');
        break;
      }
      case '!envanter': {
        const items = bot.inventory.items();
        if (items.length === 0) {
          replyToSource('Envanterim tamamen boş.');
        } else {
          const summary = items.slice(0, 8).map((i) => `${i.name} x${i.count}`).join(', ');
          replyToSource(`Envanter (${items.length} yığın): ${summary}`);
        }
        break;
      }
      case '!ayin': {
        await phaseManager.performEfeRitual();
        break;
      }
      case '!kaz': {
        const blockName = args[0];
        const count = clampNumber(parseInt(args[1], 10), 1, 64, 1);
        if (!blockName) {
          replyToSource('Kullanım: !kaz <blok_adi> [adet] (örn: !kaz oak_log 3)');
          break;
        }
        replyToSource(`${count}x ${blockName} kazılmaya başlanıyor...`);
        const res = await mineBlockByName(bot, blockName, count);
        replyToSource(res);
        break;
      }
      case '!yap': {
        const itemName = args[0];
        const count = clampNumber(parseInt(args[1], 10), 1, 64, 1);
        if (!itemName) {
          replyToSource('Kullanım: !yap <esya_adi> [adet] (örn: !yap oak_planks 4)');
          break;
        }
        const res = await craftItemByName(bot, itemName, count);
        replyToSource(res);
        break;
      }
      case '!ver': {
        const receiver = args[0];
        const itemName = args[1];
        const count = clampNumber(parseInt(args[2], 10), 1, 64, 1);
        if (!receiver || !itemName) {
          replyToSource('Kullanım: !ver <oyuncu> <esya_adi> [adet]');
          break;
        }
        const res = await giveItemToPlayer(bot, receiver, itemName, count);
        replyToSource(res);
        break;
      }
      case '!topla': {
        const res = await collectNearbyItems(bot);
        replyToSource(res);
        break;
      }
      case '!zirh': {
        const count = await equipBestArmor(bot);
        replyToSource(count > 0 ? `${count} parça zırh/kalkan kuşanıldı.` : 'Kuşanılacak yeni zırh bulunamadı.');
        break;
      }
      case '!uyu': {
        const res = await sleepInNearbyBed(bot);
        replyToSource(res);
        break;
      }
      case '!model': {
        if (args[0]) {
          setModel(args[0]);
          replyToSource(`Aktif AI modeli değiştirildi: ${getActiveModel()}`);
        } else {
          replyToSource(`Aktif AI modeli: ${getActiveModel()} (Örn: !model qwen3.8:27b)`);
        }
        break;
      }
      case '!soyle': {
        // Oyun içinden gelen metin temizlenir, terminale yazılan aynen gider
        const text = sourcePlayer ? cleanChatText(args.join(' ')) : args.join(' ');
        if (text) {
          bot.chat(text);
          log('BOT -> SOHBET', text, 'green');
        }
        break;
      }
      case '!cikis':
      case '!quit': {
        log('SİSTEM', 'Bot sunucudan güvenli şekilde ayrılıyor...', 'yellow');
        try {
          bot.quit('Sahip komutuyla kapatıldı.');
        } catch (_) {}
        cleanExit(0);
        break;
      }
      default: {
        // Hazır komut değilse qwen3.5 ReAct Ajan Döngüsü ile hedefi adım adım gerçekleştir
        const naturalText = rawInput.replace(/^!/, '').trim();
        agentRunner.runGoal(naturalText, sourcePlayer || ownerName, replyToSource).catch(async (err) => {
          await autoHealError(err, 'ajan hedef yürütme');
        });
      }
    }
  };

  bot.once('spawn', async () => {
    if (initialized) return;
    initialized = true;

    try {
      const mcData = mcDataLoader(bot.version) || mcDataLoader(bot.majorVersion) || mcDataLoader('1.21.4');
      if (mcData) {
        const movements = new Movements(bot, mcData);
        movements.canDig = true;
        movements.allow1by1towers = true;
        bot.pathfinder.setMovements(movements);
      }
      if (bot.autoEat) {
        bot.autoEat.options = {
          priority: 'foodPoints',
          startAt: 16,
          bannedFood: ['rotten_flesh', 'spider_eye', 'poisonous_potato'],
        };
      }
      log('SÜRÜM', `Sunucu sürümü algılandı: ${bot.version}`, 'green');
    } catch (err) {
      await autoHealError(err, 'minecraft-data yükleme');
    }

    await resolveModel();

    advPvp = new AdvancedPvP(bot);

    phaseManager = new PhaseManager(bot, () => cleanExit(0), advPvp);
    phaseManager.start();

    brain = new AutonomousBrain(bot, phaseManager, ownerName, advPvp);
    brain.start();

    agentRunner = new AgentRunner(bot);

    const status = phaseManager.getStatusInfo();
    printStatusBanner({
      username: bot.username,
      host,
      port,
      phaseName: status.phaseName,
      remainingText: status.remainingText,
    });
    log('KONTROL', `Uzaktan oyun içi kontrol sahibi: ${ownerName} (Komutlar için !yardim yazın)`, 'cyan');

    await runInitialScan(bot);

    startCommandLoop(async (input) => {
      if (input.startsWith('!')) {
        await handleControlCommand(input, null);
      } else {
        try {
          bot.chat(input);
          log('SEN -> SOHBET', input, 'green');
        } catch (err) {
          await autoHealError(err, 'terminal sohbet gönderme');
        }
      }
    });
  });

  bot.on('chat', async (sender, message) => {
    if (sender === bot.username) return;
    log('SOHBET', `${sender}: ${message}`, 'white');

    if (brain) brain.recordPlayerInteraction(sender);
    if (!phaseManager || phaseManager.stopped) return;

    // Uzaktan kontrol sahibi oyun içinden "!" komutu yazarsa çalıştır
    if (ownerName && sender.toLowerCase() === ownerName.toLowerCase() && message.trim().startsWith('!')) {
      try {
        await handleControlCommand(message.trim(), sender);
      } catch (err) {
        await autoHealError(err, 'uzaktan komut');
      }
      return;
    }

    const currentPhase = phaseManager.currentPhase;

    // 1. Aşamada fiziksel eylem kontrolü
    if (currentPhase === 1) {
      const action = detectActionIntent(message);
      if (action) {
        executeMovementAction(bot, sender, action);
      }
    }

    // Sahip "!" kullanmadan normal sohbette görev verdiyse (örn: "maden yap", "odun getir") AI ajanını çalıştır
    if (ownerName && sender.toLowerCase() === ownerName.toLowerCase()) {
      const intent = await classifyOwnerIntent(message);
      if (intent === 'TASK') {
        agentRunner
          .runGoal(message, sender, (txt) => {
            const safeText = cleanChatText(txt);
            if (!safeText) return;
            try {
              bot.chat(safeText);
            } catch (err) {
              log('AJAN -> SOHBET', `Mesaj yazılamadı: ${err.message}. Bağlantıyı kontrol edin.`, 'yellow');
            }
            log('AJAN -> SOHBET', safeText, 'cyan');
          })
          .catch(async (err) => {
            await autoHealError(err, 'sahip doğal görev');
          });
        return;
      }
    }

    if (isReplying) return;
    isReplying = true;

    try {
      const context = getBotContext(bot);
      const reply = cleanChatText(await generateReply(currentPhase, bot.username, sender, message, context));
      if (reply && !phaseManager.stopped) {
        bot.chat(reply);
        log('BOT -> SOHBET', reply, 'cyan');
      }
    } catch (err) {
      await autoHealError(err, 'sohbet yanıtı');
    } finally {
      isReplying = false;
    }
  });

  bot.on('playerJoined', (player) => {
    if (initialized && brain) {
      brain.onPlayerJoined(player).catch(() => {});
    }
  });

  bot.on('entityHurt', (entity) => {
    if (initialized && brain && bot.entity && entity === bot.entity) {
      brain.onBotHurt();
    }
  });

  bot.on('kicked', (reason) => {
    log('BAĞLANTI', `Bot sunucudan atıldı: ${reason}`, 'red');
    cleanExit(1);
  });

  bot.on('error', async (err) => {
    await autoHealError(err, 'bot.error');
  });

  bot.on('end', (reason) => {
    log('BAĞLANTI', `Sunucu bağlantısı sonlandı (${reason || 'Bilinmeyen sebep'}).`, 'yellow');
    cleanExit(0);
  });

  process.on('uncaughtException', async (err) => {
    await autoHealError(err, 'uncaughtException');
  });

  process.on('unhandledRejection', async (reason) => {
    await autoHealError(reason, 'unhandledRejection');
  });

  process.on('SIGINT', () => {
    log('SİSTEM', 'Ctrl+C algılandı, güvenli çıkış yapılıyor...', 'yellow');
    try {
      if (bot) bot.quit('CTRL+C');
    } catch (_) {}
    cleanExit(0);
  });
}

main().catch((err) => {
  console.error('Kritik başlatma hatası:', err);
  closeTerminal();
  process.exit(1);
});
