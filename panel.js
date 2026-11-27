'use strict';
// Web-Panel: führt alle Slash-Befehle des Bots über den Browser aus.
// Es nutzt exakt dieselben Handler wie Discord – das Ergebnis ist also identisch.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ChannelType, MessageFlags } = require('discord.js');

// Befehle, die im Panel keinen Sinn ergeben (die Übersicht ist das Panel selbst)
const HIDDEN = new Set(['commands']);
const MAX_FILE = 8 * 1024 * 1024;

class PanelError extends Error {}

function setupPanel(client, getDeps) {
  const PAGE = fs.readFileSync(path.join(__dirname, 'panel.html'), 'utf8');
  const GUILD_ID = process.env.GUILD_ID;
  const ACTOR_ID = process.env.PANEL_USER_ID || process.env.FEEDBACK_OWNER_ID || '';
  const SNOWFLAKE = /\d{17,20}/;

  const getGuild = async () => client.guilds.cache.get(GUILD_ID) || client.guilds.fetch(GUILD_ID);

  async function getActor(guild) {
    if (!ACTOR_ID) {
      throw new PanelError('PANEL_USER_ID fehlt: Trage deine Discord-User-ID als Secret PANEL_USER_ID ein (Befehle laufen in deinem Namen).');
    }
    try { return await guild.members.fetch(ACTOR_ID); } catch {
      throw new PanelError('Die PANEL_USER_ID wurde auf dem Server nicht gefunden. Prüfe die ID.');
    }
  }

  async function resolveMember(guild, raw) {
    const text = String(raw || '').trim();
    const idMatch = SNOWFLAKE.exec(text);
    try {
      if (idMatch) return await guild.members.fetch(idMatch[0]);
      const found = await guild.members.search({ query: text.replace(/^@/, ''), limit: 5 });
      const lower = text.replace(/^@/, '').toLowerCase();
      return found.find((m) => m.user.username.toLowerCase() === lower || m.displayName.toLowerCase() === lower)
        || found.first() || null;
    } catch {
      return null;
    }
  }

  // Wie ein Discord-Interaction-Objekt, aber für das Web: sammelt alle Antworten ein.
  class WebInteraction {
    constructor({ commandName, guild, member, channel, values }) {
      this.commandName = commandName;
      this.guild = guild;
      this.guildId = guild.id;
      this.member = member;
      this.rawChannel = channel;
      // Direktes channel.send() eines Handlers wird ebenfalls für die Vorschau mitgeschrieben
      this.channel = channel && new Proxy(channel, {
        get: (t, prop) => {
          if (prop === 'send') {
            return async (payload) => {
              const msg = await t.send(payload);
              this.results.push({ kind: 'public', channel: t.name, url: msg.url, ...describe(typeof payload === 'string' ? { content: payload } : payload) });
              return msg;
            };
          }
          const v = t[prop];
          return typeof v === 'function' ? v.bind(t) : v;
        },
      });
      this.id = `${Date.now()}${crypto.randomInt(1000, 9999)}`;
      this.viaPanel = true;
      this.replied = false;
      this.deferred = false;
      this.results = [];
      this.options = {
        getString: (n) => values[n] ?? null,
        getBoolean: (n) => values[n] ?? null,
        getInteger: (n) => values[n] ?? null,
        getChannel: (n) => values[n] ?? null,
        getRole: (n) => values[n] ?? null,
        getAttachment: (n) => values[n] ?? null,
        getUser: (n) => values[n]?.user ?? null,
        getMember: (n) => values[n] ?? null,
      };
    }
    get user() { return this.member.user; }

    async reply(p) { this.replied = true; return this.#send(p, false); }
    async deferReply() { this.deferred = true; }
    async editReply(p) { return this.#send(p, true); }
    async followUp(p) { return this.#send(p, false); }
    async showModal() { throw new PanelError('Dieser Befehl nutzt ein Discord-Formular – im Panel gibt es dafür direkte Felder.'); }

    async #send(p, isEdit) {
      const payload = typeof p === 'string' ? { content: p } : { ...p };
      const flags = payload.flags;
      const ephemeral = (typeof flags === 'number' && (flags & MessageFlags.Ephemeral))
        || (Array.isArray(flags) && flags.includes(MessageFlags.Ephemeral));
      const privateOnly = ephemeral || (isEdit && typeof p === 'string');
      const entry = describe(payload);
      if (privateOnly) {
        this.results.push({ kind: 'private', ...entry });
        return null;
      }
      if (!this.rawChannel) throw new PanelError('Bitte wähle unten einen Ziel-Channel aus, in den gepostet werden soll.');
      delete payload.flags;
      const msg = await this.rawChannel.send(payload);
      this.results.push({ kind: 'public', channel: this.rawChannel.name, url: msg.url, ...entry });
      return msg;
    }
  }

  function describe(p) {
    const embeds = (p.embeds || []).map((e) => (typeof e.toJSON === 'function' ? e.toJSON() : e));
    const links = [];
    const buttons = [];
    for (const row of p.components || []) {
      const json = typeof row.toJSON === 'function' ? row.toJSON() : row;
      for (const c of json.components || []) {
        if (c.url) links.push({ label: c.label, url: c.url });
        else if (c.label) buttons.push(c.label);
      }
    }
    return { content: p.content || '', embeds, links, buttons };
  }

  async function resolveOptions(guild, def, body) {
    const values = {};
    const given = body.options || {};
    const files = body.attachments || {};
    for (const opt of def.options || []) {
      const v = given[opt.name];
      const empty = v === undefined || v === null || v === '' || v === false;
      if (opt.type === 11) {
        const f = files[opt.name];
        if (!f) { if (opt.required) throw new PanelError(`Feld „${opt.name}“ fehlt.`); continue; }
        const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(f.data || '');
        if (!m) throw new PanelError('Die hochgeladene Datei ist ungültig.');
        if (m[2].length * 0.75 > MAX_FILE) throw new PanelError('Die Datei ist größer als 8 MB.');
        values[opt.name] = { url: f.data, contentType: m[1], name: String(f.name || 'bild') };
        continue;
      }
      if (opt.type === 5) { // Boolean: false ist ein gültiger Wert
        if (v === true || v === false) values[opt.name] = v;
        else if (opt.required) throw new PanelError(`Feld „${opt.name}“ fehlt.`);
        continue;
      }
      if (empty) {
        if (opt.required) throw new PanelError(`Pflichtfeld „${opt.name}“ ist leer.`);
        continue;
      }
      switch (opt.type) {
        case 3: {
          const s = String(v).trim();
          if (opt.max_length && s.length > opt.max_length) throw new PanelError(`„${opt.name}“ ist zu lang (max. ${opt.max_length} Zeichen).`);
          if (opt.choices && !opt.choices.some((c) => c.value === s)) throw new PanelError(`Ungültige Auswahl bei „${opt.name}“.`);
          values[opt.name] = s;
          break;
        }
        case 4: values[opt.name] = Math.trunc(Number(v)); break;
        case 6: {
          const member = await resolveMember(guild, v);
          if (!member) throw new PanelError(`Mitglied „${v}“ wurde nicht gefunden. Nutze die Suche oder füge die Discord-ID ein.`);
          values[opt.name] = member;
          break;
        }
        case 7: {
          const ch = await guild.channels.fetch(String(v)).catch(() => null);
          if (!ch) throw new PanelError('Der gewählte Channel wurde nicht gefunden.');
          values[opt.name] = ch;
          break;
        }
        case 8: {
          const role = await guild.roles.fetch(String(v)).catch(() => null);
          if (!role) throw new PanelError('Die gewählte Rolle wurde nicht gefunden.');
          values[opt.name] = role;
          break;
        }
        default: break;
      }
    }
    return values;
  }

  async function run(body) {
    const deps = getDeps();
    const name = String(body.command || '');
    const def = deps.commands.map((c) => c.toJSON()).find((c) => c.name === name);
    if (!def || HIDDEN.has(name) || typeof deps.handlers[name] !== 'function') {
      throw new PanelError('Unbekannter Befehl.');
    }
    const guild = await getGuild();
    const member = await getActor(guild);
    const values = await resolveOptions(guild, def, body);

    // Ziel-Channel: gewählter Channel oder Standard-Channel aus der .env
    let channel = null;
    const targetId = body.target || (name === 'event' ? process.env.EVENT_CHANNEL_ID : '') || process.env.LOG_CHANNEL_ID || '';
    if (targetId) channel = await guild.channels.fetch(String(targetId)).catch(() => null);
    if (channel && !channel.isTextBased()) channel = null;

    const i = new WebInteraction({ commandName: name, guild, member, channel, values });

    if (name === 'event') {
      const e = body.event || {};
      const tpl = deps.EVENTS[values.art];
      const titel = String(e.titel || '').trim();
      const desc = String(e.beschreibung || '').trim();
      if (!titel || !desc) throw new PanelError('Bitte Titel und Beschreibung des Events ausfüllen.');
      const isOwn = values.art === 'eigenes';
      const ev = {
        label: isOwn ? 'Eigenes Event' : tpl.label,
        emoji: String(e.emoji || '').trim() || (isOwn ? '🎉' : tpl.emoji),
        color: tpl.color,
        title: titel.slice(0, 100),
        desc: desc.slice(0, 2000),
        info: String(e.highlights || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 10),
      };
      await deps.postEvent(i, ev, {
        termin: values.termin ?? null,
        ort: values.ort ?? null,
        pingId: values.ping?.id ?? null,
        hinweis: values.hinweis ?? null,
        bild: values.bild ? { url: values.bild.url, contentType: values.bild.contentType } : null,
      });
    } else {
      await deps.handlers[name](i);
    }
    console.log(`🖥️ Panel: /${name} ausgeführt (als ${member.user.username})`);
    return i.results;
  }

  async function meta() {
    const deps = getDeps();
    const guild = await getGuild();
    await Promise.all([guild.channels.fetch().catch(() => {}), guild.roles.fetch().catch(() => {})]);
    const channels = [...guild.channels.cache.values()]
      .filter((c) => [ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(c.type))
      .sort((a, b) => a.rawPosition - b.rawPosition)
      .map((c) => ({ id: c.id, name: c.name }));
    const roles = [...guild.roles.cache.values()]
      .filter((r) => r.id !== guild.id && !r.managed)
      .sort((a, b) => b.position - a.position)
      .map((r) => ({ id: r.id, name: r.name }));
    let actor = null;
    try { const m = await getActor(guild); actor = m.displayName; } catch (e) { actor = null; }
    return {
      guild: guild.name,
      actor,
      actorProblem: actor ? null : (ACTOR_ID ? 'PANEL_USER_ID nicht auf dem Server gefunden.' : 'PANEL_USER_ID ist nicht gesetzt.'),
      commands: deps.commands.map((c) => c.toJSON()).filter((c) => !HIDDEN.has(c.name)),
      events: deps.EVENTS,
      defaultHinweis: deps.DEFAULT_HINWEIS,
      channels,
      roles,
      defaults: { event: process.env.EVENT_CHANNEL_ID || '', log: process.env.LOG_CHANNEL_ID || '' },
    };
  }

  // Wird vom HTTP-Server (feedback.js) für unbekannte Pfade aufgerufen.
  return async function route(req, res, u, { json, html, parseJson, isAdmin }) {
    const p = u.pathname;
    if (req.method === 'GET' && p === '/panel') {
      if (!isAdmin(req)) { res.writeHead(302, { Location: '/admin/login?next=/panel' }); res.end(); return true; }
      html(res, PAGE);
      return true;
    }
    if (!p.startsWith('/api/panel/')) return false;
    if (!isAdmin(req)) { json(res, 401, { error: 'Bitte zuerst als Administrator anmelden.' }); return true; }

    try {
      if (req.method === 'GET' && p === '/api/panel/meta') { json(res, 200, await meta()); return true; }

      if (req.method === 'GET' && p === '/api/panel/members') {
        const q = (u.searchParams.get('q') || '').trim();
        if (q.length < 2) { json(res, 200, { items: [] }); return true; }
        const guild = await getGuild();
        try {
          const found = await guild.members.search({ query: q, limit: 8 });
          json(res, 200, { items: [...found.values()].map((m) => ({ id: m.id, name: m.displayName, username: m.user.username })) });
        } catch {
          json(res, 200, { items: [], hint: 'Suche nicht verfügbar – bitte die Discord-ID einfügen.' });
        }
        return true;
      }

      if (req.method === 'POST' && p === '/api/panel/run') {
        const body = await parseJson(req);
        const results = await run(body);
        json(res, 200, { ok: true, results });
        return true;
      }
    } catch (err) {
      if (err instanceof PanelError) { json(res, 400, { error: err.message }); return true; }
      console.error('Panel-Fehler:', err);
      const msg = /Missing (Permissions|Access)/i.test(err.message)
        ? 'Dem Bot fehlen Rechte (Rollen-Hierarchie bzw. Channel-Rechte prüfen).'
        : `Fehler: ${err.message}`;
      json(res, 500, { error: msg });
      return true;
    }
    json(res, 404, { error: 'Nicht gefunden.' });
    return true;
  };
}

module.exports = { setupPanel };
