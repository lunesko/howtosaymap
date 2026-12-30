# Як кажуть? / How to Say?

Жива звукова енциклопедія мов і діалектів: обери фразу, натисни на місто на карті та почуй голос носія.

## Стек MVP

- **Frontend:** HTML / CSS / Vanilla JS (`frontend/`), карта Leaflet + CARTO Dark Matter, запис через `MediaRecorder` (`audio/webm` / `audio/mp4`). Промо-лендинг доступний на `/promo.html`.
- **Backend:** Java 21 + Spring Boot 3 (`backend/`) — REST API `/api/phrases`, `/api/recordings`, `/api/audio/{filename}`, `/api/admin/recordings/...`.
- **Database:** MongoDB 7+ (`phrases`, `recordings` з геоіндексом `2dsphere`).
- **Storage:** локальне сховище `LocalAudioStorageService` (`./uploads/incoming/`) за інтерфейсом `AudioStorageService`.

## Швидкий запуск (Docker Compose)

```bash
docker compose up -d --build
```

- Фронтенд + API: `http://localhost`
- Промо-сторінка: `http://localhost/promo.html`
- Модерація запису (приклад):

```bash
curl -X PATCH http://localhost/api/admin/recordings/<ID> \
  -H "X-Admin-Token: changeme-dev-token" \
  -H "Content-Type: application/json" \
  -d '{"status":"approved"}'
```
