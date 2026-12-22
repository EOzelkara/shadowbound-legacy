const readline = require('readline');

// ANSI renk kodları (Windows CMD ve PowerShell uyumlu)
const COLORS = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  gray: '\x1b[90m',
};

let rl = null;
let promptActive = false;

/**
 * Readline arayüzünü başlatır.
 */
function initReadline() {
  if (rl) return rl;
  rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: `${COLORS.cyan}KOMUT/SOHBET > ${COLORS.reset}`,
  });
  return rl;
}

/**
 * Başlangıç ekranında kullanıcıdan sırayla girdi alır.
 * @param {string} question
 * @param {string} [defaultValue]
 * @returns {Promise<string>}
 */
function askQuestion(question, defaultValue = '') {
  const iface = initReadline();
  const suffix = defaultValue ? ` ${COLORS.gray}(Varsayılan: ${defaultValue})${COLORS.reset}` : '';
  return new Promise((resolve) => {
    iface.question(`${COLORS.yellow}?${COLORS.reset} ${question}${suffix}: `, (answer) => {
      const trimmed = answer.trim();
      resolve(trimmed || defaultValue);
    });
  });
}

/**
 * Kullanıcının yazdığı satırı bozmadan terminale log basar.
 * @param {string} tag
 * @param {string} message
 * @param {string} [colorKey]
 */
function log(tag, message, colorKey = 'white') {
  const now = new Date();
  const timeStr = now.toTimeString().split(' ')[0];
  const color = COLORS[colorKey] || COLORS.white;
  const formatted = `${COLORS.gray}[${timeStr}]${COLORS.reset} ${color}[${tag}]${COLORS.reset} ${message}`;

  if (rl && promptActive) {
    readline.clearLine(process.stdout, 0);
    readline.cursorTo(process.stdout, 0);
    console.log(formatted);
    rl.prompt(true);
  } else {
    console.log(formatted);
  }
}

/**
 * Ham/çok satırlı çıktıları (ör. tablolar) kullanıcı girişini bozmadan basar.
 * @param {string} blockText
 */
function logRaw(blockText) {
  if (rl && promptActive) {
    readline.clearLine(process.stdout, 0);
    readline.cursorTo(process.stdout, 0);
    console.log(blockText);
    rl.prompt(true);
  } else {
    console.log(blockText);
  }
}

/**
 * Üst durum bandını terminale yazdırır.
 * @param {object} info
 */
function printStatusBanner(info) {
  const line = '═'.repeat(68);
  const banner = [
    `${COLORS.cyan}╔${line}╗${COLORS.reset}`,
    `${COLORS.cyan}║${COLORS.reset} ${COLORS.bright}SHADOWBOUND BOT KONTROL PANELİ${COLORS.reset} | Bot: ${COLORS.green}${info.username}${COLORS.reset} | Sunucu: ${info.host}:${info.port}`,
    `${COLORS.cyan}║${COLORS.reset} Aktif Faz: ${COLORS.magenta}${info.phaseName}${COLORS.reset} | Kalan Süre: ${COLORS.yellow}${info.remainingText}${COLORS.reset}`,
    `${COLORS.cyan}║${COLORS.reset} Komutlar: ${COLORS.gray}!durum | !tara | !faz1 | !faz2 | !faz3 | !cikis | <mesaj>${COLORS.reset}`,
    `${COLORS.cyan}╚${line}╝${COLORS.reset}`,
  ].join('\n');
  logRaw(banner);
}

/**
 * Etkileşimli komut/sohbet dinleyicisini başlatır.
 * @param {(line: string) => Promise<void> | void} onLine
 */
function startCommandLoop(onLine) {
  const iface = initReadline();
  promptActive = true;
  iface.prompt();

  iface.on('line', async (line) => {
    const trimmed = line.trim();
    if (trimmed) {
      try {
        await onLine(trimmed);
      } catch (err) {
        log('HATA', `Komut işlenirken hata: ${err.message}`, 'red');
      }
    }
    if (promptActive) {
      iface.prompt();
    }
  });
}

/**
 * Readline arayüzünü güvenli kapatır.
 */
function closeTerminal() {
  promptActive = false;
  if (rl) {
    rl.close();
    rl = null;
  }
}

module.exports = {
  COLORS,
  askQuestion,
  log,
  logRaw,
  printStatusBanner,
  startCommandLoop,
  closeTerminal,
};
