# Як кажуть? / How to Say?

Інтерактивна карта живих голосів на React і Natural Earth, Spring Boot 3, Java 21 і MongoDB 7.
Архівні записи мають окремі джерела, авторів і ліцензії у backend/src/main/resources/atlas.json.
Користувацькі записи зберігаються у томі uploads_data та проходять модерацію.

## Запуск

Встановіть Docker Compose v2. Для першого запуску створіть локальний .env з правами 600.
Збережіть токен у менеджері паролів. Для наступних запусків використовуйте наявний .env.

```bash
umask 077
test -e .env || printf 'ADMIN_TOKEN=%s\n' "$(openssl rand -hex 32)" > .env
docker compose up -d --build
bash ops/health.sh
```

Після запуску API відкрийте http://127.0.0.1:8088/ і http://127.0.0.1:8088/admin/.
Увійдіть у панель за допомогою ADMIN_TOKEN. Перевірте текст, місце і звук та схваліть або відхиліть запис.
Користувач може видалити свій внесок через «Мої записи» у початковому браузері.
Файли обсягом до 1 МБ декодуються у моно PCM WAV тривалістю 0,3–10 секунд.
Серверний каталог поповнюється під час запуску. Модерація опрацьовує внески користувачів, а архівний каталог оновлюється в Git.

## HTTPS та експлуатація

Використовуйте домен під своїм керуванням з DNS на адресу сервера. Приклад для Caddy на хості є в ops/Caddyfile.
Якщо сервер вже обслуговує інші сайти, додайте окремий віртуальний хост у наявний HTTPS-проксі.
Зовнішній проксі має обмежувати запити за IP клієнта. Внутрішній Nginx обмежує запити за адресою безпосереднього відправника, яка може бути спільною для всіх.
Публічний сайт потребує HTTPS для доступу до мікрофона.

Плануйте запуск bash ops/backup.sh /private/backups/NEW_DIRECTORY у період низького трафіку.
Сценарій призупиняє backend на час копіювання і запускає його знову. Переносьте копії в захищене сховище поза сервером.
Перевіряйте копію командою bash ops/restore-check.sh /private/backups/NEW_DIRECTORY.
Вона створює ізольовану тимчасову MongoDB та звіряє аудіофайли.
Для моніторингу використовуйте bash ops/health.sh https://howtosaymaps.com з зовнішнього вузла.
Перед оновленням збережіть попередній SHA і перевірену копію. Повторіть docker compose up -d --build з нового checkout і перевірте health.sh.

## Перевірки

GitHub Actions запускає tests/moderation.py та tests/browser.mjs на тимчасовому стеку.
Браузерний тест використовує Chrome з тестовим мікрофоном. Справжні голоси в тести не завантажуються.

## howtosaymaps.com на спільному VPS

Для окремого сервера не використовуйте цю схему. Тут TLS завершує наявний Caddy магазину.
Потрібні Linux x86_64, Docker Compose v2, bash, curl, python3, openssl, ss та flock.
Перевірте free -h, df -h /, uptime, docker stats --no-stream та docker ps на VPS.
Для першого запуску скрипт перевіряє 4 GiB доступної RAM, 8 GiB диска Docker і вільний 8088.
Контейнери мають сумарний ліміт 2944 MiB та 2 CPU. Перевіряйте місце під копії й образи.

1. Створіть мережу на сервері один раз командою docker network create howtosaymaps-edge.
2. Підготуйте окрему гілку магазину. У корені магазину виконайте git apply --check /path/to/ops/shop-edge.patch,
   потім git apply /path/to/ops/shop-edge.patch. Перевірте diff та збережіть його у репозиторії магазину.
   Патч додає до мережі лише Caddy. Заплануйте коротку перерву для його перестворення після запуску карти.
3. Для наявної інсталяції виконайте інструкції з розділу «Автоматичне оновлення».
4. На VPS перевірте cd ~/howtosaymaps/current && bash ops/health.sh. Токен модерації зберігається у ~/howtosaymaps/.env.
5. У GoDaddy встановіть A для @ на IPv4 VPS і CNAME для www на howtosaymaps.com.
   Перевірте старі A та AAAA. Збережіть поштові записи. Перевірте доступність портів 80 і 443.
6. Перевірте конфігурацію магазину з його робочої директорії та застосуйте зміни лише до Caddy.
   Використовуйте ті самі параметри Compose та env, що й під час деплою магазину.
   Приклад з кореня репозиторію магазину:

```bash
docker compose -f docker/docker-compose.prod.yml config -q
docker compose -f docker/docker-compose.prod.yml run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile
docker compose -f docker/docker-compose.prod.yml up -d --no-deps --force-recreate caddy
curl -fsS https://tomatnasprava.com.ua/health.php
curl -fsSI https://www.howtosaymaps.com/
```

Caddy автоматично отримує сертифікати. З репозиторію карти виконайте bash ops/health.sh https://howtosaymaps.com.
Якщо магазин недоступний, поверніть попередні файли магазину та перестворіть тільки Caddy.
Для оновлень карти передбачена копія у ~/howtosaymaps/backups і повторний запуск попередніх образів
при помилці локальної перевірки. Дані автоматично не відкочуються. Для ручних команд з current
задайте export COMPOSE_FILE=compose.prod.yml. Перенесіть копії за межі VPS.

## Оновлення лише інтерфейсу

Головна сторінка збирається з frontend/src за допомогою esbuild у Docker.
Карта використовує локальну геометрію Natural Earth (frontend/geo/world.json).
Шрифти зберігаються в Base64, ліцензії поруч у frontend/fonts.
Публічні дані надходять з /api/phrases і /api/phrases/{key}/details.
Публікація нових голосів потребує схвалення модератора.

Для вже встановленого через ops/deploy.sh релізу запустіть з чистого checkout
від користувача, який виконав початкове встановлення:

```bash
git pull --ff-only origin main
bash ops/update-frontend.sh
```

Сценарій змінює лише образ nginx у поточному compose.prod.yml, зберігає копію
попередньої конфігурації та повертає її при помилці локальної перевірки.
Зовнішні перевірки працюють після локального оновлення. Після успішної
перевірки API на VPS окремі помилки DNS чи TLS не скасовують оновлення.

## Автоматичне оновлення

GitHub Actions → HowToSayMaps CI/CD перевіряє PR, push до main та ручні запуски.
Після тестів і репетиції встановлення лише push або ручний запуск на main
завантажує release.tar як артефакт на 7 днів. Архів містить Docker-образи,
конфігурацію та сценарії без робочої бази, записів користувачів і секретів.
Захистіть main та перевіряйте зміни workflow, образів і скриптів перед злиттям:
схвалений код запускається на VPS з правами root.

Наявний сервер Contabo, Linux x86_64, systemd, root та /root/howtosaymaps/current.
Створіть fine-grained GitHub token лише для lunesko/howtosaymap з Actions: Read-only
і стандартним Metadata: Read-only. Введіть токен у прихованому запиті на VPS:

```bash
cd /opt/howtosaymaps
git pull --ff-only origin main
bash ops/enable-cd.sh
```

Токен зберігається у /root/howtosaymaps/.actions-read (0600). Для заміни використовуйте
bash ops/enable-cd.sh --rotate. Не потрібні змінні Actions, SSH-ключ чи відкриття порту.
Старий крок ATLAS_DEPLOY вимкнений. Якщо налаштовували окремий ключ раніше, відкличте його.
Сервер перевіряє публічну main через git кожні три хвилини. Для нового SHA
вибирає успішний запуск цього репозиторію, перевіряє digest артефакту і повторно
звіряє main. Після локальної перевірки релізу записує .deployed-sha та перевіряє HTTPS.
Лише після успішної зовнішньої перевірки з’являється .verified-sha.
Якщо перевірка не вдалася, таймер повторює її без повторного розгортання.
Після оновлення ops/pull-release.py повторіть bash ops/enable-cd.sh у каталозі
/opt/howtosaymaps на VPS. Наявний токен зберігається.
Статус Actions означає готовність збірки. Факт розгортання перевіряйте на сервері:

```bash
systemctl list-timers howtosaymaps-cd.timer
journalctl -u howtosaymaps-cd.service -n 25 --no-pager
cat /root/howtosaymaps/current/.deployed-sha
cat /root/howtosaymaps/current/.verified-sha
bash /root/howtosaymaps/current/ops/health.sh https://howtosaymaps.com
```

Якщо артефакт протермінований, запустіть Actions → HowToSayMaps CI/CD → Run workflow на main.
Щоб призупинити майбутні оновлення: systemctl disable --now howtosaymaps-cd.timer.
Під час резервування backend ненадовго зупиняється. Контролюйте розмір каталогів backups
і releases та Docker-образів. Не видаляйте поточний і попередній релізи.
Зміни самого завантажувача застосовуються повторним запуском інсталятора на сервері.

### Щоденне обслуговування, моніторинг та сповіщення

- `bash ops/enable-ops.sh` — встановлює та вмикає systemd-таймери `howtosaymaps-maintenance.timer` (щодня о 03:15 UTC) і `howtosaymaps-monitor.timer` (кожні 10 хвилин) та одразу перевіряє моніторинг.
- `bash ops/maintenance.sh` — створює узгоджену копію (`ops/backup.sh`), одразу перевіряє її в ізольованій MongoDB (`ops/restore-check.sh`), за наявності `~/howtosaymaps/.offsite-backup-cmd` (або `OFFSITE_BACKUP_CMD`) передає архів у зовнішнє сховище, залишає останні `KEEP_BACKUPS=14` копій і `KEEP_RELEASES=3` релізів (завжди зберігаючи `current`) та очищає старі Docker-образи (> 7 днів).
- `bash ops/monitor.sh https://howtosaymaps.com` — перевіряє `ops/health.sh` і строк дії TLS-сертифіката (мінімум `MIN_TLS_DAYS=14` днів).
- Щоб отримувати сповіщення про збої `pull-release.py` або `monitor.sh`, запишіть URL вебхука в `~/howtosaymaps/.alert-webhook` (права `0600`) або змінну `ALERT_WEBHOOK_URL`.
