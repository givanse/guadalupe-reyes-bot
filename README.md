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
| `ADMIN_IDS` | no | empty | Comma-separated admin JIDs or phone numbers, on top of the group admins. A phone number is stored as `<digits>@s.whatsapp.net`. |
| `DEFAULT_TIME_ZONE` | no | `America/Mexico_City` | IANA time zone for a member who has not set one with `!zona`. |
| `SUMMARY_CRON` | no | `0 21 * * *` | Cron expression for the daily summary. node-cron must accept it. |
| `SUMMARY_TIME_ZONE` | no | `DEFAULT_TIME_ZONE` | IANA time zone `SUMMARY_CRON` runs in. |
| `DATA_DIR` | no | `./data` | Directory for the database and the WhatsApp session. Trailing slashes are removed. |
| `LOG_LEVEL` | no | `info` | One of `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`. |
| `ALERT_WEBHOOK_URL` | no | unset | `http` or `https` URL that receives a plain text `POST` when the WhatsApp session is lost. See Session alerts. |

`loadConfig` stores the database at `<DATA_DIR>/bot.sqlite` and the WhatsApp session at `<DATA_DIR>/auth/auth.sqlite`.

Docker Compose sets `DATA_DIR=/data` on the service. The process writes to the `./data` mount.

## Commands

Send these in the group. `!listo` records that member's exercise for their local day. Words after `!listo` are ignored. A photo, video, or other media message counts when the caption is `!listo`, with or without more words. Any other message gets no reply. The bot reads a caption when there is one, and it does not download the file.

Being in the group counts as opting in. When the bot connects, and whenever someone is added to the group, it reads the group's member list and adds everyone to the ranking with no streak, except the bot's own number. A member the bot already knows keeps their name and streak. WhatsApp does not give the bot a name for people it has not seen, so they appear as their phone number until they write in the group. Any message in the group, command or not, also adds the sender. The bot skips a participant whose phone number it cannot work out, until that person writes in the group. Someone who leaves the group stays in the ranking, and an admin cannot remove them yet.

The bot answers every command in a direct message to the sender, except `!ranking`, whose table it posts in the group. That includes the refusal a non-admin gets for an admin command. `!listo` gets no text reply. The group sees a 💪 reaction on each `!listo` message that records a new day. A repeated `!listo` the same day gets no reaction and a private note that the day is already recorded. Apart from reactions, only the daily summary and the `!ranking` table appear in the group.

Direct messages to the bot's number work like this. An admin can send any command and the bot replies in that chat. A known member, meaning someone the bot has seen in the group, can send `!racha`, `!ranking`, `!ranking-csv`, `!zona`, `!alias`, `!asistencia`, or `!ayuda` and gets the answer in that chat. `!excusar`, `!agregar`, and `!borrar` work in a direct message for admins only. A member who sends one gets the refusal for non-admins. The help menu differs by role. An admin sees every command, and a member in a direct message sees only the commands above. Anything else from an admin or a known member, including text that is not a command, gets a reply that says it is not supported in a direct message, followed by the help menu for direct messages. The bot ignores direct messages from anyone who is neither an admin nor a known member. It logs each such sender once with the field `senderId`.

`!excusar`, `!agregar`, and `!borrar` take a member and a date. The easiest way to name the member is to type `@` and pick the person from WhatsApp's mention list, as in `!excusar @Ana hoy`. You can also type a display name, phone digits, or an alias from `!alias`. A typed name must match exactly one member. A matching display name wins over an alias. The date is `YYYY-MM-DD`, `hoy`, or `ayer`.

| Command | Who | Effect |
| --- | --- | --- |
| `!listo` | anyone | Records your exercise for today. |
| `!racha` | anyone | Your current streak, as a direct message. Send it to the bot's number or in the group. The reply is private either way. |
| `!ranking` | anyone | The streak table, headed `🏆 Ranking – día N / 26`. N counts from 12 December 2026 as day 1, using the sender's time zone, and stays between 1 and 26. In the group it posts to the group. In a direct message it replies there. Each row shows the member's `!alias` nickname, or their phone number if they have none. |
| `!ranking-csv` | anyone | Sends the full ranking as a CSV file (`ranking-AAAA-MM-DD.csv`) in a direct message to you, with the columns `posicion`, `nombre`, `racha`, `racha_maxima`, and `total`. The `nombre` column follows the same alias-or-phone rule as `!ranking`. |
| `!zona <zona>` | anyone | Sets your time zone. Write a UTC offset such as `!zona UTC-6` or `!zona UTC+5:30`. An IANA name such as `America/Mexico_City` also works. An offset never changes for daylight saving time. |
| `!zona @persona <zona>` | admin | Sets the time zone of the mentioned member. Pick the person from WhatsApp's mention list in the group. The reply goes to the admin by direct message. |
| `!zona <nombre> <zona>` | admin | Sets the time zone of the member with that alias or name, such as `!zona white mouse UTC+1`. The reply goes to the admin by direct message. |
| `!ayuda` | anyone | The help text. |
| `!alias <apodo> [número]` or `!alias @persona <apodo>` | anyone | Links the shorthand to a phone number. The number defaults to yours. With `@persona`, pick the person from WhatsApp's mention list and the shorthand points at their number. The mention only works in the group, where WhatsApp lists people. A number has one shorthand, and setting a new one replaces the previous one. Only an admin can point an existing shorthand at a different number. The shorthand is stored and shown exactly as typed, with its capitalization and any emojis, and it matches only the same exact text, so `Fox` and `fox` are different shorthands. |
| `!asistencia <nombre>` or `!asistencia @persona` | anyone | Shows one member's days grouped by month, from their first check-in to today. A day they checked in prints its day number, a missed day prints ❌, and an excused day prints 🟡. Today does not count as missed until it ends. The member can be a display name, phone digits, an `!alias` nickname, or a mention. The reply goes to the group. |
| `!excusar @persona <fecha>` | admin | Excuses a day without breaking the streak. |
| `!agregar @persona <fecha>` | admin | Records a day by hand. |
| `!borrar @persona <fecha>` | admin | Deletes the record for a day. |
| `!info` | admin | Lists every member in two lines. The first has the alias and the UTC offset that applies today, such as `the red fox UTC-6`. The second has the phone number. A member with an `!alias` nickname shows it in place of the display name. The reply goes to the admin by direct message. |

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
6. Copy that `groupId` into `GROUP_ID`, then recreate the container with `docker compose up -d`. `docker compose restart` does not re-read `.env`.
7. Anyone WhatsApp lists as an admin of the group is a bot admin. The bot reads the list when it connects and when someone is added, removed, promoted, or demoted. Put a person in `ADMIN_IDS` only when they are not a group admin.
8. WhatsApp may show `@lid` ids. The bot prefers a phone JID when WhatsApp sends both a lid and a phone JID. If WhatsApp sends only a lid, a bare phone number in `ADMIN_IDS` will not match that person.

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

The VM, the 10 GB standard disk, and egress are in the Compute Engine free tier. The ephemeral external IPv4 address costs about $0.005 per hour. That is $3.65 per month. The free tier includes one hour of that address per month.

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

4. On your machine, run the one-time setup.

```bash
scripts/gcp-deploy-setup.sh
```

The script prints three `gh variable set` commands. Run them. They set `GCP_PROJECT_ID`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, and `GCP_SERVICE_ACCOUNT`.

Grant your user `roles/compute.osAdminLogin` on the project. OS Login requires that role for SSH. The script grants it to the deployer service account.

5. Create `/opt/guadalupe-reyes-bot/.env` before the first deploy. Copy it from `.env.example`. This is the only file you write by hand. Deploys do not create or overwrite it.

```bash
gcloud compute ssh guadalupe-reyes-bot --zone=us-central1-a --tunnel-through-iap
```

6. A push to `main` deploys. The first deploy starts the bot. On the VM, from `/opt/guadalupe-reyes-bot`, read the logs and scan the QR.

```bash
cd /opt/guadalupe-reyes-bot
docker compose logs -f
```

If Docker says permission denied, repeat the `usermod` command in step 3 and open a new SSH session.

7. Schedule the backup. The script runs on the host, against the bind mount, so `DATA_DIR` is the host path `./data`, not the container path `/data`. `sqlite3 .backup` snapshots a database the bot still has open.

```bash
crontab -e
```

```cron
15 4 * * * cd /opt/guadalupe-reyes-bot && ./scripts/backup.sh
```

Set `BACKUP_BUCKET` in that crontab line when you want a copy in Cloud Storage. Example: `BACKUP_BUCKET=gs://PROJECT-bot-backups ./scripts/backup.sh`. The VM service account needs permission to write objects in that bucket.

8. In Billing, open Budgets and alerts. Create a monthly budget of 5 USD for this project and send email at 50, 90, and 100 percent. The IPv4 address costs about $3.65 per month. A 1 USD budget alerts on that charge while the VM, disk, and egress stay in the free tier.

## Continuous deployment

A push to `main` runs `test`, then `image`, then `deploy`. `test` runs the unit tests and the end to end tests. `image` pushes `ghcr.io/givanse/guadalupe-reyes-bot:latest` and `ghcr.io/givanse/guadalupe-reyes-bot:<sha>`. `deploy` runs after `image` succeeds.

`deploy` authenticates to Google Cloud with Workload Identity Federation. It copies `docker-compose.yml`, `scripts/backup.sh`, and `scripts/deploy-remote.sh` to the VM through IAP. On the VM, `scripts/deploy-remote.sh` logs in to GHCR with the workflow token and pulls the image. It then runs `docker compose up -d --no-build`.

Re-run the workflow to redeploy the current `main` image. Re-run an older workflow run to roll back. To pin a build on the VM, edit the image line in `/opt/guadalupe-reyes-bot/docker-compose.yml` to `ghcr.io/givanse/guadalupe-reyes-bot:<sha>`. Run `docker compose up -d --no-build` from that directory. The next deploy overwrites that edit with the repo copy, which uses `:latest`.

Secrets stay in `/opt/guadalupe-reyes-bot/.env` on the VM. The workflow does not write that file.

`deploy` also copies `docker-compose.gcp.yml` to the VM as `docker-compose.override.yml`. Docker Compose merges that file on its own, so it switches the bot's log driver from `json-file` to `gcplogs`. Logs then reach Cloud Logging, and `docker compose logs` still works on the VM. The VM needs the `logging.write` scope, which the create command above sets. Its service account also needs `roles/logging.logWriter`, because the scope alone is not enough: `gcloud projects add-iam-policy-binding PROJECT_ID --member=serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com --role=roles/logging.logWriter`. Locally the override is not installed, so `docker compose up` keeps `json-file`.

## Session alerts

WhatsApp can end the session without the process exiting. Three events matter. The bot logs each at `error` level with an `alert` field and sends it to `ALERT_WEBHOOK_URL`.

| `alert` | When | Does the bot recover on its own? |
| --- | --- | --- |
| `session_logged_out` | You removed the linked device, or WhatsApp revoked it. | No. Delete `<DATA_DIR>/auth` and scan a new QR. |
| `session_replaced` | Another process used the same credentials. | No. Stop the other process, then restart the bot. |
| `connection_down` | The socket has been closed for 5 minutes and the bot is still retrying. | Usually. A `connection_recovered` alert follows when it reconnects. |

WhatsApp cannot carry these alerts, so they use a separate channel. Set `ALERT_WEBHOOK_URL` to a [ntfy](https://ntfy.sh) topic URL. The bot sends the message text as the body and `Guadalupe Reyes bot` as the `Title` header, which is the format ntfy reads. Pick a long random topic name, because a topic on ntfy.sh is readable by anyone who knows its name. A failed webhook call is logged and does not stop the bot.

Cloud Logging adds a second, independent alert on the same log lines. It works when the webhook is unset or down. It does not fire if the VM or the container dies, because nothing logs the alert.

1. Create an email notification channel in Cloud Monitoring. Find its name with `gcloud beta monitoring channels list`. It looks like `projects/PROJECT/notificationChannels/ID`.
2. Run the setup script. It enables the APIs, creates the log-based metric `whatsapp_session_alerts`, and creates an alert policy that fires on any matching log line. Use `--dry-run` first to print the commands.

```bash
NOTIFICATION_CHANNEL=projects/PROJECT/notificationChannels/ID scripts/gcp-alerts-setup.sh
```

3. Deploy once, so the VM picks up the `gcplogs` driver. Logs from before that deploy are not in Cloud Logging.

## Backups

`scripts/backup.sh` reads `DATA_DIR` (default `./data`), `BACKUP_DIR` (default `./backups`), and `BACKUP_KEEP` (default 14). `BACKUP_BUCKET`, when set, must be a `gs://` path.

The script exits with a clear error when the `sqlite3` CLI is missing, and when `bot.sqlite` is missing. A missing `auth/auth.sqlite` prints a warning and the archive is still written. Both files are snapshotted with `sqlite3 <file> ".backup <dest>"` into a temp directory. The temp directory is removed on exit. The archive is `bot-backup-<UTC timestamp>.tar.gz` and contains `bot.sqlite` and, when it existed, `auth.sqlite`. Older archives past `BACKUP_KEEP` are deleted. The timestamp in the name decides which archives are older. When `BACKUP_BUCKET` is set, the script copies the new archive with `gcloud storage cp`.

To restore, stop the bot, extract the archive, copy `bot.sqlite` to `DATA_DIR`, copy `auth.sqlite` to `DATA_DIR/auth/`, and start the bot again.

## Smoke test on a real number

Use a spare number that you can lose. Link it by scanning the QR from the logs.

1. Send `!listo` in the group. The bot replies in Spanish that the day was recorded.
2. Send `!ayuda`. The reply lists the commands.
3. Send `!racha`. The bot replies with your streak in a direct message.
4. Restart the container with `docker compose restart`. It reconnects without a new QR code.
5. Set `SUMMARY_CRON` to the next minute in the summary time zone, run `docker compose up -d`, and confirm the summary arrives in the group. Put the cron back to `0 21 * * *` when you are done.

## Ban risk

Baileys is an unofficial WhatsApp Web client. WhatsApp can ban a number that uses one. This project does not remove that risk.

The mitigations in this setup are a dedicated spare number, a single small group, low message volume, and no media downloads. The client also leaves `markOnlineOnConnect` off and does not sync chat history. Treat the linked number as disposable.
