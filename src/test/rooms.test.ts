import { describe, it, expect } from "vitest";
import { ROOMS, BUILDINGS, classesFor, computeStatus, validateReport, escapeHtml, makeReport, type Room } from "@/lib/rooms";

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
  it("closed outside hours", () => {
    const sci = ROOMS.find((r) => r.building === "sci")!;
    const s = computeStatus(sci, b("sci"), makeReport("empty", WED(22)), WED(22));
    expect(s.status).toBe("closed");
    expect(s.line).toBe("Closed · opens 08:00 tomorrow");
    expect(computeStatus(study, b("lib"), null, WED(23, 30)).status).not.toBe("closed");
  });
  it("no classes at weekends", () => {
    for (const r of ROOMS) { expect(classesFor(r, 0)).toEqual([]); expect(classesFor(r, 6)).toEqual([]); }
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
    const day = 3; const free = SLOTS_FREE(lab, day);
    if (free !== null) expect(computeStatus(lab, b(lab.building), null, WED(free, 30)).status).toBe("likely");
  });
});
function SLOTS_FREE(r: Room, day: number) {
  const bl = classesFor(r, day);
  return [8, 10, 12, 14, 16, 18].find((s) => !bl.some((x) => s >= x.start && s < x.end)) ?? null;
}
