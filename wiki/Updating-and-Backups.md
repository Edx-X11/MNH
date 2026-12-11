# Updating and backups

## Updating

```bash
cd MNH
docker compose run --rm mnh node scripts/backup.js     # a backup first, just in case
git pull
docker compose up -d --build
docker compose run --rm mnh node scripts/deploy-commands.js   # if commands changed
docker compose logs -f
```

The database updates itself when a new version adds tables. Your data stays in the `mnh-data` volume, which isn't touched by rebuilding.

**yt-dlp** needs updating often, because music sites change. Rebuilding the image gets the newest one:

```bash
docker compose build --no-cache && docker compose up -d
```

Without Docker: `git pull && npm install --omit=dev && sudo systemctl restart mnh`, and `sudo yt-dlp -U` for yt-dlp.

## Backups

All of MNH's data is in one SQLite file, `mnh.db`. Back it up while the bot runs:

```bash
docker compose exec mnh node scripts/backup.js      # Docker
npm run backup                                       # without Docker
```

This writes `backups/mnh-<date>.db` inside the data folder and keeps the newest 14.

### Every night

`crontab -e` and add:

```
30 4 * * * cd /home/you/MNH && docker compose exec -T mnh node scripts/backup.js >/dev/null
```

### Copy them off the server

A backup on the same disk doesn't help if the VPS dies. Copy the backups somewhere else now and then:

```bash
docker compose cp mnh:/data/backups ./mnh-backups
scp -r you@your-vps:MNH/mnh-backups ~/
```

## Restoring

```bash
docker compose stop
docker compose cp ./mnh-backups/mnh-2026-12-11T04-30-00.db mnh:/data/mnh.db
docker compose run --rm --entrypoint sh mnh -c 'rm -f /data/mnh.db-wal /data/mnh.db-shm'
docker compose up -d
```

Without Docker: stop the bot, copy the backup over `data/mnh.db`, delete `data/mnh.db-wal` and `data/mnh.db-shm`, start it.

## Moving to a new server

Back up, copy the backup and your `.env` to the new VPS, set it up as in [[Self-hosting|Self-Hosting]], restore the backup, and start it. Don't run two copies with the same token at once.
