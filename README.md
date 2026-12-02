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

## 60-second demo script
1. **Problem (10 s):** "It's exam week. You walk three floors and every room is taken. Free Rooms tells you where to go before you walk."
2. **Live demo (25 s):** Phone A and phone B both open the app — big number shows rooms free now. On phone A tap *Quiet Room G1 → It's empty*. Phone B updates instantly: "Reported empty just now". On phone B tap *Group Pod G2 → I'm using it, 1 h*; phone A shows "In use until …".
3. **Trust (15 s):** "Every status shows its source. Reports expire on their own — empty/full after 20 minutes, 'using it' after the time you picked — so stale data disappears. With no report, labs and seminar rooms fall back to the timetable as 'Likely free'; study rooms honestly say 'Unconfirmed'. We never claim free without evidence."
4. **Roadmap (10 s):** wifi-based occupancy counts, the real university timetable feed, and "free until" alerts.
