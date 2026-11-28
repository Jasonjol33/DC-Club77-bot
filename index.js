require('dotenv').config();
const { setupFeedback } = require('./feedback');
const { setupPanel } = require('./panel');
const { renderBanner, renderDabei, extractPalette } = require('./poster');
const {
  Client, GatewayIntentBits, EmbedBuilder, SlashCommandBuilder, REST, Routes,
  PermissionFlagsBits, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, ActivityType, Events, ChannelType,
  ModalBuilder, TextInputBuilder, TextInputStyle, AttachmentBuilder,
} = require('discord.js');

const {
  TOKEN: TOKEN_ENV, CLIENT_ID, GUILD_ID,
  LOG_CHANNEL_ID, URLAUB_CHANNEL_ID, TICKET_CHANNEL_ID, EVENT_CHANNEL_ID,
  STAFF_ROLE_IDS = '', BANNER_URL, LOGO_URL,
  DM_ENABLED = 'true',
  EINNAHMEN_CHANNEL_ID, EINNAHMEN_KEYWORD = 'Gesamt', EINNAHMEN_WAEHRUNG = '$',
  MESSAGE_CONTENT_INTENT = 'false',
} = process.env;

// Token auch unter DISCORD_TOKEN / BOT_TOKEN akzeptieren und fehlende Variablen klar melden
const TOKEN = TOKEN_ENV || process.env.DISCORD_TOKEN || process.env.BOT_TOKEN;
{
  const missing = [['TOKEN', TOKEN], ['CLIENT_ID', CLIENT_ID], ['GUILD_ID', GUILD_ID]].filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) {
    console.error(`❌ Diese Umgebungsvariablen fehlen oder sind leer: ${missing.join(', ')} – bitte im Hosting eintragen und neu starten.`);
    process.exit(1);
  }
}

const STAFF = STAFF_ROLE_IDS.split(',').map((s) => s.trim()).filter(Boolean);
const SERVER = 'Club 77';
const SEND_DMS = DM_ENABLED.toLowerCase() !== 'false';
// Nur auf true setzen, wenn im Developer Portal der "Message Content Intent" eingeschaltet ist
const USE_MESSAGE_CONTENT = MESSAGE_CONTENT_INTENT.toLowerCase() === 'true';

const C = {
  purple: 0x9b59ff, green: 0x2ecc71, red: 0xe74c3c,
  orange: 0xff9f1c, blue: 0x5865f2, gold: 0xf1c40f,
};

// ───────────────────────── Events (vorgefertigte Texte) ─────────────────────────
const EVENTS = {
  halloween: {
    label: 'Halloween', emoji: '🎃', color: 0xff7518, title: 'Halloween-Event',
    desc: 'Die Nacht des Grauens naht … 👻\nSchlüpft in euer schaurigstes Kostüm und feiert mit uns die gruseligste Nacht des Jahres!',
    info: ['🦇 Gruselige Dekoration überall', '🎭 Kostümwettbewerb mit Preisen', '🍬 Süßes oder Saures', '🕸️ Überraschungen in der Dunkelheit'],
  },
  weihnachten: {
    label: 'Weihnachten', emoji: '🎄', color: 0xc0392b, title: 'Weihnachts-Event',
    desc: 'Ho ho ho! 🎅\nLasst uns gemeinsam die besinnliche Zeit des Jahres feiern – mit Geschenken, guter Laune und festlicher Stimmung.',
    info: ['🎁 Geschenke & Verlosungen', '🍷 Glühwein & Plätzchen', '❄️ Festliche Dekoration', '🎶 Weihnachtsmusik'],
  },
  ostern: {
    label: 'Ostern', emoji: '🐰', color: 0xf7b6d2, title: 'Oster-Event',
    desc: 'Der Osterhase war fleißig! 🐣\nMacht euch auf die Suche nach den versteckten Eiern und feiert mit uns ein buntes Osterfest.',
    info: ['🥚 Große Ostereiersuche', '🌷 Frühlingshafte Dekoration', '🏆 Preise für die besten Sucher', '🍫 Süße Überraschungen'],
  },
  silvester: {
    label: 'Silvester', emoji: '🎆', color: 0xf1c40f, title: 'Silvester-Party',
    desc: 'Wir verabschieden das alte Jahr und starten gemeinsam ins neue! 🥂\nFeuerwerk, Musik und gute Laune – seid dabei, wenn die Uhr Mitternacht schlägt.',
    info: ['🎇 Großes Feuerwerk', '🥂 Anstoßen um Mitternacht', '🎶 Party & Musik', '✨ Gute Vorsätze für das neue Jahr'],
  },
  valentinstag: {
    label: 'Valentinstag', emoji: '💘', color: 0xe84393, title: 'Valentinstags-Event',
    desc: 'Die Liebe liegt in der Luft! 💕\nVerbringt mit uns einen romantischen Abend – ob zu zweit oder mit Freunden.',
    info: ['🌹 Romantische Dekoration', '💌 Kleine Aufmerksamkeiten', '🍫 Süße Überraschungen', '🎶 Stimmungsvolle Musik'],
  },
  sommerfest: {
    label: 'Sommerfest', emoji: '☀️', color: 0xffc107, title: 'Sommerfest',
    desc: 'Sonne, gute Laune und jede Menge Action! 🏖️\nDas große Sommerfest steht an – bringt Freunde mit und genießt den Tag.',
    info: ['🍹 Erfrischende Getränke', '🍔 Grillen & Snacks', '🎮 Spiele & Wettbewerbe', '🎶 Musik & Chillout'],
  },
  karneval: {
    label: 'Karneval', emoji: '🎭', color: 0x9b59ff, title: 'Karnevals-Party',
    desc: 'Kostüm an und feiern! 🤡\nHelau & Alaaf – die närrische Zeit ist da und wir lassen es krachen.',
    info: ['🎭 Kostümprämierung', '🥳 Konfetti & Stimmung', '🎶 Schunkeln & Party', '🍻 Feiern bis in die Nacht'],
  },
  oktoberfest: {
    label: 'Oktoberfest', emoji: '🍺', color: 0x3498db, title: 'Oktoberfest',
    desc: 'O\'zapft is! 🥨\nDirndl, Lederhosen und ein kühles Bier – feiert mit uns das Oktoberfest.',
    info: ['🍺 Frisch gezapftes Bier', '🥨 Brezn & Spezialitäten', '👗 Tracht erwünscht', '🎶 Zünftige Musik'],
  },
  eigenes: {
    // Platzhalter: Titel/Text/Highlights werden per Formular selbst geschrieben
    label: 'Eigenes Event (selbst schreiben)', emoji: '✍️', color: C.purple, title: '', desc: '', info: [],
  },
  sonstiges: {
    label: 'Sonstiges', emoji: '🎉', color: C.purple, title: 'Besonderes Event',
    desc: 'Wir laden euch zu einem besonderen Event ein! 🎊\nSeid dabei und verbringt mit uns eine tolle Zeit.',
    info: ['🎁 Überraschungen', '🎮 Spiel & Spaß', '🥳 Gute Stimmung'],
  },
};

// ───────────────────────── Befehle ─────────────────────────
const userOpt = (o, desc = 'Person') => o.setName('user').setDescription(desc).setRequired(true);
const roleOpt = (o, name, desc) => o.setName(name).setDescription(desc).setRequired(true);

const commands = [
  new SlashCommandBuilder().setName('abwesend')
    .setDescription('Einen Mitarbeiter wegen Inaktivität zu einem Gespräch einladen')
    .addUserOption((o) => userOpt(o, 'Mitarbeiter')),

  new SlashCommandBuilder().setName('addjob')
    .setDescription('Einer Person direkt eine bestimmte Rolle/Job geben')
    .addUserOption((o) => userOpt(o))
    .addRoleOption((o) => roleOpt(o, 'rolle', 'Rolle/Job')),

  new SlashCommandBuilder().setName('ausgang')
    .setDescription('Einem Mitarbeiter seine Kündigung mitteilen')
    .addUserOption((o) => userOpt(o, 'Mitarbeiter'))
    .addStringOption((o) => o.setName('grund').setDescription('Optionaler Grund')),

  new SlashCommandBuilder().setName('commands')
    .setDescription('Gibt dir den genauen Commandnamen von jedem Befehl'),

  new SlashCommandBuilder().setName('degradieren')
    .setDescription('Einen Mitarbeiter degradieren')
    .addUserOption((o) => userOpt(o, 'Mitarbeiter'))
    .addRoleOption((o) => roleOpt(o, 'neue_position', 'Neue (niedrigere) Position'))
    .addRoleOption((o) => roleOpt(o, 'alte_position', 'Alte Position')),

  new SlashCommandBuilder().setName('einnahmen')
    .setDescription('Alle Einnahmen in einem Zeitraum zusammenrechnen')
    .addStringOption((o) => o.setName('anfang').setDescription('Von (TT.MM.JJJJ)').setRequired(true))
    .addStringOption((o) => o.setName('ende').setDescription('Bis (TT.MM.JJJJ)').setRequired(true))
    .addChannelOption((o) => o.setName('channel').setDescription('Channel mit den Einnahmen (sonst Standard)')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),

  new SlashCommandBuilder().setName('einstellen')
    .setDescription('Einen Bewerber einstellen')
    .addUserOption((o) => userOpt(o, 'Bewerber'))
    .addRoleOption((o) => roleOpt(o, 'position', 'Position')),

  new SlashCommandBuilder().setName('event')
    .setDescription('Ein Event ankündigen (Vorlage nutzen, bearbeiten oder komplett selbst schreiben – mit Bild)')
    .addStringOption((o) => o.setName('art').setDescription('Welches Event?').setRequired(true)
      .addChoices(...Object.entries(EVENTS).map(([value, ev]) => ({ name: `${ev.emoji} ${ev.label}`, value }))))
    .addStringOption((o) => o.setName('termin').setDescription('Datum/Uhrzeit (z.B. 31.10.2026 20:00)'))
    .addStringOption((o) => o.setName('ort').setDescription('Wo findet das Event statt?'))
    .addStringOption((o) => o.setName('einlass').setDescription('Einlass-Zeit für das Poster (z.B. ab 22:00 Uhr)').setMaxLength(30))
    .addStringOption((o) => o.setName('dresscode').setDescription('Dresscode (z.B. Neonfarben • Clubwear)').setMaxLength(60))
    .addStringOption((o) => o.setName('eintritt').setDescription('Eintrittspreis für das Poster (z.B. $10.000 oder Frei)').setMaxLength(30))
    .addRoleOption((o) => o.setName('ping').setDescription('Rolle, die benachrichtigt werden soll'))
    .addStringOption((o) => o.setName('hinweis').setDescription('Eigener Hinweis-Text (ersetzt den Standard-Hinweis)').setMaxLength(1000))
    .addBooleanOption((o) => o.setName('bearbeiten').setDescription('Ja = Titel, Text, Highlights & Hinweis der Vorlage in einem Formular bearbeiten'))
    .addAttachmentOption((o) => o.setName('bild').setDescription('Bild, das in der Ankündigung angezeigt wird')),

  new SlashCommandBuilder().setName('feedback')
    .setDescription('Feedback abgeben (Standard) oder die Community nach Feedback fragen (Anfrage)')
    .addStringOption((o) => o.setName('modus').setDescription('Was möchtest du tun?').setRequired(true)
      .addChoices(
        { name: '📝 Standard – nur den Link zum Formular senden', value: 'standard' },
        { name: '📣 Anfrage – nach Feedback fragen (mit Link zum Formular)', value: 'anfrage' },
      ))
    .addRoleOption((o) => o.setName('ping').setDescription('Nur bei Anfrage: Rolle, die benachrichtigt werden soll'))
    .addStringOption((o) => o.setName('nachricht').setDescription('Nur bei Anfrage: eigener Text (ersetzt den Standardtext)').setMaxLength(1500)),

  new SlashCommandBuilder().setName('gespreach')
    .setDescription('Einen Bewerber zu einem Gespräch einladen')
    .addUserOption((o) => userOpt(o, 'Bewerber'))
    .addStringOption((o) => o.setName('termin').setDescription('Optional: Datum/Uhrzeit/Ort')),

  new SlashCommandBuilder().setName('kuendigen')
    .setDescription('Einen Mitarbeiter kündigen')
    .addUserOption((o) => userOpt(o, 'Mitarbeiter'))
    .addRoleOption((o) => roleOpt(o, 'position', 'Position, die entfernt wird'))
    .addStringOption((o) => o.setName('grund').setDescription('Optionaler Grund')),

  new SlashCommandBuilder().setName('lizens')
    .setDescription('Einem Bewerber sagen, dass er keine Waffenlizenz hat')
    .addUserOption((o) => userOpt(o, 'Bewerber')),

  new SlashCommandBuilder().setName('rankup')
    .setDescription('Einen Mitarbeiter befördern')
    .addUserOption((o) => userOpt(o, 'Mitarbeiter'))
    .addRoleOption((o) => roleOpt(o, 'neue_position', 'Neue Position'))
    .addRoleOption((o) => roleOpt(o, 'alte_position', 'Alte Position')),

  new SlashCommandBuilder().setName('ticket')
    .setDescription('Ticket sehen'),

  new SlashCommandBuilder().setName('urlaub')
    .setDescription('Mit diesem Befehl könnt ihr euren Urlaub erstellen / hinterlegen')
    .addStringOption((o) => o.setName('anfang').setDescription('Anfang (TT.MM.JJJJ)').setRequired(true))
    .addStringOption((o) => o.setName('ende').setDescription('Ende (TT.MM.JJJJ)').setRequired(true))
    .addStringOption((o) => o.setName('grund').setDescription('Grund (z.B. Urlaub, Privat)').setRequired(true)),

  new SlashCommandBuilder().setName('visum')
    .setDescription('Einen Bewerber auf die zu niedrige Visumstufe aufmerksam machen')
    .addUserOption((o) => userOpt(o, 'Bewerber')),
];

const PUBLIC_COMMANDS = ['urlaub', 'ticket', 'commands', 'feedback'];
const NEEDS_MEMBER = ['einstellen', 'rankup', 'degradieren', 'kuendigen', 'addjob'];

// ───────────────────────── Helfer ─────────────────────────
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    // Nötig, um Beträge in Nachrichten zu lesen (nur /einnahmen)
    ...(USE_MESSAGE_CONTENT ? [GatewayIntentBits.MessageContent] : []),
  ],
});

// Web-Panel (/panel): alle Befehle im Browser ausführen. Die Abhängigkeiten werden erst beim Aufruf gelesen.
const panelRoute = setupPanel(client, () => ({ commands, handlers, EVENTS, postEvent, DEFAULT_HINWEIS }));
const feedbackPortal = setupFeedback(client, panelRoute);

const parseIds = (s = '') => s.split(',').map((x) => x.trim()).filter(Boolean);

// Rechte pro Befehl:
//  1. ROLES_<NAME> in der .env gesetzt -> nur diese Rollen
//  2. sonst: öffentliche Befehle -> jeder
//  3. sonst: STAFF_ROLE_IDS
// Admins dürfen immer alles.
function canUse(name, member) {
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const specific = parseIds(process.env[`ROLES_${name.toUpperCase()}`]);
  if (specific.length) return member.roles.cache.some((r) => specific.includes(r.id));
  if (PUBLIC_COMMANDS.includes(name)) return true;
  return member.roles.cache.some((r) => STAFF.includes(r.id));
}

// Wer Urlaubsanträge genehmigen/ablehnen darf:
//  ROLES_URLAUB_VERWALTUNG (oder ROLES_URLAUB_PRUEFEN) -> nur diese Rollen
//  sonst STAFF_ROLE_IDS. Admins dürfen immer.
function canManageUrlaub(member) {
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const ids = parseIds(process.env.ROLES_URLAUB_VERWALTUNG || process.env.ROLES_URLAUB_PRUEFEN);
  const allowed = ids.length ? ids : STAFF;
  return member.roles.cache.some((r) => allowed.includes(r.id));
}

const ephemeral = (content) => ({ content, flags: MessageFlags.Ephemeral });
const F = (name, value, inline = true) => ({ name, value: String(value), inline });
const quote = (v) => `>>> ${v}`;
const when = () => {
  const t = Math.floor(Date.now() / 1000);
  return `<t:${t}:D> • <t:${t}:R>`;
};
const logo = (g) => LOGO_URL || g.iconURL() || undefined;

// Zentraler Embed-Baukasten: Autor mit Logo, Avatar als Thumbnail,
// Footer mit Avatar des Ausführenden, Zeitstempel, optionales Banner
function mk(i, { icon, title, color = C.purple, desc, target, fields = [] }) {
  const e = new EmbedBuilder()
    .setColor(color)
    .setAuthor({ name: `${SERVER} • Verwaltung`, iconURL: logo(i.guild) })
    .setTitle(`${icon}  ${title}`)
    .setFooter({
      text: `Durch ${i.member?.displayName ?? i.user.username}`,
      iconURL: i.user.displayAvatarURL(),
    })
    .setTimestamp();
  if (desc) e.setDescription(desc);
  if (fields.length) e.addFields(fields);
  if (target) e.setThumbnail(target.displayAvatarURL({ size: 256 }));
  if (BANNER_URL) e.setImage(BANNER_URL);
  return e;
}

const dm = (member, embed) => {
  if (!SEND_DMS) return;
  member.send({ embeds: [embed] }).catch(() => {});
};

// Postet in den Log-Channel (falls gesetzt), sonst im aktuellen Channel
async function postEmbed(i, payload) {
  const ch = LOG_CHANNEL_ID ? await i.guild.channels.fetch(LOG_CHANNEL_ID).catch(() => null) : null;
  if (ch && ch.isTextBased()) {
    await ch.send(payload);
    return i.reply(ephemeral(`✅ Erledigt – gepostet in <#${ch.id}>.`));
  }
  return i.reply(payload);
}

async function changeRoles(member, { add, remove }) {
  if (remove) await member.roles.remove(remove);
  if (add) await member.roles.add(add);
}

const parseDate = (s) => {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  return d.getUTCDate() === +m[1] && d.getUTCMonth() === +m[2] - 1 ? d : null;
};
const fmtDate = (d) => d.toLocaleDateString('de-DE', {
  weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC',
});

// ───────────────────────── Einnahmen-Rechner ─────────────────────────
const NUM = "\\d{1,3}(?:[.,']\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?";
const amountRe = () => new RegExp(
  `(?:([€$])\\s*(${NUM}))|(?:(${NUM})\\s*(?:[€$]|eur\\b|euro\\b|dollar\\b|usd\\b))`, 'gi',
);
const MAX_SCAN = 10000;

// "1.500,50" / "1,500.50" / "1500" / "12,5" -> Zahl
function parseAmount(raw) {
  let s = raw.replace(/'/g, '');
  const dot = s.lastIndexOf('.');
  const com = s.lastIndexOf(',');
  if (dot > -1 && com > -1) {
    s = dot > com ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  } else if (com > -1) {
    s = /^\d+,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  } else if (dot > -1) {
    s = /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s;
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

// Text einer Nachricht inkl. Embeds (Titel, Beschreibung, Felder)
function messageText(m) {
  const parts = [m.content];
  for (const e of m.embeds ?? []) {
    parts.push(e.title, e.description);
    for (const f of e.fields ?? []) parts.push(`${f.name}: ${f.value}`);
  }
  return parts.filter(Boolean).join('\n');
}

function amountsInLine(line) {
  const clean = line.replace(/[*_`~]/g, '');
  const out = [];
  for (const m of clean.matchAll(amountRe())) {
    const n = parseAmount(m[2] ?? m[3]);
    if (n !== null) out.push(n);
  }
  return out;
}

// Mit Keyword (Standard "Gesamt") zählt pro Nachricht nur die passende Zeile –
// steht der Betrag in der Zeile darunter, wird diese genommen.
function extractAmounts(text, keyword = EINNAHMEN_KEYWORD) {
  const lines = text.split('\n');
  if (!keyword) return lines.flatMap(amountsInLine);
  const k = keyword.toLowerCase();
  const out = [];
  lines.forEach((line, idx) => {
    if (!line.toLowerCase().includes(k)) return;
    let found = amountsInLine(line);
    if (!found.length && lines[idx + 1]) found = amountsInLine(lines[idx + 1]);
    out.push(...found);
  });
  return out;
}

// Name des Kassierers (optional, nur für die Anzeige)
function extractWho(text) {
  const m = /Kassierer(?:\s+des\s+Bons)?[:\s*]*([^\n]+)/i.exec(text.replace(/[*_`~]/g, ''));
  return m ? m[1].trim() : null;
}

// ───── Kassen-Meldungen erkennen (Bon / Storno / Tagesumsatz) ─────
// Ein "Geschäftstag" beginnt wie im Kassensystem um 06:00 Uhr (Secret KASSE_TAGESBEGINN, Standard 6).
const TAGESBEGINN = parseInt(process.env.KASSE_TAGESBEGINN ?? '6', 10) || 0;
const berlinDay = (ts) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(ts - TAGESBEGINN * 3600000));

function classify(text) {
  const t = text.replace(/[*_`~]/g, '');
  if (/Storno\s+S-\d+/i.test(t) || /Storno-Betrag/i.test(t)) return 'storno';
  if (/\bBon\s+R-\d+/i.test(t)) return 'bon';
  if (/Tagesumsatz/i.test(t)) return 'tag';
  return 'other';
}

// Betrag der Zeile "Storno-Betrag" (immer als MINUS gezählt – bei Rabatt ist das der Betrag nach Rabatt)
function stornoAmount(text) {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!/Storno-Betrag/i.test(lines[i])) continue;
    let found = amountsInLine(lines[i]);
    if (!found.length && lines[i + 1]) found = amountsInLine(lines[i + 1]);
    if (found.length) return -Math.abs(found[0]);
  }
  return null;
}

function entriesFromMessage(text) {
  const kind = classify(text);
  if (kind === 'storno') {
    const a = stornoAmount(text);
    return a === null ? [] : [{ amount: a, kind }];
  }
  // Bon: immer nur die Zeile "Gesamt" (Betrag nach Rabatt), egal welches Keyword gesetzt ist
  if (kind === 'bon') return extractAmounts(text, 'Gesamt').slice(0, 1).map((amount) => ({ amount, kind }));
  return extractAmounts(text).map((amount) => ({ amount, kind }));
}

// Liest den Channel rückwärts, bis der Zeitraum durch ist
async function collectAmounts(channel, startMs, endMs) {
  let found = [];
  let scanned = 0;
  let before;
  while (scanned < MAX_SCAN) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before && { before }) });
    if (!batch.size) break;
    for (const m of batch.values()) {
      scanned++;
      if (m.createdTimestamp >= endMs || m.createdTimestamp < startMs) continue;
      if (m.author.id === client.user.id) continue;
      const text = messageText(m);
      const who = extractWho(text);
      for (const e of entriesFromMessage(text)) {
        found.push({ ...e, who, ts: m.createdTimestamp, url: m.url, day: berlinDay(m.createdTimestamp) });
      }
    }
    before = batch.last().id;
    if (batch.last().createdTimestamp < startMs) break;
  }
  // Gibt es an einem Tag Einzel-Bons/Stornos, wird der Tagesumsatz-Bericht dieses Tages NICHT zusätzlich gezählt
  // (sonst würde alles doppelt zählen). Tage ohne Bons (z. B. alte Berichte) zählen weiter über den Tagesbericht.
  const bonDays = new Set(found.filter((x) => x.kind === 'bon' || x.kind === 'storno').map((x) => x.day));
  const before2 = found.length;
  found = found.filter((x) => x.kind !== 'tag' || !bonDays.has(x.day));
  const ignored = before2 - found.length;
  found.sort((a, b) => a.ts - b.ts);
  return { found, scanned, ignored };
}

// 00:00 Uhr deutscher Zeit (Sommer-/Winterzeit berücksichtigt)
const berlinOffsetMs = (utcMs) => {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Berlin', hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(new Date(utcMs));
  const g = (t) => +p.find((x) => x.type === t).value;
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - utcMs;
};
const berlinMidnight = (d) => d.getTime() - berlinOffsetMs(d.getTime());

const money = (n) => `${n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${EINNAHMEN_WAEHRUNG}`;

// ───────────────────────── Hilfe-Menü (/commands) ─────────────────────────
const CATS = {
  all: { label: 'Alle Befehle', emoji: '📚', desc: 'Komplette Übersicht', cmds: commands.map((c) => c.name) },
  personal: { label: 'Personalverwaltung', emoji: '🛡️', desc: 'Einstellen, Rank, Kündigung', cmds: ['einstellen', 'rankup', 'degradieren', 'kuendigen', 'ausgang', 'abwesend', 'addjob'] },
  bewerber: { label: 'Bewerber', emoji: '📝', desc: 'Gespräch, Lizenz, Visum', cmds: ['gespreach', 'lizens', 'visum'] },
  finanzen: { label: 'Finanzen', emoji: '💰', desc: 'Einnahmen auswerten', cmds: ['einnahmen'] },
  events: { label: 'Events', emoji: '🎉', desc: 'Halloween, Weihnachten, Ostern …', cmds: ['event'] },
  allgemein: { label: 'Allgemein', emoji: '🌐', desc: 'Urlaub, Ticket, Feedback, Hilfe', cmds: ['urlaub', 'ticket', 'feedback', 'commands'] },
};

function helpEmbed(i, cat = 'all') {
  const c = CATS[cat];
  const lines = c.cmds.map((n) => {
    const cmd = commands.find((x) => x.name === n);
    return `**\`/${n}\`**\n┗ ${cmd.description}`;
  });
  return mk(i, {
    icon: c.emoji, title: c.label, color: C.blue,
    desc: `Wähle unten eine Kategorie aus.\n\n${lines.join('\n\n')}`,
  });
}

const helpRow = (selected = 'all') => new ActionRowBuilder().addComponents(
  new StringSelectMenuBuilder()
    .setCustomId('help')
    .setPlaceholder('Kategorie wählen …')
    .addOptions(Object.entries(CATS).map(([value, c]) => ({
      label: c.label, description: c.desc, value, emoji: c.emoji, default: value === selected,
    }))),
);

// ───────────────────────── Befehls-Handler ─────────────────────────
// Zwischenspeicher: Termin/Ort/Ping, solange das Formular für ein eigenes Event offen ist
const pendingEvents = new Map();

// Baut die Event-Ankündigung und sendet sie (wird von Vorlagen UND eigenem Event genutzt)
const DEFAULT_HINWEIS = 'Wir freuen uns auf euch – kommt vorbei und bringt gute Laune mit!';

async function postEvent(i, ev, { termin, ort, pingId, hinweis, bild, einlass, eintritt, dresscode }) {
  await i.deferReply?.({ flags: MessageFlags.Ephemeral }).catch?.(() => {});

  const title = (ev.title || ev.label || 'Event').trim();
  const files = [];
  let palette = null; // Farben aus dem hochgeladenen Bild

  // ── Karte 1: Titel, Text und Banner (eigenes Bild ersetzt das Banner) ──
  const top = new EmbedBuilder().setColor(ev.color ?? C.purple).setTitle(`${ev.emoji}  ${title.toUpperCase()}`.slice(0, 256));
  if (ev.desc) top.setDescription(ev.desc.slice(0, 4000));
  if (bild) {
    try {
      const res = await fetch(bild.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const ext = (bild.contentType || '').split('/')[1]?.split(';')[0] || 'png';
      const buf = Buffer.from(await res.arrayBuffer());
      palette = await extractPalette(buf);
      files.push(new AttachmentBuilder(buf, { name: `event-bild.${ext}` }));
      top.setImage(`attachment://event-bild.${ext}`);
    } catch (err) {
      console.warn('Event-Bild konnte nicht geladen werden:', err.message);
      top.setImage(bild.url);
    }
  } else {
    files.push(new AttachmentBuilder(renderBanner({ title }), { name: 'event-banner.png', description: title }));
    top.setImage('attachment://event-banner.png');
  }

  // Farbe der Karten: aus dem Bild, sonst die Farbe der Vorlage
  const color = palette ? parseInt(palette[0].slice(1), 16) : (ev.color ?? C.purple);
  top.setColor(color);

  // ── Karte 2: Infos, Highlights und „Sei dabei!“ ──
  const fields = [];
  if (termin) fields.push(F('🗓️ Termin', `**${termin}**`));
  if (einlass) fields.push(F('🕙 Einlass', `**${einlass}**`));
  if (eintritt) fields.push(F('🎟️ Eintritt', `**${eintritt}**`));
  if (ort) fields.push(F('📍 Ort', `**${ort}**`));
  if (dresscode) fields.push(F('👔 Dresscode', `**${dresscode}**`));
  const noEmoji = (t) => String(t).replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '').trim();
  const hl = ev.info.map(noEmoji).filter(Boolean);
  if (hl.length) fields.push(F('⭐ Highlights', hl.map((x) => `✅ ${x}`).join('\n').slice(0, 1024), false));
  const hin = (hinweis || '').trim();
  if (hin && hin !== DEFAULT_HINWEIS) {
    fields.push(F('💬 Hinweis', hin.split('\n').map((x) => `*${x}*`).join('\n').slice(0, 1024), false));
  }

  files.push(new AttachmentBuilder(renderDabei(palette), { name: 'event-dabei.png', description: 'Sei dabei!' }));
  const bottom = new EmbedBuilder().setColor(color)
    .setImage('attachment://event-dabei.png')
    .setFooter({ text: `${SERVER} Events • Host: ${i.member?.displayName ?? i.user.username}`, iconURL: logo(i.guild) })
    .setTimestamp();
  if (fields.length) bottom.addFields(fields);

  const payload = {
    content: pingId ? `<@&${pingId}>` : undefined,
    embeds: [top, bottom],
    files,
    allowedMentions: pingId ? { roles: [pingId] } : { parse: [] },
  };
  const ch = EVENT_CHANNEL_ID ? await i.guild.channels.fetch(EVENT_CHANNEL_ID).catch(() => null) : null;
  if (ch && ch.isTextBased()) {
    const msg = await ch.send(payload);
    await msg.react(ev.emoji).catch(() => {});
    const ok = `✅ Event angekündigt – <#${ch.id}>.`;
    return i.deferred ? i.editReply(ok) : i.reply(ephemeral(ok));
  }
  if (i.deferred && i.channel) {
    await i.channel.send(payload);
    return i.editReply('✅ Event angekündigt.');
  }
  return i.reply(payload);
}

const handlers = {
  async feedback(i) {
    const modus = i.options.getString('modus') || 'standard';

    // Standard: nur der persönliche Link zum Formular (nur für den Ausführenden sichtbar)
    if (modus === 'standard') {
      const url = feedbackPortal.createLink(i);
      if (!url) return i.reply(ephemeral('❌ Das Feedbackportal ist noch nicht vollständig konfiguriert. Bitte informiere die Leitung.'));
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setLabel('Feedback / Vorschlag abgeben').setEmoji('💬').setStyle(ButtonStyle.Link).setURL(url),
      );
      return i.reply({ content: '💜 **Deine Meinung ist uns wichtig!**\nÜber den folgenden Link kannst du Feedback, Vorschläge oder beides einreichen – auch mit Bildern. Nach dem Absenden erhältst du einen persönlichen Nachrichtenverlauf.', components: [row], flags: MessageFlags.Ephemeral });
    }

    // Anfrage: öffentliche Nachricht, die alle um Feedback bittet (nur für Berechtigte)
    if (!i.viaPanel && !canUse('feedbackanfrage', i.member)) { // Web-Panel: Admin-Login gilt als Berechtigung
      return i.reply(ephemeral('❌ Für die Feedback-Anfrage hast du keine Berechtigung. Den Standard-Link kannst du aber jederzeit nutzen.'));
    }
    if (!feedbackPortal.createLink(i)) {
      return i.reply(ephemeral('❌ Das Feedbackportal ist noch nicht vollständig konfiguriert (FEEDBACK_BASE_URL / FEEDBACK_SECRET).'));
    }
    const ping = i.options.getRole('ping');
    const text = i.options.getString('nachricht')
      || 'Wir möchten **Club 77** gemeinsam mit euch weiterentwickeln! 💜\nSagt uns, was euch gefällt, was wir besser machen können oder welche Ideen ihr habt.\n\nKlickt auf den Button unten – ihr erhaltet euren **persönlichen Link** zum Formular. Bilder könnt ihr auch anhängen.';
    const e = mk(i, {
      icon: '📣', title: 'Wir brauchen euer Feedback!', color: C.purple, desc: text,
      fields: [F('📝 So geht\'s', '> Button klicken → Formular ausfüllen → absenden', false)],
    });
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('fb:open').setLabel('Zum Feedback-Formular').setEmoji('💬').setStyle(ButtonStyle.Primary),
    );
    const payload = {
      content: ping ? `<@&${ping.id}>` : undefined,
      embeds: [e],
      components: [row],
      allowedMentions: ping ? { roles: [ping.id] } : { parse: [] },
    };
    await i.channel.send(payload);
    return i.reply(ephemeral('✅ Feedback-Anfrage wurde in diesem Channel gepostet.'));
  },

  async abwesend(i) {
    const user = i.options.getUser('user');
    const e = mk(i, {
      icon: '⏰', title: 'Inaktivität – Gespräch erforderlich', color: C.orange, target: user,
      desc: `${user}, uns ist aufgefallen, dass du zuletzt **inaktiv** warst.\nBitte melde dich zeitnah bei der Leitung.`,
      fields: [F('👤 Mitarbeiter', `${user}`), F('👔 Gemeldet durch', `${i.user}`), F('📅 Datum', when(), false)],
    });
    return i.reply({ content: `${user}`, embeds: [e] });
  },

  async addjob(i) {
    const member = i.options.getMember('user');
    const role = i.options.getRole('rolle');
    await changeRoles(member, { add: role.id });
    const e = mk(i, {
      icon: '🧩', title: 'Rolle vergeben', color: C.blue, target: member,
      fields: [F('👤 Person', `${member}`), F('🏷️ Rolle', `${role}`), F('👔 Durch', `${i.user}`), F('📅 Datum', when(), false)],
    });
    return postEmbed(i, { embeds: [e] });
  },

  async ausgang(i) {
    const user = i.options.getUser('user');
    const grund = i.options.getString('grund');
    const e = mk(i, {
      icon: '📨', title: 'Kündigung mitgeteilt', color: C.red, target: user,
      desc: `${user}, dir wurde die **Kündigung** mitgeteilt.`,
      fields: [F('👤 Mitarbeiter', `${user}`), F('👔 Durch', `${i.user}`)],
    });
    if (grund) e.addFields(F('📝 Grund', quote(grund), false));
    e.addFields(F('📅 Datum', when(), false));
    return i.reply({ content: `${user}`, embeds: [e] });
  },

  async commands(i) {
    return i.reply({ embeds: [helpEmbed(i, 'all')], components: [helpRow('all')], flags: MessageFlags.Ephemeral });
  },

  async degradieren(i) {
    const member = i.options.getMember('user');
    const neu = i.options.getRole('neue_position');
    const alt = i.options.getRole('alte_position');
    await changeRoles(member, { add: neu.id, remove: alt.id });
    const e = mk(i, {
      icon: '📉', title: 'Mitarbeiter degradiert', color: C.red, target: member,
      desc: `${member} wurde von ${alt} auf ${neu} **degradiert**.`,
      fields: [
        F('👤 Mitarbeiter', `${member}`), F('👔 Durch', `${i.user}`),
        F('🔻 Positionswechsel', `${alt}  ➜  ${neu}`, false),
        F('📅 Datum', when(), false),
      ],
    });
    dm(member, e);
    return postEmbed(i, { embeds: [e] });
  },

  async einnahmen(i) {
    if (!USE_MESSAGE_CONTENT) {
      return i.reply(ephemeral('❌ `/einnahmen` ist noch nicht aktiv: Der **Message Content Intent** ist nicht eingeschaltet. Setze ihn im Developer Portal und danach das Secret `MESSAGE_CONTENT_INTENT=true`.'));
    }
    const von = parseDate(i.options.getString('anfang'));
    const bis = parseDate(i.options.getString('ende'));
    if (!von || !bis) return i.reply(ephemeral('❌ Bitte Datum im Format **TT.MM.JJJJ** angeben.'));
    if (bis < von) return i.reply(ephemeral('❌ Das Ende liegt vor dem Anfang.'));

    const ch = i.options.getChannel('channel')
      ?? (EINNAHMEN_CHANNEL_ID ? await i.guild.channels.fetch(EINNAHMEN_CHANNEL_ID).catch(() => null) : i.channel);
    if (!ch || !ch.isTextBased()) {
      return i.reply(ephemeral('❌ Einnahmen-Channel nicht gefunden (EINNAHMEN_CHANNEL_ID prüfen).'));
    }

    await i.deferReply();
    const startMs = berlinMidnight(von);
    const endMs = berlinMidnight(new Date(bis.getTime() + 86400000));

    let result;
    try {
      result = await collectAmounts(ch, startMs, endMs);
    } catch (err) {
      console.error(err);
      return i.editReply('❌ Ich kann die Nachrichten in diesem Channel nicht lesen. Der Bot braucht **Kanal ansehen** und **Nachrichtenverlauf anzeigen**.');
    }
    const { found, scanned, ignored } = result;
    const total = found.reduce((sum, x) => sum + x.amount, 0);

    const lines = [];
    let len = 0;
    for (const [n, x] of found.entries()) {
      const line = `\`${String(n + 1).padStart(2, '0')}.\` <t:${Math.floor(x.ts / 1000)}:d>${x.kind === 'storno' ? ' • ↩️ Storno' : ''}${x.who ? ` • ${x.who}` : ''} • **${money(x.amount)}** • [Nachricht](${x.url})`;
      if (len + line.length > 3300) {
        lines.push(`… und **${found.length - n}** weitere Einträge`);
        break;
      }
      lines.push(line);
      len += line.length + 1;
    }

    const e = mk(i, {
      icon: '💰', title: 'Einnahmen-Auswertung', color: C.gold,
      desc: found.length
        ? lines.join('\n')
        : `_Im Zeitraum wurden keine Beträge gefunden._\nPrüfe Zeitraum und Channel. Gezählt wird pro Nachricht die Zeile mit **${EINNAHMEN_KEYWORD || 'Betrag'}**.`,
      fields: [
        F('📆 Zeitraum', `${fmtDate(von)} – ${fmtDate(bis)}`, false),
        F('📨 Channel', `${ch}`), F('🧾 Einträge', found.length), F('🔍 Geprüft', `${scanned} Nachrichten`),
        ...(found.some((x) => x.kind === 'storno') ? [F('↩️ Stornos abgezogen', `${found.filter((x) => x.kind === 'storno').length} (${money(found.filter((x) => x.kind === 'storno').reduce((a, x) => a + x.amount, 0))})`, false)] : []),
        ...(ignored ? [F('ℹ️ Hinweis', `${ignored} Tagesumsatz-Bericht(e) nicht mitgezählt, weil an diesen Tagen die einzelnen Bons gezählt wurden (kein doppeltes Zählen).`, false)] : []),
        F('💵 Gesamtsumme', `**${money(total)}**`, false),
      ],
    });
    return i.editReply({ embeds: [e] });
  },

  async einstellen(i) {
    const member = i.options.getMember('user');
    const pos = i.options.getRole('position');
    await changeRoles(member, { add: pos.id });
    const e = mk(i, {
      icon: '🎉', title: 'Mitarbeiter eingestellt', color: C.purple, target: member,
      desc: `Herzlich willkommen im **${SERVER} Team**, ${member}! 🥂`,
      fields: [
        F('👤 Mitarbeiter', `${member}`), F('🛡️ Position', `${pos}`),
        F('👔 Eingestellt durch', `${i.user}`),
        F('📅 Datum', when(), false),
      ],
    });
    dm(member, e);
    return postEmbed(i, { embeds: [e] });
  },

  async event(i) {
    const art = i.options.getString('art');
    const termin = i.options.getString('termin');
    const ort = i.options.getString('ort');
    const ping = i.options.getRole('ping');
    const hinweis = i.options.getString('hinweis');
    const einlass = i.options.getString('einlass');
    const eintritt = i.options.getString('eintritt');
    const dresscode = i.options.getString('dresscode');
    const bearbeiten = i.options.getBoolean('bearbeiten');
    const att = i.options.getAttachment('bild');
    if (att && !(att.contentType || '').startsWith('image/')) {
      return i.reply(ephemeral('❌ Bitte lade eine Bilddatei hoch (PNG, JPG, GIF oder WEBP).'));
    }
    const bild = att ? { url: att.url, contentType: att.contentType } : null;
    const base = { termin, ort, pingId: ping?.id ?? null, hinweis, bild, einlass, eintritt, dresscode };
    const tpl = EVENTS[art];

    // Formular: eigenes Event ODER Vorlage soll bearbeitet werden (alles vorausgefüllt)
    if (art === 'eigenes' || bearbeiten) {
      const id = `evt_${i.id}`;
      pendingEvents.set(id, { ...base, art });
      setTimeout(() => pendingEvents.delete(id), 15 * 60 * 1000).unref();

      const input = (customId, label, style, { placeholder, value, max = 100, required = true } = {}) => {
        const t = new TextInputBuilder().setCustomId(customId).setLabel(label).setStyle(style)
          .setRequired(required).setMaxLength(max);
        if (placeholder) t.setPlaceholder(placeholder);
        if (value) t.setValue(value.slice(0, max));
        return new ActionRowBuilder().addComponents(t);
      };

      const modal = new ModalBuilder().setCustomId(id)
        .setTitle(art === 'eigenes' ? 'Eigenes Event schreiben' : `${tpl.label} bearbeiten`)
        .addComponents(
          input('titel', 'Titel', TextInputStyle.Short,
            { placeholder: 'z.B. Poker-Abend', value: tpl.title, max: 100 }),
          input('emoji', 'Emoji (optional)', TextInputStyle.Short,
            { placeholder: '🎉', value: art === 'eigenes' ? '' : tpl.emoji, max: 8, required: false }),
          input('beschreibung', 'Beschreibung / Text', TextInputStyle.Paragraph,
            { placeholder: 'Schreibe hier deinen Ankündigungstext …', value: tpl.desc, max: 2000 }),
          input('highlights', 'Highlights (eine pro Zeile, optional)', TextInputStyle.Paragraph,
            { placeholder: '🎰 Casino-Tische\n🍹 Cocktails\n🎶 Live-DJ', value: tpl.info.join('\n'), max: 800, required: false }),
          input('hinweis', 'Hinweis', TextInputStyle.Paragraph,
            { value: hinweis || DEFAULT_HINWEIS, max: 1000, required: false }),
        );
      return i.showModal(modal);
    }

    return postEvent(i, tpl, base);
  },

  async gespreach(i) {
    const user = i.options.getUser('user');
    const termin = i.options.getString('termin');
    const e = mk(i, {
      icon: '💬', title: 'Einladung zum Bewerbungsgespräch', color: C.green, target: user,
      desc: `Hallo ${user}, wir haben deine Bewerbung gesehen und laden dich zu einem **Gespräch** ein!`,
      fields: [F('🙋 Bewerber', `${user}`), F('👔 Eingeladen durch', `${i.user}`)],
    });
    if (termin) e.addFields(F('🗓️ Termin', termin, false));
    e.addFields(F('📌 Status', '⏳ Wartet auf Antwort', false));
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`gesp:yes:${user.id}`).setLabel('Zusagen').setEmoji('✅').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`gesp:no:${user.id}`).setLabel('Absagen').setEmoji('❌').setStyle(ButtonStyle.Danger),
    );
    return i.reply({ content: `${user}`, embeds: [e], components: [row] });
  },

  async kuendigen(i) {
    const member = i.options.getMember('user');
    const pos = i.options.getRole('position');
    const grund = i.options.getString('grund');
    await changeRoles(member, { remove: pos.id });
    const e = mk(i, {
      icon: '🚪', title: 'Mitarbeiter gekündigt', color: C.red, target: member,
      desc: `${member} ist nicht mehr Teil des Teams.`,
      fields: [F('👤 Mitarbeiter', `${member}`), F('👔 Durch', `${i.user}`), F('🛡️ Alte Position', `${pos}`, false)],
    });
    if (grund) e.addFields(F('📝 Grund', quote(grund), false));
    e.addFields(F('📅 Datum', when(), false));
    dm(member, e);
    return postEmbed(i, { embeds: [e] });
  },

  async lizens(i) {
    const user = i.options.getUser('user');
    const e = mk(i, {
      icon: '🔫', title: 'Waffenlizenz fehlt', color: C.red, target: user,
      desc: `${user}, du besitzt aktuell **keine Waffenlizenz**.`,
      fields: [
        F('🙋 Bewerber', `${user}`), F('👔 Hinweis durch', `${i.user}`),
        F('📋 Nächster Schritt', quote('Besorge dir die Waffenlizenz und bewirb dich anschließend erneut.'), false),
      ],
    });
    return i.reply({ content: `${user}`, embeds: [e] });
  },

  async rankup(i) {
    const member = i.options.getMember('user');
    const neu = i.options.getRole('neue_position');
    const alt = i.options.getRole('alte_position');
    await changeRoles(member, { add: neu.id, remove: alt.id });
    const e = mk(i, {
      icon: '📈', title: 'Mitarbeiter befördert', color: C.green, target: member,
      desc: `Glückwunsch ${member}! 🎊 Du wurdest befördert.`,
      fields: [
        F('👤 Mitarbeiter', `${member}`), F('👔 Durch', `${i.user}`),
        F('🔺 Positionswechsel', `${alt}  ➜  ${neu}`, false),
        F('📅 Datum', when(), false),
      ],
    });
    dm(member, e);
    return postEmbed(i, { embeds: [e] });
  },

  async ticket(i) {
    if (!TICKET_CHANNEL_ID) {
      return i.reply(ephemeral('🎫 Es ist noch kein Ticket-Channel konfiguriert (TICKET_CHANNEL_ID).'));
    }
    const e = mk(i, {
      icon: '🎫', title: 'Ticket-Bereich', color: C.blue,
      desc: 'Du brauchst Hilfe oder hast ein Anliegen?\nÖffne ein Ticket – unser Team kümmert sich darum.',
    });
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Zum Ticket-Bereich').setEmoji('🎫').setStyle(ButtonStyle.Link)
        .setURL(`https://discord.com/channels/${i.guildId}/${TICKET_CHANNEL_ID}`),
    );
    return i.reply({ embeds: [e], components: [row], flags: MessageFlags.Ephemeral });
  },

  async urlaub(i) {
    const von = parseDate(i.options.getString('anfang'));
    const bis = parseDate(i.options.getString('ende'));
    if (!von || !bis) return i.reply(ephemeral('❌ Bitte Datum im Format **TT.MM.JJJJ** angeben.'));
    if (bis < von) return i.reply(ephemeral('❌ Das Ende liegt vor dem Anfang.'));
    const tage = Math.round((bis - von) / 86400000) + 1;

    const e = mk(i, {
      icon: '🏖️', title: 'Urlaubsantrag', color: C.orange, target: i.user,
      fields: [
        F('🙋 Wer?', `${i.user}`, false),
        F('📆 Anfang', fmtDate(von)), F('📆 Ende', fmtDate(bis)),
        F('⏳ Dauer', `${tage} ${tage === 1 ? 'Tag' : 'Tage'}`),
        F('📝 Grund', quote(i.options.getString('grund')), false),
        F('📌 Status', '⏳ Wartet auf Genehmigung', false),
      ],
    });
    e.setAuthor({ name: `${SERVER} Zeitwächter`, iconURL: logo(i.guild) });
    e.setFooter({ text: `Beantragt von ${i.member.displayName}`, iconURL: i.user.displayAvatarURL() });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('urlaub:yes').setLabel('Genehmigen').setEmoji('✅').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('urlaub:no').setLabel('Ablehnen').setEmoji('❌').setStyle(ButtonStyle.Danger),
    );
    const payload = { embeds: [e], components: [row] };

    const ch = URLAUB_CHANNEL_ID ? await i.guild.channels.fetch(URLAUB_CHANNEL_ID).catch(() => null) : null;
    if (ch && ch.isTextBased()) {
      await ch.send(payload);
      return i.reply(ephemeral(`✅ Dein Urlaub wurde eingetragen – <#${ch.id}>.`));
    }
    return i.reply(payload);
  },

  async visum(i) {
    const user = i.options.getUser('user');
    const e = mk(i, {
      icon: '🛂', title: 'Visumstufe zu niedrig', color: C.orange, target: user,
      desc: `${user}, deine **Visumstufe** ist aktuell zu niedrig für eine Einstellung.`,
      fields: [
        F('🙋 Bewerber', `${user}`), F('👔 Hinweis durch', `${i.user}`),
        F('📋 Nächster Schritt', quote('Erhöhe deine Visumstufe und bewirb dich anschließend erneut.'), false),
      ],
    });
    return i.reply({ content: `${user}`, embeds: [e] });
  },
};

// ───────────────────────── Buttons & Menüs ─────────────────────────
function setStatus(i, text, color) {
  const e = EmbedBuilder.from(i.message.embeds[0]).setColor(color);
  const fields = (e.data.fields ?? []).map((f) => (f.name.includes('Status') ? { ...f, value: text } : f));
  e.setFields(fields);
  return i.update({ embeds: [e], components: [] });
}

async function onButton(i) {
  const [kind, action, id] = i.customId.split(':');
  const yes = action === 'yes';

  if (kind === 'gesp') {
    if (i.user.id !== id) return i.reply(ephemeral('❌ Diese Einladung ist nicht für dich.'));
    return setStatus(i, yes ? `✅ Zugesagt von ${i.user}` : `❌ Abgesagt von ${i.user}`, yes ? C.green : C.red);
  }

  // Button unter der Feedback-Anfrage: jeder bekommt seinen eigenen, persönlichen Link
  if (kind === 'fb' && action === 'open') {
    const url = feedbackPortal.createLink(i);
    if (!url) return i.reply(ephemeral('❌ Das Feedbackportal ist noch nicht vollständig konfiguriert. Bitte informiere die Leitung.'));
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Feedback / Vorschlag abgeben').setEmoji('💬').setStyle(ButtonStyle.Link).setURL(url),
    );
    return i.reply({ content: '💜 **Danke, dass du uns helfen möchtest!**\nHier ist dein persönlicher Link zum Formular (2 Stunden gültig):', components: [row], flags: MessageFlags.Ephemeral });
  }

  if (kind === 'urlaub') {
    if (!canManageUrlaub(i.member)) {
      return i.reply(ephemeral('❌ Du darfst Urlaubsanträge nicht bearbeiten.'));
    }
    return setStatus(i, yes ? `✅ Genehmigt von ${i.user}` : `❌ Abgelehnt von ${i.user}`, yes ? C.green : C.red);
  }
}

// ───────────────────────── Start ─────────────────────────
client.once(Events.ClientReady, async () => {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), {
    body: commands.map((c) => c.toJSON()),
  });
  client.user.setPresence({
    activities: [{ name: `${SERVER} Verwaltung`, type: ActivityType.Watching }],
    status: 'online',
  });
  console.log(`✅ Eingeloggt als ${client.user.tag} – ${commands.length} Befehle registriert.`);
});

client.on('interactionCreate', async (i) => {
  try {
    if (i.isChatInputCommand()) {
      if (!canUse(i.commandName, i.member)) {
        return i.reply(ephemeral('❌ Dafür hast du keine Berechtigung.'));
      }
      if (NEEDS_MEMBER.includes(i.commandName) && !i.options.getMember('user')) {
        return i.reply(ephemeral('❌ Diese Person ist nicht auf dem Server.'));
      }
      return await handlers[i.commandName](i);
    }
    if (i.isModalSubmit() && i.customId.startsWith('evt_')) {
      if (!canUse('event', i.member)) return i.reply(ephemeral('❌ Dafür hast du keine Berechtigung.'));
      const data = pendingEvents.get(i.customId);
      if (!data) return i.reply(ephemeral('⌛ Das Formular ist abgelaufen – bitte /event noch einmal ausführen.'));
      pendingEvents.delete(i.customId);
      const hinweis = i.fields.getTextInputValue('hinweis').trim() || null;
      const titel = i.fields.getTextInputValue('titel').trim();
      const emoji = i.fields.getTextInputValue('emoji').trim();
      const desc = i.fields.getTextInputValue('beschreibung').trim();
      const info = i.fields.getTextInputValue('highlights').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 10);
      const tpl = EVENTS[data.art];
      const isOwn = data.art === 'eigenes';
      const ev = {
        label: isOwn ? 'Eigenes Event' : tpl.label,
        emoji: emoji || (isOwn ? '🎉' : tpl.emoji),
        color: tpl.color,
        title: titel,
        desc,
        info,
      };
      return await postEvent(i, ev, { ...data, hinweis });
    }
    if (i.isButton()) return await onButton(i);
    if (i.isStringSelectMenu() && i.customId === 'help') {
      const cat = i.values[0];
      return await i.update({ embeds: [helpEmbed(i, cat)], components: [helpRow(cat)] });
    }
  } catch (err) {
    console.error(err);
    const msg = ephemeral('❌ Fehler – prüfe, ob die Bot-Rolle über den betroffenen Rollen steht und die nötigen Rechte hat.');
    if (i.replied || i.deferred) i.followUp(msg).catch(() => {});
    else i.reply(msg).catch(() => {});
  }
});

client.login(TOKEN);
