// ===================================================================
// CONFIG — sample data. Replace BUILDINGS, ROOMS and classesFor() with
// the real campus data / timetable feed. Everything below CONFIG is pure.
// ===================================================================
export type RoomType = "study" | "lab" | "seminar";
export type Feature = "power" | "pcs" | "board";
export interface Building { id: string; name: string; open: number; close: number } // hours, close may be 24
export interface Room { id: string; building: string; name: string; floor: number; type: RoomType; seats: number; features: Feature[] }

export const BUILDINGS: Building[] = [
  { id: "lib", name: "Library", open: 8, close: 24 },
  { id: "sci", name: "Science Block", open: 8, close: 21 },
  { id: "eng", name: "Engineering Centre", open: 8, close: 22 },
  { id: "hum", name: "Humanities", open: 9, close: 20 },
];

export const ROOMS: Room[] = [
  { id: "lib-g1", building: "lib", name: "Quiet Room G1", floor: 0, type: "study", seats: 12, features: ["power"] },
  { id: "lib-g2", building: "lib", name: "Group Pod G2", floor: 0, type: "study", seats: 6, features: ["power", "board"] },
  { id: "lib-104", building: "lib", name: "Study Room 104", floor: 1, type: "study", seats: 8, features: ["power", "board"] },
  { id: "lib-110", building: "lib", name: "IT Suite 110", floor: 1, type: "lab", seats: 30, features: ["power", "pcs"] },
  { id: "lib-201", building: "lib", name: "Silent Hall 201", floor: 2, type: "study", seats: 40, features: ["power"] },
  { id: "lib-215", building: "lib", name: "Seminar 215", floor: 2, type: "seminar", seats: 18, features: ["board"] },
  { id: "sci-012", building: "sci", name: "Chem Lab 012", floor: 0, type: "lab", seats: 24, features: ["power"] },
  { id: "sci-101", building: "sci", name: "Computing Lab 101", floor: 1, type: "lab", seats: 36, features: ["power", "pcs"] },
  { id: "sci-105", building: "sci", name: "Seminar 105", floor: 1, type: "seminar", seats: 20, features: ["board"] },
  { id: "sci-210", building: "sci", name: "Study Nook 210", floor: 2, type: "study", seats: 6, features: ["power"] },
  { id: "sci-220", building: "sci", name: "Seminar 220", floor: 2, type: "seminar", seats: 16, features: ["power", "board"] },
  { id: "eng-g05", building: "eng", name: "Maker Lab G05", floor: 0, type: "lab", seats: 20, features: ["power", "board"] },
  { id: "eng-130", building: "eng", name: "CAD Lab 130", floor: 1, type: "lab", seats: 40, features: ["power", "pcs"] },
  { id: "eng-140", building: "eng", name: "Seminar 140", floor: 1, type: "seminar", seats: 24, features: ["board"] },
  { id: "eng-150", building: "eng", name: "Study Space 150", floor: 1, type: "study", seats: 30, features: ["power"] },
  { id: "eng-230", building: "eng", name: "Electronics Lab 230", floor: 2, type: "lab", seats: 28, features: ["power", "pcs", "board"] },
  { id: "eng-240", building: "eng", name: "Seminar 240", floor: 2, type: "seminar", seats: 12, features: ["power", "board"] },
  { id: "hum-g10", building: "hum", name: "Reading Room G10", floor: 0, type: "study", seats: 20, features: ["power"] },
  { id: "hum-101", building: "hum", name: "Seminar 101", floor: 1, type: "seminar", seats: 15, features: ["board"] },
  { id: "hum-102", building: "hum", name: "Seminar 102", floor: 1, type: "seminar", seats: 15, features: ["board", "power"] },
  { id: "hum-120", building: "hum", name: "Language Lab 120", floor: 1, type: "lab", seats: 25, features: ["pcs", "power"] },
  { id: "hum-205", building: "hum", name: "Study Room 205", floor: 2, type: "study", seats: 8, features: ["board"] },
];

const SLOTS = [8, 10, 12, 14, 16, 18];
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}
/** Sample timetable: merged class blocks (hours) for a room on a JS weekday (0=Sun). */
export function classesFor(room: Pick<Room, "id" | "type">, day: number): { start: number; end: number }[] {
  if (room.type === "study" || day === 0 || day === 6) return [];
  const p = room.type === "lab" ? 0.6 : 0.45;
  const out: { start: number; end: number }[] = [];
  for (const s of SLOTS) {
    if (hash(`${room.id}|${day}|${s}`) >= p) continue;
    const last = out[out.length - 1];
    if (last && last.end === s) last.end = s + 2; else out.push({ start: s, end: s + 2 });
  }
  return out;
}
// ======================== END CONFIG ===============================

export type Status = "free" | "likely" | "unknown" | "taken" | "class" | "closed";
export const STATUS_ORDER: Status[] = ["free", "likely", "unknown", "taken", "class", "closed"];
export interface Report { status: "free" | "taken"; kind: "self" | "seen"; at: number; until: number }
export const SEEN_MS = 20 * 60_000;
export const MAX_MS = 3 * 3600_000;

export function validateReport(x: unknown): Report | null {
  if (!x || typeof x !== "object") return null;
  const r = x as Record<string, unknown>;
  if (r["status"] !== "free" && r["status"] !== "taken") return null;
  if (r["kind"] !== "self" && r["kind"] !== "seen") return null;
  const at = r["at"], until = r["until"];
  if (typeof at !== "number" || typeof until !== "number" || !Number.isFinite(at) || !Number.isFinite(until)) return null;
  if (until <= at || until - at > MAX_MS) return null;
  return { status: r["status"], kind: r["kind"], at, until };
}

export function makeReport(type: "using" | "empty" | "full", now: number, durationMin = 60): Report {
  if (type === "using") return { status: "taken", kind: "self", at: now, until: now + durationMin * 60_000 };
  return { status: type === "empty" ? "free" : "taken", kind: "seen", at: now, until: now + SEEN_MS };
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const hhmm = (h: number) => `${String(Math.floor(h) % 24).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
const clock = (ms: number) => { const d = new Date(ms); return hhmm(d.getHours() + d.getMinutes() / 60); };
const ago = (now: number, at: number) => { const m = Math.max(0, Math.round((now - at) / 60_000)); return m < 1 ? "just now" : `${m} min ago`; };

export interface RoomStatus { status: Status; line: string; note?: string | undefined }

export function computeStatus(room: Room, building: Building, report: Report | null | undefined, now: number): RoomStatus {
  const d = new Date(now);
  const h = d.getHours() + d.getMinutes() / 60;
  if (h < building.open || h >= building.close) {
    return { status: "closed", line: `Closed · opens ${hhmm(building.open)}${h >= building.close ? " tomorrow" : ""}` };
  }
  const blocks = classesFor(room, d.getDay());
  const cur = blocks.find((b) => h >= b.start && h < b.end);
  const fresh = report && report.until > now ? report : null;
  if (fresh) {
    if (fresh.status === "free") return { status: "free", line: `Reported empty ${ago(now, fresh.at)}`, note: cur ? `Timetable lists a class until ${hhmm(cur.end)}` : undefined };
    return { status: "taken", line: fresh.kind === "self" ? `In use until ${clock(fresh.until)}` : `Seen full ${ago(now, fresh.at)}` };
  }
  if (cur) return { status: "class", line: `Class until ${hhmm(cur.end)}` };
  if (room.type === "study") return { status: "unknown", line: "No recent report · tap to tell others what you see" };
  const next = blocks.find((b) => b.start > h);
  return { status: "likely", line: `Free per timetable until ${hhmm(Math.min(next ? next.start : building.close, building.close))}` };
}
