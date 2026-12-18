# BUG-QA-02: Any Authenticated Employee Can Create Rooms (POST /api/rooms)

- **Severity:** High
- **Priority:** High
- **Status:** Open
- **Affected Endpoint:** `POST /api/rooms` (`web/modules/RoomAndScheduleModule/Logic/rooms.routes.js`)

## Steps to Reproduce
1. Authenticate as a standard Employee (`12345` / `111111`) to obtain an Employee JWT.
2. Send `POST https://aast-rooms.duckdns.org/api/rooms` with `Authorization: Bearer <employee_jwt>` and JSON body `{"id":"QA-999","name":"QA-999","capacity":30}`.

## Expected Result
HTTP `403 Forbidden` — only Admin should be allowed to create rooms.

## Actual Result
HTTP `201 Created` — the server created the room `QA-999` in MongoDB (cleaned up immediately afterward via `DELETE /api/rooms/QA-999`) because `POST /api/rooms` only checks `requireAuth` without `requireAdmin`.

## Recommendation
Add `requireAdmin` middleware to `POST /api/rooms`, `PATCH /api/rooms/:id`, and `DELETE /api/rooms/:id` in `rooms.routes.js`.
