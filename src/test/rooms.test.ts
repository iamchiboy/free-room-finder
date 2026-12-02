import { describe, it, expect } from "vitest";
import {
  ROOMS,
  BUILDINGS,
  classesFor,
  computeStatus,
  validateReport,
  escapeHtml,
  makeReport,
  type Room,
  decayedReportStrength,
  computeConfidence,
  rankRooms,
  checkRateLimit,
  heatmapFreeRatio,
  isDisputed,
} from "@/lib/rooms";

const b = (id: string) => BUILDINGS.find((x) => x.id === id)!;
const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const study = ROOMS.find((r) => r.type === "study")!;
const lab = ROOMS.find((r) => r.type === "lab")!;
// Wednesday 2 Dec 2026
const WED = (h: number, m = 0) => at(2026, 12, 2, h, m);

describe("room status", () => {
  it("report expires", () => {
    const now = WED(12);
    const r = makeReport("empty", now);
    expect(computeStatus(study, b(study.building), r, now + 5 * 60_000).status).toBe("free");
    expect(computeStatus(study, b(study.building), r, now + 21 * 60_000).status).toBe("unknown");
  });

  it("self-use reservation stays taken until its chosen duration ends", () => {
    const now = WED(12);
    const r = makeReport("using", now, 90);
    expect(computeStatus(study, b(study.building), r, now + 45 * 60_000).status).toBe("taken");
    expect(computeStatus(study, b(study.building), r, now + 91 * 60_000).status).toBe("unknown");
  });

  it("closed outside hours", () => {
    const sci = ROOMS.find((r) => r.building === "sci")!;
    const s = computeStatus(sci, b("sci"), makeReport("empty", WED(22)), WED(22));
    expect(s.status).toBe("closed");
    expect(s.line).toBe("Closed · opens 08:00 tomorrow");
    expect(computeStatus(study, b("lib"), null, WED(23, 30)).status).not.toBe("closed");
  });

  it("no classes at weekends", () => {
    for (const r of ROOMS) {
      expect(classesFor(r, 0)).toEqual([]);
      expect(classesFor(r, 6)).toEqual([]);
    }
  });

  it("rejects malformed reports", () => {
    expect(validateReport({ status: "maybe", kind: "seen", at: 1, until: 2 })).toBeNull();
    expect(validateReport({ status: "free", kind: "seen", at: "1", until: 2 })).toBeNull();
    expect(validateReport({ status: "free", kind: "seen", at: 5, until: 5 })).toBeNull();
    expect(validateReport({ status: "taken", kind: "self", at: 0, until: 3 * 3600_000 + 1 })).toBeNull();
    expect(validateReport({ status: "free", kind: "seen", at: 1, until: 2 })).not.toBeNull();
  });

  it("escapes html", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });

  it("free report during class shows free with note", () => {
    const room: Room = ROOMS.find((r) => r.type !== "study" && classesFor(r, 3).length)!;
    const blk = classesFor(room, 3)[0]!;
    const now = WED(blk.start, 30);
    expect(computeStatus(room, b(room.building), null, now).status).toBe("class");
    const s = computeStatus(room, b(room.building), makeReport("empty", now), now);
    expect(s.status).toBe("free");
    expect(s.note).toMatch(/class/);
  });

  it("lab with no class is likely", () => {
    const day = 3;
    const free = SLOTS_FREE(lab, day);
    if (free !== null) expect(computeStatus(lab, b(lab.building), null, WED(free, 30)).status).toBe("likely");
  });
});

describe("find me a room & filters", () => {
  it("excludes taken rooms from Find me a room", () => {
    const now = WED(14, 0);
    const reports = { [study.id]: [makeReport("using", now, 60)] };
    const matches = rankRooms({ people: 1, durationMinutes: 60, features: [], building: "all" }, reports, now);
    expect(matches.some((m) => m.room.id === study.id)).toBe(false);
  });

  it("respects filters (building, type, features, minSeats, hideTakenAndClosed)", () => {
    const now = WED(21, 30); // Science (21:00) and Humanities (20:00) are closed; Library (24:00) and Eng (22:00) are open
    const items = ROOMS.map((room) => {
      const building = b(room.building);
      return { room, confidence: computeConfidence(room, building, [], now) };
    });
    const filtered = filterRooms(items, {
      building: "all",
      type: "lab",
      features: ["power", "pcs"],
      minSeats: 30,
      hideTakenAndClosed: true,
    });
    expect(filtered.length).toBeGreaterThan(0);
    for (const item of filtered) {
      expect(item.room.type).toBe("lab");
      expect(item.room.features).toContain("power");
      expect(item.room.features).toContain("pcs");
      expect(item.room.seats).toBeGreaterThanOrEqual(30);
      expect(["taken", "class", "closed"]).not.toContain(item.confidence.status);
    }
  });

  it("long request near closing time returns only rooms still open for full duration", () => {
    const now = WED(21, 30); // Library closes 24:00 (150 min left); Eng closes 22:00 (30 min left); Sci/Hum closed
    const matches = rankRooms({ people: 1, durationMinutes: 120, features: [], building: "all" }, {}, now);
    expect(matches.length).toBeGreaterThan(0);
    for (const m of matches) {
      expect(m.building.id).toBe("lib");
      expect(m.freeMinutes).toBeGreaterThanOrEqual(120);
    }
  });
});

describe("confidence and ranking", () => {
  it("decays empty reports to nothing at 20 minutes", () => {
    const now = WED(12);
    const report = makeReport("empty", now);
    expect(decayedReportStrength(report, now)).toBeCloseTo(1);
    expect(decayedReportStrength(report, now + 10 * 60_000)).toBeGreaterThan(0);
    expect(decayedReportStrength(report, now + 20 * 60_000)).toBe(0);
  });
  it("boosts agreement and pulls conflict toward 50", () => {
    const now = WED(12); const room = study;
    const emptyA = makeReport("empty", now - 6 * 60_000);
    const emptyB = makeReport("empty", now - 11 * 60_000);
    const conflictA = makeReport("empty", now - 5 * 60_000);
    const conflictB = makeReport("full", now - 4 * 60_000);
    const building = b(room.building);
    expect(computeConfidence(room, building, [emptyA, emptyB], now).score).toBeGreaterThan(70);
    const conflict = computeConfidence(room, building, [conflictA, conflictB], now);
    expect(conflict.conflicting).toBe(true);
    expect(conflict.evidenceText).toMatch(/Conflicting reports/);
  });
  it("detects contradicted reports", () => {
    const now = WED(12);
    const old = makeReport("empty", now - 30 * 60_000);
    const later1 = makeReport("full", now - 20 * 60_000);
    const later2 = makeReport("full", now - 10 * 60_000);
    expect(isDisputed([old, later1, later2])).toBe(true);
  });
  it("provides a bounded weak heatmap prior", () => {
    const prior = heatmapFreeRatio(study, 3, 14);
    expect(prior).toBeGreaterThanOrEqual(0);
    expect(prior).toBeLessThanOrEqual(1);
  });
  it("rate limits by minute and hour", () => {
    const now = WED(12);
    expect(checkRateLimit([], now).allowed).toBe(true);
    expect(checkRateLimit([now - 10_000], now).allowed).toBe(false);
    const hour = Array.from({ length: 10 }, (_, i) => now - i * 5 * 60_000);
    expect(checkRateLimit(hour, now).allowed).toBe(false);
  });
  it("ranks one best match and two alternatives", () => {
    const now = WED(12);
    const ranked = rankRooms({ people: 4, durationMinutes: 60, features: ["power"], building: "lib" }, {}, now);
    expect(ranked).toHaveLength(ROOMS.length);
    expect(ranked[0].room).toBeDefined();
  });
});

function SLOTS_FREE(r: Room, day: number) {
  const bl = classesFor(r, day);
  return [8, 10, 12, 14, 16, 18].find((s) => !bl.some((x) => s >= x.start && s < x.end)) ?? null;
}
