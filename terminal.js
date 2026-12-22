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

// NO_COLOR tanımlıysa veya çıktı terminal değilse renk kodu basılmaz
if (process.env.NO_COLOR !== undefined || !process.stdout.isTTY) {
  for (const key of Object.keys(COLORS)) COLORS[key] = '';
}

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

  if (rl && promptActive && process.stdout.isTTY) {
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
  if (rl && promptActive && process.stdout.isTTY) {
    readline.clearLine(process.stdout, 0);
    readline.cursorTo(process.stdout, 0);
    console.log(blockText);
    rl.prompt(true);
  } else {
    console.log(blockText);
  }
}

const BANNER_WIDTH = 70;

/** Değeri en fazla `max` karakter olacak şekilde kısaltır. */
function shorten(value, max) {
  const text = String(value);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * Banttaki tek satırı, sağ kenarı hizalı olacak şekilde kurar.
 * @param {Array<[string, string]>} parts [renk kodu, metin] çiftleri
 */
function bannerRow(parts) {
  let room = BANNER_WIDTH - 1;
  let body = '';
  for (const [color, text] of parts) {
    const visible = shorten(text, Math.max(room, 1)).slice(0, room);
    room -= visible.length;
    body += color ? `${color}${visible}${COLORS.reset}` : visible;
  }
  return `${COLORS.cyan}║${COLORS.reset} ${body}${' '.repeat(room)}${COLORS.cyan}║${COLORS.reset}`;
}

/**
 * Üst durum bandını terminale yazdırır.
 * @param {object} info
 */
function printStatusBanner(info) {
  const line = '═'.repeat(BANNER_WIDTH);
  const banner = [
    `${COLORS.cyan}╔${line}╗${COLORS.reset}`,
    bannerRow([[COLORS.bright, 'SHADOWBOUND BOT KONTROL PANELİ']]),
    bannerRow([
      ['', 'Bot: '],
      [COLORS.green, shorten(info.username, 16)],
      ['', ' | Sunucu: '],
      ['', `${shorten(info.host, 30)}:${info.port}`],
    ]),
    bannerRow([
      ['', 'Aktif Faz: '],
      [COLORS.magenta, shorten(info.phaseName, 32)],
      ['', ' | Kalan Süre: '],
      [COLORS.yellow, String(info.remainingText)],
    ]),
    bannerRow([['', 'Komutlar: '], [COLORS.gray, '!durum | !tara | !faz1 | !faz2 | !faz3 | !cikis | <mesaj>']]),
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
