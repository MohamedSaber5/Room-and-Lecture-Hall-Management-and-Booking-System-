# BUG-QA-01: Any Authenticated Employee Can Toggle System Settings (PATCH /api/settings/system)

- **Severity:** High
- **Priority:** High
- **Status:** Open
- **Affected Endpoint:** `PATCH /api/settings/system` (`web/modules/RoomAndScheduleModule/Logic/settings.routes.js`)

## Steps to Reproduce
1. Authenticate as a standard Employee (`POST /api/auth/login` with `employeeId: "12345"`, `password: "111111"`) to obtain a valid Employee JWT.
2. Send `PATCH https://aast-rooms.duckdns.org/api/settings/system` with `Authorization: Bearer <employee_jwt>` and JSON body `{"isRamadanMode": false}`.

## Expected Result
HTTP `403 Forbidden` — only Branch Manager or System Admin should be authorized to update global system settings (`isRamadanMode`).

## Actual Result
HTTP `200 OK` — the server accepted the request and updated system settings using an Employee token because the route only applies `requireAuth` without role authorization (`requireAdmin` / `requireManager`).

## Recommendation
Add role-based middleware (`requireManagerOrAdmin`) to `PATCH /api/settings/:id` in `settings.routes.js`.
