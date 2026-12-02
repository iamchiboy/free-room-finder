# Free Rooms

Mobile-first app showing which study rooms, labs and seminar rooms are free right now, from live anonymous student reports with a class-timetable fallback.

## Run
`bun install && bun run dev`, open http://localhost:8080. Tests: `bunx vitest run`.

## Swap in real rooms and timetable
Everything lives in the **CONFIG** section at the top of `src/lib/rooms.ts`:
- `BUILDINGS` — id, name, opening hours (`open`/`close` in hours; `24` = midnight).
- `ROOMS` — id, building, name, floor, type (`study` | `lab` | `seminar`), seats, features.
- `classesFor(room, weekday)` — returns class blocks `{start, end}` in hours. Replace the sample hash generator with a lookup into your real timetable feed. Study rooms should return `[]`.

Status rules (`computeStatus`), report validation (`validateReport`) and `escapeHtml` are pure functions, tested in `src/test/rooms.test.ts`.

## Backend
Shared data uses Lovable Cloud (Postgres + Realtime). One row per room in `room_reports` (`room_id, status, kind, at, until`, ms timestamps), with database checks for valid statuses and a 3-hour max duration. The app reads the table once, subscribes to changes, and writes only on a button tap (serialised per room). If the backend is unavailable it keeps reports in memory and shows "This device only"; with no data after 10 s it shows "Can't reach shared data".

## Hackathon features

- **Confidence score:** report decay, agreement/conflict handling, timetable evidence, weak sample history and optional simulated sensor evidence merge into a 0–100 probability.
- **Still using it?:** local claims persist safely, show a five-minute check-in banner and support a one-tap “I've left.”
- **Find me a room:** ranks the single best room plus two alternatives against seats, features, duration, probability and building proximity.
- **Free until:** cards show the next timetable class or building closing time.
- **QR:** `#room-lib-s101` style links open a full-screen check-in; `#qr-sheet` creates a printable sheet. QR code loading is CDN-only and activated for the sheet.
- **Notifications:** in-page/toast notice when a selected room or any room becomes free while the page stays open.
- **Dashboard:** accessible Recharts view for hourly and building utilisation, sample peak hours and demand watchlist.
- **Evidence adapter:** `getEvidence(room, now, reports, sensorEnabled)` returns `{source, signal, strength, at}` evidence. The simulated sensor demonstrates pluggable sensors.

## Honest limitations and roadmap

1. Reports are anonymous and can be inaccurate or malicious; add signed/identity-backed moderation for production.
2. Page-open notifications are not push notifications.
3. Campus rooms, timetable and history are clearly labelled sample data.
4. Sensor values are simulated until wifi access-point or door-sensor adapters are connected.
5. Shared report history has backend constraints in the existing one-row-per-room schema. Production should migrate to a short append-only report subcollection or aggregate document and server-side validation.
6. Next: real timetable feed, server-side rate limiting, dispute evidence, aggregate Redis/Postgres counters, push notifications with opt-in consent, and study-buddy tags.

See `DEMO.md` for a 90-second demo script.
