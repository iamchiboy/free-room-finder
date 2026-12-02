# Free Rooms — 90-second demo

**0:00–0:12 — Problem**  “Exam week means walking from floor to floor hoping to find a seat. Free Rooms gives students a trustworthy, room-by-room view before they leave.”

**0:12–0:24 — QR check-in** Open a QR code with a phone. Show the three huge actions: “I'm here (1 h),” “It's empty,” and “It's full.”

**0:24–0:40 — Find me a room** Tap “Find me a room.” Choose 2–4 people, 1 hour, Power, and the Library. Point out the best match, two alternatives, free probability, requested time, and sample historical weak prior.

**0:40–0:52 — Second-phone live report** On a second phone, mark a room full or empty. Return to the first phone and show the confidence bar, evidence text, sources, and expiry.

**0:52–1:05 — Claim check-in** Claim a room for 1 hour. Show “My room,” advance to the last five minutes, and demonstrate both “Yes, 30 more min” and “I've left.”

**1:05–1:22 — Sensor and dashboard** Toggle the simulated occupancy sensor, explain its evidence adapter, then open the Facilities dashboard and show utilisation by hour and by building.

**1:22–1:30 — Close** “Student reports, timetable evidence, history and optional sensors merge into a probability. It is honest about what is sample data and works as a local-only app when the backend is unavailable.”

## Honest limitations

- Anonymous reports can be gamed; the app has device rate limits but no identity or server-side fraud prevention.
- Notifications are only in-page and toast alerts while this page remains open.
- The timetable and campus rooms are realistic sample data, not a real feed.
- The sensor adapter is a deterministic simulation, not a physical wifi access-point or door sensor.
- Remote shared report history is limited to the latest row because the existing schema has one document per room; agreement is enriched locally and by real-time snapshots.
- Historical counters are seeded sample data.
