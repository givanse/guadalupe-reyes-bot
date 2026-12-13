# Guadalupe Reyes bot

Private WhatsApp check-in bot for one family group of 16. A member checks in by sending `!listo` in the group. The bot trusts that command. It replies in Spanish with streaks and a daily summary. Nothing here proves that anyone exercised.

## Stack

The process is TypeScript on Node.js 22. WhatsApp uses Baileys. State is SQLite through better-sqlite3 and Drizzle. The daily summary is a node-cron job.

`npm run build` writes `dist/`. `npm start` runs `node dist/index.js`.

## Environment variables

Copy `.env.example` to `.env`. The names below are the ones `loadConfig` reads in `src/config.ts`.

| Variable | Required | Default | What it sets |
| --- | --- | --- | --- |
| `GROUP_ID` | yes | | Group JID. It must end in `@g.us`. |
| `ADMIN_IDS` | no | empty | Comma-separated admin JIDs or phone numbers. A phone number is stored as `<digits>@s.whatsapp.net`. |
| `DEFAULT_TIME_ZONE` | no | `UTC` | IANA time zone for a member who has not set one with `!zona`. |
| `SUMMARY_CRON` | no | `0 21 * * *` | Cron expression for the daily summary. node-cron must accept it. |
| `SUMMARY_TIME_ZONE` | no | `DEFAULT_TIME_ZONE` | IANA time zone `SUMMARY_CRON` runs in. |
| `DATA_DIR` | no | `./data` | Directory for the database and the WhatsApp session. Trailing slashes are removed. |
| `LOG_LEVEL` | no | `info` | One of `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`. |

`loadConfig` stores the database at `<DATA_DIR>/bot.sqlite` and the WhatsApp session at `<DATA_DIR>/auth/auth.sqlite`.

Docker Compose sets `DATA_DIR=/data` on the service. The process writes to the `./data` mount.

## Commands

Send these in the group. `!listo` records that member's exercise for their local day. Words after `!listo` are ignored. A photo, video, or other media message counts when the caption is `!listo`, with or without more words. Any other message is ignored. The bot reads a caption when there is one, and it does not download the file.

`!excusar`, `!agregar`, and `!borrar` take a member and a date. The member is their display name or their phone digits, and the match must be unique. The date is `YYYY-MM-DD`, `hoy`, or `ayer`.

| Command | Who | Effect |
| --- | --- | --- |
| `!listo` | anyone | Records your exercise for today. |
| `!yo` | anyone | Your streak and your progress. |
| `!stats` | anyone | How the group is doing today. |
| `!ranking` | anyone | The streak table. |
| `!zona <IANA>` | anyone | Sets your time zone. Example: `!zona America/Mexico_City`. |
| `!ayuda` | anyone | The help text. |
| `!id` | anyone | The WhatsApp id the bot stored for you. |
| `!excusar <miembro> <fecha>` | admin | Excuses a day without breaking the streak. |
| `!agregar <miembro> <fecha>` | admin | Records a day by hand. |
| `!borrar <miembro> <fecha>` | admin | Deletes the record for a day. |

## Local development

Node.js 22 or newer is required.

```bash
npm install
cp .env.example .env
npm run sim
```

`npm run sim` runs the terminal simulator. It does not link a WhatsApp account. Inside it, the commands are `/as`, `/media`, `/day`, `/time`, `/summary`, `/members`, `/help`, and `/quit`. Type `/help` there for the arguments.

`/as Maria !listo` records a check-in. `/media Maria !listo` records a check-in from a photo caption. Other text does not.

```bash
npm run test:unit
npm run test:e2e
npm run typecheck
npm run lint
```

## First run

1. Put a placeholder `GROUP_ID` in `.env`. The value in `.env.example` is a valid shape.
2. Start the bot with `npm run dev` or with Docker, below.
3. Scan the QR code the process prints. In WhatsApp, open Linked devices and link a device. Use a spare number. See Ban risk.
4. Post once in the real group.
5. Read the log. The first message from each group that is not `GROUP_ID` is logged once, with the field `groupId`, and the message `ignoring message from a group that is not GROUP_ID`.
6. Copy that `groupId` into `GROUP_ID` and restart.
7. In the group, send `!id` from each admin account. Put those ids in `ADMIN_IDS`.
8. WhatsApp may show `@lid` ids. `!id` prints the id the bot stored. The bot prefers a phone JID when WhatsApp sends both a lid and a phone JID. If `!id` shows a lid, a bare phone number in `ADMIN_IDS` will not match that person.

## Docker

The image is multi-stage on `node:22-bookworm-slim`. The runtime stage contains `dist/`, `drizzle/` next to it, production `node_modules`, and `package.json`. Migrations load `drizzle/` from `dist/db`, so that folder has to sit beside `dist/`. The process runs as the image user `node` (uid 1000). `/data` is the volume.

On a Mac, `docker compose up --build` builds for that Mac. The GitHub image is linux/amd64, which is what an e2-micro runs.

```bash
cp .env.example .env
mkdir -p data
sudo chown 1000:1000 data
docker compose up -d --build
docker compose logs -f
```

The bind mount replaces the image directory `/data`. `chown 1000:1000` makes it writable by the `node` user. Without that, the process cannot create the database.

Stop with `docker compose down`. That leaves `./data` in place.

## Compute Engine

Use one non-preemptible e2-micro in `us-central1`, `us-west1`, or `us-east1`. Give it a standard persistent disk. 10 GB is enough. Attach an ephemeral external IP, and leave the address ephemeral.

The bot makes outbound connections only. Allow SSH, and leave every other inbound port closed.

Run one copy of a WhatsApp session. A second VM, a second container, or a laptop process using the same `auth.sqlite` makes WhatsApp replace the session. The bot then stops and asks you to shut the other process down.

1. Create the VM with `scripts/host-setup.sh` as its startup script. The script installs Docker Engine and the Compose plugin from Docker's apt repository for Debian 12, installs `sqlite3` and `git`, adds 1 GB of swap, and creates `/opt/guadalupe-reyes-bot/data` owned by uid 1000. It marks itself done with `/var/lib/bot-host-ready`, so a reboot does not repeat it.

```bash
gcloud compute instances create guadalupe-reyes-bot \
  --zone=us-central1-a --machine-type=e2-micro \
  --provisioning-model=STANDARD \
  --image-family=debian-12 --image-project=debian-cloud \
  --boot-disk-size=10GB --boot-disk-type=pd-standard \
  --scopes=https://www.googleapis.com/auth/devstorage.read_write,https://www.googleapis.com/auth/logging.write \
  --metadata-from-file=startup-script=scripts/host-setup.sh
```

2. Wait a few minutes for the script to finish. Check with `ls /var/lib/bot-host-ready` after you connect over SSH.
3. Add your user to the docker group, then log out and back in:

```bash
sudo usermod -aG docker "$USER"
```

4. Clone this repo on the VM. In `docker-compose.yml`, replace `build: .` with the image pushed by `.github/workflows/build.yml`:

```yaml
image: ghcr.io/OWNER/guadalupe-reyes-bot:latest
```

`OWNER/guadalupe-reyes-bot` is `${{ github.repository }}` in lowercase. GitHub Container Registry rejects an uppercase name.

5. If the package is private, log in, then pull and start:

```bash
echo "$GITHUB_TOKEN" | docker login ghcr.io -u USERNAME --password-stdin
mkdir -p data
sudo chown 1000:1000 data
docker compose pull
docker compose up -d --no-build
docker compose logs -f
```

Scan the QR from those logs.

6. Schedule the backup. The script runs on the host, against the bind mount, so `DATA_DIR` is the host path `./data`, not the container path `/data`. `sqlite3 .backup` snapshots a database the bot still has open.

```bash
crontab -e
```

```cron
15 4 * * * cd /opt/guadalupe-reyes-bot && ./scripts/backup.sh
```

Set `BACKUP_BUCKET` in that crontab line when you want a copy in Cloud Storage. Example: `BACKUP_BUCKET=gs://PROJECT-bot-backups ./scripts/backup.sh`. The VM service account needs permission to write objects in that bucket.

7. In Billing, open Budgets and alerts. Create a budget of 1 USD for this project and send email at 50, 90, and 100 percent.

## Backups

`scripts/backup.sh` reads `DATA_DIR` (default `./data`), `BACKUP_DIR` (default `./backups`), and `BACKUP_KEEP` (default 14). `BACKUP_BUCKET`, when set, must be a `gs://` path.

The script exits with a clear error when the `sqlite3` CLI is missing, and when `bot.sqlite` is missing. A missing `auth/auth.sqlite` prints a warning and the archive is still written. Both files are snapshotted with `sqlite3 <file> ".backup <dest>"` into a temp directory. The temp directory is removed on exit. The archive is `bot-backup-<UTC timestamp>.tar.gz` and contains `bot.sqlite` and, when it existed, `auth.sqlite`. Older archives past `BACKUP_KEEP` are deleted. The timestamp in the name decides which archives are older. When `BACKUP_BUCKET` is set, the script copies the new archive with `gcloud storage cp`.

To restore, stop the bot, extract the archive, copy `bot.sqlite` to `DATA_DIR`, copy `auth.sqlite` to `DATA_DIR/auth/`, and start the bot again.

## Smoke test on a real number

Use a spare number that you can lose. Link it by scanning the QR from the logs.

1. Send `!listo` in the group. The bot replies in Spanish that the day was recorded.
2. Send `!ayuda`. The reply lists the commands.
3. Send `!yo`. The reply includes your streak.
4. Restart the container with `docker compose restart`. It reconnects without a new QR code.
5. Set `SUMMARY_CRON` to the next minute in the summary time zone, restart, and confirm the summary arrives in the group. Put the cron back to `0 21 * * *` when you are done.

## Ban risk

Baileys is an unofficial WhatsApp Web client. WhatsApp can ban a number that uses one. This project does not remove that risk.

The mitigations in this setup are a dedicated spare number, a single small group, low message volume, and no media downloads. The client also leaves `markOnlineOnConnect` off and does not sync chat history. Treat the linked number as disposable.
