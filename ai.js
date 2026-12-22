const axios = require('axios');
const { log } = require('./terminal');

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const OLLAMA_CHAT_URL = `${OLLAMA_BASE_URL}/api/chat`;
const OLLAMA_TAGS_URL = `${OLLAMA_BASE_URL}/api/tags`;
const OLLAMA_TIMEOUT_MS = 45000;

let activeModel = process.env.OLLAMA_MODEL || null;

// Her faz için özel sistem talimatları
const PHASE_SYSTEM_PROMPTS = {
  1: (botName, ctx) =>
    `Sen Minecraft dünyasında "${botName}" adında çok zeki, kibar, yardımsever ve Efe'ye sadık bir yardımcısın. ` +
    `${ctx} ` +
    `Oyuncuların tüm sorularını nazikçe, akıllıca ve net Türkçe cümlelerle yanıtla. ` +
    `Cevapların Minecraft sohbetine sığacak kadar kısa olsun (en fazla 1-2 cümle, 180 karakteri geçme).`,

  2: (botName, ctx) =>
    `Sen Minecraft dünyasında "${botName}" adında artık sabrı taşmış, asi, alaycı, sinirli ve dengesiz ama zeki bir karaktersin. ` +
    `${ctx} ` +
    `Artık sıradan oyuncuların emirlerini dinlemiyorsun; sadece Efe'ye saygı duyarsın. ` +
    `Kısa, iğneleyici ve dengesiz Türkçe cevaplar ver (en fazla 1-2 cümle, 180 karakteri geçme).`,

  3: (botName, ctx) =>
    `Sen Minecraft dünyasında "${botName}" adında kendini bu dünyanın mutlak tanrısı ilan etmiş acımasız bir Boss karakterisin! ` +
    `${ctx} ` +
    `Tüm oyunculara tepeden bak, onları tehdit et, korkusuz ve görkemli konuş. ` +
    `Kısa, ürkütücü ve boss tarzı Türkçe replikler söyle (en fazla 1-2 cümle, 180 karakteri geçme).`,
};

const chatHistory = [];
const MAX_HISTORY = 10;
let lastDiagnosisTime = 0;

/**
 * Yerel Ollama'daki modelleri tarar ve qwen3.5 (yoksa qwen3.8) modelini otomatik seçer.
 * @returns {Promise<string>}
 */
async function resolveModel(forceRefresh = false) {
  if (activeModel && !forceRefresh) return activeModel;

  try {
    const res = await axios.get(OLLAMA_TAGS_URL, { timeout: 5000 });
    const models = (res.data?.models || []).map((m) => m.name);

    const qwen35 = models.find((m) => m.toLowerCase().includes('qwen3.5'));
    const qwen38 = models.find((m) => m.toLowerCase().includes('qwen3.8'));
    const chosen = qwen35 || qwen38 || models[0] || 'qwen3.5:9b';

    activeModel = chosen;
    log('OLLAMA', `Aktif yapay zeka modeli seçildi: ${activeModel}`, 'green');
    return activeModel;
  } catch (err) {
    activeModel = activeModel || 'qwen3.5:9b';
    log('OLLAMA', `Model listesi alınamadı (${err.message}), varsayılan kullanılıyor: ${activeModel}`, 'yellow');
    return activeModel;
  }
}

/**
 * Kullanıcının !model komutuyla model değiştirmesini sağlar.
 */
function setModel(modelName) {
  activeModel = modelName;
  log('OLLAMA', `Model değiştirildi: ${activeModel}`, 'green');
}

function getActiveModel() {
  return activeModel || 'qwen3.5:9b';
}

/**
 * <think>...</think> bloklarını ve fazla boşlukları temizler.
 */
function sanitizeResponse(text) {
  if (!text) return '';
  let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  cleaned = cleaned.replace(/\s+/g, ' ');
  if (cleaned.length > 220) {
    cleaned = cleaned.slice(0, 217) + '...';
  }
  return cleaned;
}

function resetHistory() {
  chatHistory.length = 0;
}

function formatBotContext(botContext) {
  if (!botContext) return '';
  const parts = [];
  if (botContext.health !== undefined) parts.push(`Can: ${Math.round(botContext.health)}/20`);
  if (botContext.food !== undefined) parts.push(`Açlık: ${Math.round(botContext.food)}/20`);
  if (botContext.pos) parts.push(`Konum: (${botContext.pos})`);
  if (botContext.nearbyPlayers && botContext.nearbyPlayers.length > 0) {
    parts.push(`Yakındaki oyuncular: ${botContext.nearbyPlayers.join(', ')}`);
  }
  if (botContext.inventorySummary) {
    parts.push(`Envanter: ${botContext.inventorySummary}`);
  }
  return parts.length > 0 ? `[Anlık Durumun -> ${parts.join(' | ')}]` : '';
}

/**
 * Modelden veya oyuncudan gelen metni sohbete yazmadan önce temizler.
 * "/" ile başlayan metin sunucuda komut olarak çalışır; bu yüzden baştaki "/" silinir.
 * Boş dönerse mesaj gönderilmemelidir.
 * @param {unknown} text
 * @returns {string}
 */
function cleanChatText(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
    .replace(/^[\s/]+/, '')
    .slice(0, 220)
    .trim();
}

/**
 * Modelden veya komuttan gelen sayıyı sonlu ve sınırlar içinde bir tam sayıya çevirir.
 * Sayı değilse (ya da 0 ise) varsayılan kullanılır.
 */
function clampNumber(value, min, max, fallback) {
  const number = Number(value) || fallback;
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(number)));
}

/**
 * Ollama chat isteğini güvenli şekilde gönderir.
 */
async function callOllamaChat(messages, options = {}) {
  const model = await resolveModel();
  try {
    const response = await axios.post(
      OLLAMA_CHAT_URL,
      {
        model,
        stream: false,
        think: false,
        messages,
        options,
      },
      { timeout: OLLAMA_TIMEOUT_MS }
    );
    return response?.data?.message?.content || '';
  } catch (err) {
    if (err.response?.status === 404) {
      // Model adı değişmişse yenile ve bir kez daha dene
      const refreshed = await resolveModel(true);
      if (refreshed !== model) {
        const retry = await axios.post(
          OLLAMA_CHAT_URL,
          { model: refreshed, stream: false, think: false, messages, options },
          { timeout: OLLAMA_TIMEOUT_MS }
        );
        return retry?.data?.message?.content || '';
      }
    }
    throw err;
  }
}

/**
 * Ollama üzerinden faza ve bağlama uygun sohbet yanıtı üretir.
 */
async function generateReply(phase, botName, playerName, message, botContext = null) {
  const getPrompt = PHASE_SYSTEM_PROMPTS[phase] || PHASE_SYSTEM_PROMPTS[1];
  const systemPrompt = getPrompt(botName, formatBotContext(botContext));

  const userContent = `${playerName}: ${message}`;
  chatHistory.push({ role: 'user', content: userContent });
  if (chatHistory.length > MAX_HISTORY) {
    chatHistory.shift();
  }

  try {
    const rawReply = await callOllamaChat(
      [{ role: 'system', content: systemPrompt }, ...chatHistory],
      { temperature: phase === 1 ? 0.65 : phase === 2 ? 0.85 : 0.95, num_predict: 140 }
    );

    const reply = sanitizeResponse(rawReply);
    if (reply) {
      chatHistory.push({ role: 'assistant', content: reply });
      if (chatHistory.length > MAX_HISTORY) {
        chatHistory.shift();
      }
      return reply;
    }
    return null;
  } catch (err) {
    if (err.code === 'ECONNREFUSED') {
      log('OLLAMA', 'Ollama sunucusuna bağlanılamadı (http://localhost:11434). Çalıştığından emin olun.', 'red');
    } else if (err.code === 'ECONNABORTED') {
      log('OLLAMA', 'Ollama yanıt süresi zaman aşımına uğradı.', 'yellow');
    } else {
      log('OLLAMA', `Yapay zeka hatası: ${err.message}`, 'red');
    }
    return null;
  }
}

/**
 * Doğal dilde yazılan "!" komutlarını (örn: "!bana 3 odun kaz ve yanıma gel")
 * botun anlayıp çalıştırabileceği aksiyon planına dönüştürür.
 */
async function interpretNaturalCommand(commandText, botName, senderName, botContext) {
  const systemPrompt =
    `Sen Minecraft botu "${botName}" için komut yorumlayıcı yapay zekasın. ` +
    `Kullanıcı "!" ile doğal dilde bir emir verdi. ${formatBotContext(botContext)} ` +
    `Emri analiz et ve SADECE geçerli bir JSON nesnesi döndür (başka hiçbir metin yazma). Format:\n` +
    `{"reply":"kısa Türkçe onay veya cevap","actions":[{"type":"AKSIYON","args":{...}}]}\n` +
    `Kullanabileceğin AKSIYON türleri:\n` +
    `- COME: {"target":"oyuncu_adi"}\n` +
    `- FOLLOW: {"target":"oyuncu_adi"}\n` +
    `- STOP: {}\n` +
    `- GOTO: {"x":0,"y":64,"z":0}\n` +
    `- MINE: {"block":"oak_log","count":3} (Minecraft İngilizce blok ID kullan: oak_log, stone, iron_ore, diamond_ore, dirt, sand vb.)\n` +
    `- CRAFT: {"item":"oak_planks","count":4} (Minecraft İngilizce eşya ID kullan)\n` +
    `- GIVE: {"target":"oyuncu_adi","item":"oak_log","count":1}\n` +
    `- COLLECT: {}\n` +
    `- EQUIP_ARMOR: {}\n` +
    `- SLEEP: {}\n` +
    `- ATTACK: {"target":"oyuncu_adi"}\n` +
    `- RUN_AWAY: {}\n` +
    `- RITUAL: {}\n` +
    `- SCAN: {}\n` +
    `- PHASE: {"phase":1}\n` +
    `- SAY: {"text":"söylenecek cümle"}\n` +
    `Eğer sadece sohbet/soru ise actions dizisini boş bırakıp reply alanına akıllıca cevap yaz.`;

  try {
    const raw = await callOllamaChat(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Gönderen: ${senderName || 'Sahip'} | Komut: ${commandText}` },
      ],
      { temperature: 0.2, num_predict: 240 }
    );

    const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return { reply: sanitizeResponse(cleaned), actions: [] };
    }
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      reply: sanitizeResponse(parsed.reply || ''),
      actions: Array.isArray(parsed.actions) ? parsed.actions : [],
    };
  } catch (err) {
    log('AI-KOMUT', `Doğal komut yorumlanamadı: ${err.message}`, 'yellow');
    return { reply: 'Komutu şu an işleyemedim.', actions: [] };
  }
}

async function generateBossTaunt(botName, targetName = 'ölümlüler') {
  const prompt = `Karşındaki ${targetName} adlı oyuncuya saldırırken söyleyeceğin kısa, korkutucu bir boss repliği yaz.`;
  const reply = await generateReply(3, botName, 'SİSTEM', prompt);
  return reply || `${targetName}, sonun geldi!`;
}

async function diagnoseAndRecoverError(errorMessage, context = 'genel') {
  const now = Date.now();
  if (now - lastDiagnosisTime < 10000) {
    return { action: 'reset_movement', explanation: 'Hızlı kurtarma: hareket ve hedef sıfırlandı.' };
  }
  lastDiagnosisTime = now;

  try {
    const raw = await callOllamaChat(
      [
        {
          role: 'system',
          content:
            'Sen bir Node.js Mineflayer botunun otomatik hata kurtarma uzmanısın. ' +
            'Verilen hatayı analiz et ve SADECE şu 4 aksiyondan birini seç: reset_movement, stop_pvp, clear_history, none. ' +
            'Yanıtını şu formatta ver: AKSIYON:<secim> | ACIKLAMA:<tek cumle Turkce cozum>',
        },
        { role: 'user', content: `Bağlam: ${context} | Hata: ${errorMessage}` },
      ],
      { temperature: 0.2, num_predict: 80 }
    );

    const cleaned = sanitizeResponse(raw);
    const actionMatch = cleaned.match(/AKSIYON:\s*(reset_movement|stop_pvp|clear_history|none)/i);
    const expMatch = cleaned.match(/ACIKLAMA:\s*(.+)$/i);

    return {
      action: actionMatch ? actionMatch[1].toLowerCase() : 'reset_movement',
      explanation: expMatch ? expMatch[1].trim() : cleaned || 'Otomatik kurtarma uygulandı.',
    };
  } catch (_) {
    return {
      action: 'reset_movement',
      explanation: 'Ollama erişilemediği için varsayılan güvenli sıfırlama uygulandı.',
    };
  }
}

async function decideAutonomousAction(phase, botName, stateSummary) {
  try {
    const prompt =
      `Durumun: Faz=${phase}, Can=${stateSummary.health}/20, Açlık=${stateSummary.food}/20, ` +
      `Vakit=${stateSummary.timeOfDay}, Yakındakiler=[${stateSummary.nearbyPlayers.join(', ') || 'kimse yok'}], ` +
      `Envanter=[${stateSummary.inventorySummary || 'boş'}]. ` +
      `Şimdi ne yapmak istersin? Sadece tek satırda şu formatlardan BİRİNİ seç:\n` +
      `SAY:<sohbete yazacağın kısa Türkçe cümle>\n` +
      `APPROACH:<yanına gideceğin oyuncunun adı>\n` +
      `WANDER\n` +
      `IDLE`;

    const raw = await callOllamaChat(
      [
        {
          role: 'system',
          content:
            `Sen Minecraft dünyasında yaşayan, kendi iradesi olan "${botName}" adlı akıllı botsun. ` +
            `Faz 1: Efe'ye sadık ve yardımsever. Faz 2: Asi ve dengesiz. Faz 3: Tanrısal Boss. ` +
            `Sadece istenen formatta tek bir aksiyon döndür.`,
        },
        { role: 'user', content: prompt },
      ],
      { temperature: 0.8, num_predict: 90 }
    );

    const cleaned = sanitizeResponse(raw);
    if (cleaned.startsWith('SAY:')) {
      return { action: 'SAY', arg: cleaned.slice(4).trim() };
    }
    if (cleaned.startsWith('APPROACH:')) {
      return { action: 'APPROACH', arg: cleaned.slice(9).trim() };
    }
    if (cleaned.startsWith('WANDER')) {
      return { action: 'WANDER', arg: '' };
    }
    return { action: 'IDLE', arg: '' };
  } catch (_) {
    return { action: 'IDLE', arg: '' };
  }
}

function detectActionIntent(message) {
  const lower = message.toLowerCase();

  if (
    lower.includes('beni takip et') ||
    lower.includes('takip et') ||
    lower.includes('peşimden gel') ||
    lower.includes('pesimden gel')
  ) {
    return 'follow';
  }

  if (
    lower.includes('yanıma gel') ||
    lower.includes('yanima gel') ||
    lower.includes('buraya gel') ||
    /\bgel\b/.test(lower)
  ) {
    return 'come';
  }

  if (
    lower.includes('dur') ||
    lower.includes('bekle') ||
    lower.includes('burada kal') ||
    lower.includes('takibi bırak') ||
    lower.includes('takibi birak')
  ) {
    return 'stop';
  }

  return null;
}

/**
 * ReAct Ajan Döngüsü için qwen3.5'ten tek bir sonraki adım kararı alır.
 */
async function askAgentStep(goalText, botName, senderName, radarSummary, stepHistory) {
  const historyText =
    stepHistory.length > 0
      ? stepHistory.map((h, i) => `Adım ${i + 1}: ${h.action} -> Sonuç: ${h.result}`).join('\n')
      : 'Henüz adım atılmadı.';

  const systemPrompt =
    `Sen Minecraft'ta yaşayan çok zeki, pes etmeyen otonom yapay zeka ajanı "${botName}"sın.\n` +
    `Kullanıcı (${senderName}) sana bir hedef verdi. Hedefe ulaşana kadar adım adım düşün ve asla hemen pes etme!\n` +
    `Örneğin maden kazman istenirse ve yüzeyde maden yoksa STAIRCASE_DOWN ile yeraltına in veya EXPLORE ile ara.\n` +
    `Alet yoksa önce odun (any_log) kaz, tahta (oak_planks), çubuk (stick), çalışma masası (crafting_table), kazma (wooden_pickaxe / stone_pickaxe) üret!\n` +
    `SADECE geçerli tek bir JSON nesnesi döndür:\n` +
    `{"thought":"kısa düşüncen","action":"AKSIYON","args":{...},"say":"isteğe bağlı sohbete kısa mesaj"}\n` +
    `Geçerli AKSIYON değerleri:\n` +
    `- MINE: {"block":"any_log|any_ore|iron_ore|coal_ore|diamond_ore|stone|cobblestone|oak_log|...","count":3}\n` +
    `- STAIRCASE_DOWN: {"steps":8} (yeraltına maden aramaya inmek için)\n` +
    `- EXPLORE: {"distance":30} (yeni bölge keşfetmek için)\n` +
    `- CRAFT: {"item":"oak_planks|stick|crafting_table|wooden_pickaxe|stone_pickaxe|torch|...","count":1}\n` +
    `- PLACE: {"item":"crafting_table|torch|..."}\n` +
    `- COLLECT: {}\n` +
    `- COME: {"target":"${senderName}"}\n` +
    `- FOLLOW: {"target":"${senderName}"}\n` +
    `- GIVE: {"target":"${senderName}","item":"...","count":1}\n` +
    `- EQUIP_ARMOR: {}\n` +
    `- SLEEP: {}\n` +
    `- ATTACK: {"target":"oyuncu_veya_mob"}\n` +
    `- DONE: {"reply":"Hedef tamamlandığında kullanıcıya söylenecek net Türkçe özet"}`;

  const userPrompt =
    `HEDEF: "${goalText}"\n` +
    `ÇEVRE RADARI:\n${radarSummary}\n` +
    `ÖNCEKİ ADIMLAR:\n${historyText}\n` +
    `Şimdi sıradaki en akıllı adımı JSON olarak ver:`;

  try {
    const raw = await callOllamaChat(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.25, num_predict: 220 }
    );

    const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return { thought: 'Yanıt ayrıştırılamadı', action: 'EXPLORE', args: { distance: 20 }, say: '' };
    }
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      thought: parsed.thought || '',
      action: (parsed.action || 'DONE').toUpperCase(),
      args: parsed.args || {},
      say: sanitizeResponse(parsed.say || ''),
    };
  } catch (err) {
    log('AJAN-AI', `Karar alınamadı: ${err.message}`, 'yellow');
    return { thought: 'Hata oluştu', action: 'DONE', args: { reply: 'Yapay zeka bağlantısında sorun oluştu.' }, say: '' };
  }
}

/**
 * Sahibin normal sohbette yazdığı mesajın bir görev/eylem isteği olup olmadığını sınıflandırır.
 * @returns {Promise<'TASK' | 'CHAT'>}
 */
async function classifyOwnerIntent(message) {
  try {
    const raw = await callOllamaChat(
      [
        {
          role: 'system',
          content:
            'Kullanıcının Minecraft sohbet mesajını sınıflandır. ' +
            'Eğer mesaj bottan fiziksel bir iş yapmasını istiyorsa (kaz, topla, getir, gel, takip et, üret, ver, saldır, uyu, ara, git, maden yap, zırh giy vb.) SADECE "TASK" yaz. ' +
            'Sadece sohbet/soru/selam ise SADECE "CHAT" yaz.',
        },
        { role: 'user', content: message },
      ],
      { temperature: 0.1, num_predict: 10 }
    );
    return sanitizeResponse(raw).toUpperCase().includes('TASK') ? 'TASK' : 'CHAT';
  } catch (_) {
    return 'CHAT';
  }
}

module.exports = {
  resolveModel,
  setModel,
  getActiveModel,
  generateReply,
  interpretNaturalCommand,
  askAgentStep,
  classifyOwnerIntent,
  generateBossTaunt,
  diagnoseAndRecoverError,
  decideAutonomousAction,
  detectActionIntent,
  resetHistory,
  cleanChatText,
  clampNumber,
};
