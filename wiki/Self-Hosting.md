# Self-hosting

How to run your own copy of MNH on a VPS (a rented Linux server). It takes about 30 minutes.

## What you need

- A Linux VPS with **1 GB RAM** or more (Ubuntu 24.04 or Debian 12 are fine). Music uses some CPU while playing: 1 vCPU handles a few servers at once.
- **Docker** with the compose plugin (`curl -fsSL https://get.docker.com | sh`).
- For the website: a **domain name** (or subdomain) pointing at the VPS. Without one, you can run with `WEB_ENABLED=false`.

## 1. The Discord app

Go to [discord.com/developers/applications](https://discord.com/developers/applications) → **New Application** → name it.

1. **General Information**: copy the **Application ID** → `DISCORD_CLIENT_ID`. Add an icon and description if you like.
2. **Bot**:
   - **Reset Token** → copy it → `DISCORD_TOKEN`. Treat it like a password: anyone with it controls your bot.
   - Under **Privileged Gateway Intents**, turn on **Server Members Intent**.
   - Only turn on **Message Content Intent** if you'll set `LOG_MESSAGE_CONTENT=true`.
   - Turn off **Public Bot** if you don't want others inviting it.
3. **OAuth2**:
   - Copy the **Client Secret** → `DISCORD_CLIENT_SECRET`.
   - **Redirects → Add Redirect**: `https://your-domain/auth/callback` (exactly your `PUBLIC_URL` plus `/auth/callback`).

## 2. A VRChat account for the bot (optional)

Needed for [[VRChat linking|VRChat-Linking]] and the "online on VRChat" number. Status alerts and Steam numbers work without it.

1. Make a **new VRChat account** just for the bot, with its own email. **Don't use your own account**: if VRChat ever limits the bot, your account isn't affected.
2. Log in once on [vrchat.com](https://vrchat.com/home) and accept the terms.
3. Turn on two-factor authentication with an **authenticator app** (**Settings → Account → Two-Factor Authentication**).
4. When it shows the QR code, find the **text secret** (often under "Can't scan?"), something like `JBSW Y3DP EHPK 3PXP …`. Put it in `VRCHAT_TOTP_SECRET`, and also add it to your own authenticator app so you can still log in.
5. `VRCHAT_USERNAME` and `VRCHAT_PASSWORD` are that account's login.

MNH makes its own 2FA codes from the secret, keeps its login cookie in the database so it rarely logs in, and goes gently on VRChat's API. Email-code 2FA can't be automated, so it must be an authenticator app.

## 3. Get MNH and set it up

```bash
git clone https://github.com/Edx-X11/MNH.git
cd MNH
cp .env.example .env
openssl rand -hex 32          # copy this into SESSION_SECRET
nano .env
```

Fill in at least: `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `PUBLIC_URL`, `SESSION_SECRET`. Every setting is explained on [[Configuration]].

## 4. Start it

```bash
docker compose up -d --build
docker compose logs -f        # Ctrl+C to stop watching
```

You should see `Website on https://…` and `Logged in as MNH#…`. If a setting is missing, MNH says which and stops.

## 5. Register the slash commands

Once, and again after updates that change commands:

```bash
docker compose run --rm mnh node scripts/deploy-commands.js
```

Commands registered everywhere can take a minute to appear. While testing, put a test server's ID in `DISCORD_DEV_GUILD_ID` and use `--dev`: they appear instantly there. (`--clear-dev` removes the dev copies, so you don't see every command twice.)

## 6. HTTPS for the website

The website listens on `127.0.0.1:8080`, so it isn't reachable from outside until you put a reverse proxy in front. [Caddy](https://caddyserver.com) gets HTTPS certificates by itself:

```bash
sudo apt install caddy
sudo nano /etc/caddy/Caddyfile
```

```
mnh.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

```bash
sudo systemctl reload caddy
```

<details><summary>nginx instead</summary>

```nginx
server {
    server_name mnh.example.com;
    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    listen 80;
}
```

Then `sudo certbot --nginx -d mnh.example.com` for HTTPS.
</details>

## 7. Firewall

Only SSH and the web ports need to be open:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80,443/tcp
sudo ufw enable
```

The bot connects out to Discord, VRChat, Steam and music sites; nothing needs to connect in except the website.

## 8. Invite it

Open your website and click **Add MNH to a server**, or go to `https://your-domain/invite`. Then follow [[Getting started|Getting-Started]].

## Without Docker

You need **Node.js 22.13 or newer** (24 recommended), **ffmpeg** and **yt-dlp**:

```bash
sudo apt install ffmpeg
sudo curl -fsSL -o /usr/local/bin/yt-dlp https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp
sudo chmod a+rx /usr/local/bin/yt-dlp
git clone https://github.com/Edx-X11/MNH.git && cd MNH
npm install --omit=dev
cp .env.example .env && nano .env
npm run deploy-commands
npm start
```

To keep it running, a systemd service (`/etc/systemd/system/mnh.service`):

```ini
[Unit]
Description=MNH Discord bot
After=network-online.target
Wants=network-online.target

[Service]
User=mnh
WorkingDirectory=/opt/MNH
ExecStart=/usr/bin/node --disable-warning=ExperimentalWarning src/index.js
Restart=on-failure
RestartSec=10
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/opt/MNH/data

[Install]
WantedBy=multi-user.target
```

```bash
sudo useradd --system --home /opt/MNH mnh
sudo chown -R mnh:mnh /opt/MNH
sudo systemctl enable --now mnh
journalctl -u mnh -f
```

## Next

- [[Updating and backups|Updating-and-Backups]]
- [[Troubleshooting]]
