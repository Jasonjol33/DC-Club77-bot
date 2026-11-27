# Bot auf Fly.io deployen (24/7)

Ordner-Inhalt: index.js, package.json, Dockerfile, fly.toml, .dockerignore

## 1. Einmalig vorbereiten
1. Account auf https://fly.io erstellen (Kreditkarte nötig).
2. flyctl installieren:
   - Windows (PowerShell): `iwr https://fly.io/install.ps1 -useb | iex`
   - Mac/Linux: `curl -L https://fly.io/install.sh | sh`
3. Einloggen: `fly auth login`

## 2. App anlegen (im Bot-Ordner)
```
fly launch --no-deploy --copy-config
```
- Bei "Overwrite fly.toml?" -> **Nein**. Falls der Name vergeben ist, einen anderen wählen.
- Keine Datenbank, kein Redis, kein Deploy jetzt.

## 3. Geheimnisse setzen (statt .env)
Ersetze die Werte durch deine echten:
```
fly secrets set TOKEN="dein_token" CLIENT_ID="123" GUILD_ID="456" STAFF_ROLE_IDS="111,222" LOG_CHANNEL_ID="..." URLAUB_CHANNEL_ID="..." TICKET_CHANNEL_ID="..." EVENT_CHANNEL_ID="..."
```
Optional zusätzlich: BANNER_URL, LOGO_URL, DM_ENABLED, ROLES_EINSTELLEN, ROLES_EVENT usw.

## 4. Starten
```
fly deploy --ha=false
```
`--ha=false` sorgt dafür, dass nur **eine** Maschine läuft (sonst würde der Bot doppelt antworten).

## 5. Kontrolle
- Logs: `fly logs` -> es muss "✅ Eingeloggt als ..." erscheinen
- Status: `fly status`

## Updates
Nach Änderungen an index.js einfach wieder `fly deploy --ha=false`.
Secrets ändern: `fly secrets set NAME="wert"` (startet den Bot neu).


## 6. Feedback- und Vorschlagsportal einrichten

Der Bot enthält jetzt zusätzlich ein Webportal. Mitglieder öffnen es mit `/feedback`. Das private Dashboard erreichst du unter `https://DEINE-APP.fly.dev/admin`.

1. Lege ein persistentes Fly-Volume an (nur einmal):
   ```
   fly volumes create club77_data --region fra --size 1
   ```
2. Setze die zusätzlichen Secrets (ersetze die Beispielwerte):
   ```
   fly secrets set FEEDBACK_BASE_URL="https://DEINE-APP.fly.dev" FEEDBACK_ADMIN_PASSWORD="DEIN_LANGES_ADMIN_PASSWORT" FEEDBACK_SECRET="EIN_LANGER_ZUFAELLIGER_SCHLUESSEL" FEEDBACK_OWNER_ID="DEINE_DISCORD_USER_ID"
   ```
   Optional kannst du `FEEDBACK_LOG_CHANNEL_ID` ergänzen, damit neue Einreichungen und Antworten zusätzlich in einem privaten Discord-Channel gemeldet werden.
3. Prüfe, dass `app` in `fly.toml` deinem Fly-App-Namen entspricht. Die Domain ist normalerweise `https://APP-NAME.fly.dev`.
4. Deploye neu: `fly deploy --ha=false`
5. Öffne `/admin`, melde dich mit `FEEDBACK_ADMIN_PASSWORD` an und verwalte dort die Einreichungen.

**Funktionen:** `/feedback` erzeugt einen zeitlich begrenzten, an den Discord-Account gebundenen Formularlink. Nutzer können Feedback, Vorschläge oder beides inklusive bis zu fünf Bildern (je max. 5 MB) senden. Nach dem Absenden erhalten sie einen privaten Gesprächslink. Im Adminbereich kannst du Einreichungen annehmen, erledigen oder mit verpflichtender Begründung ablehnen und per Nachrichtenverlauf antworten. Der Bot benachrichtigt die Beteiligten per Discord-DM.

**Wichtig:** Das Admin-Dashboard ist durch ein Passwort geschützt. Verwende ein einzigartiges, starkes Passwort und teile den Admin-Link nicht öffentlich. Das Fly-Volume ist erforderlich, damit Einsendungen und Bilder Deployments überstehen. Der Bot muss DMs empfangen können; Nutzer müssen DMs vom Server erlauben, damit Benachrichtigungen zugestellt werden können.
