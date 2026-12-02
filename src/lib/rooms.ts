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

// ======================== TRUSTED SCORING LAYER ===============================
export interface Evidence { source: "reports" | "timetable" | "history" | "sensor"; signal: "free" | "taken" | "neutral"; strength: number; at: number }
export interface ConfidenceResult {
  score: number;
  status: Status;
  evidenceText: string;
  conflicting: boolean;
  sources: Evidence[];
  disputed: boolean;
}
export interface HeatmapCounts { free: number; taken: number }

export function reportList(x: unknown): Report[] {
  if (!Array.isArray(x)) return [];
  return x.map(validateReport).filter((r): r is Report => r !== null).sort((a, b) => b.at - a.at).slice(0, 5);
}

export function decayedReportStrength(report: Report, now: number): number {
  const age = Math.max(0, now - report.at);
  if (age >= SEEN_MS) return 0;
  const remaining = report.status === "free" ? 1 : report.until > now ? 1 : 1 - age / SEEN_MS;
  return Math.max(0, remaining * (1 - age / SEEN_MS));
}

export function isDisputed(reports: Report[]): boolean {
  const ordered = [...reports].sort((a, b) => a.at - b.at);
  for (let i = 0; i < ordered.length; i++) {
    const later = ordered.slice(i + 1).filter((r) => r.at - ordered[i].at <= 15 * 60_000);
    if (later.length >= 2 && later.every((r) => r.status !== ordered[i].status)) return true;
  }
  return false;
}

export function heatmapPrior(room: Room, weekday: number, hour: number): HeatmapCounts {
  let seed = 0;
  for (const c of `${room.id}|${weekday}|${hour}`) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const free = 15 + (seed % 58);
  const taken = 12 + ((seed >>> 8) % 48);
  if (room.type === "study") return { free: free + 15, taken };
  if (hour >= 12 && hour < 16) return { free, taken: taken + 18 };
  return { free, taken };
}

export function heatmapFreeRatio(room: Room, weekday: number, hour: number): number {
  const c = heatmapPrior(room, weekday, hour);
  return c.free + c.taken ? c.free / (c.free + c.taken) : 0.5;
}

export function getEvidence(room: Room, now: number, reports: Report[], simulatedSensor = false): Evidence[] {
  const evidence: Evidence[] = [];
  const d = new Date(now);
  const active = reports.filter((r) => r.status === "free" ? r.until > now : r.until > now).slice(0, 5);
  for (const r of active) {
    const strength = decayedReportStrength(r, now);
    if (strength > 0) evidence.push({ source: "reports", signal: r.status === "free" ? "free" : "taken", strength, at: r.at });
  }
  const block = classesFor(room, d.getDay()).find((b) => {
    const h = d.getHours() + d.getMinutes() / 60;
    return h >= b.start && h < b.end;
  });
  evidence.push({ source: "timetable", signal: block ? "taken" : "free", strength: block ? 0.75 : 0.28, at: now });
  const ratio = heatmapFreeRatio(room, d.getDay(), d.getHours());
  evidence.push({ source: "history", signal: ratio >= 0.5 ? "free" : "taken", strength: 0.12, at: now });
  if (simulatedSensor) {
    const occupants = 1 + ((Math.floor(now / 300000) + room.id.length) % 5);
    evidence.push({ source: "sensor", signal: occupants >= 4 ? "taken" : "free", strength: 0.42, at: now });
  }
  return evidence;
}

export function computeConfidence(room: Room, building: Building, reports: Report[] | Report | null | undefined, now: number, simulatedSensor = false): ConfidenceResult {
  const d = new Date(now);
  const h = d.getHours() + d.getMinutes() / 60;
  if (h < building.open || h >= building.close) {
    return { score: 0, status: "closed", evidenceText: "Building closed", conflicting: false, sources: [], disputed: false };
  }
  const list = Array.isArray(reports) ? reportList(reports) : reports ? reportList([reports]) : [];
  const active = list.filter((r) => r.status === "free" ? r.until > now : r.until > now);
  const disputed = isDisputed(list);
  const usable = disputed ? active.filter((r) => r.status === (active[0]?.status ?? r.status)) : active;
  const evidence = getEvidence(room, now, usable, simulatedSensor);
  let score = 50;
  const sources = evidence.map((e) => ({ ...e }));

  const recentReports = usable.filter((r) => now - r.at <= 15 * 60_000);
  const agreeing = recentReports.filter((r) => r.status === recentReports[0]?.status);
  const conflicting = recentReports.some((r) => r.status !== recentReports[0]?.status);
  if (recentReports.length) {
    let freeSignal = 0;
    for (const r of recentReports) {
      const strength = decayedReportStrength(r, now);
      const push = r.status === "free" ? 42 : -42;
      freeSignal += push * strength;
    }
    score += freeSignal / Math.max(1, recentReports.length);
    if (agreeing.length >= 2) score += agreeing[0].status === "free" ? 10 : -10;
  }
  if (conflicting) score = 50;

  for (const e of evidence.filter((e) => e.source !== "reports")) {
    if (e.signal === "free") score += e.strength * (e.source === "timetable" ? 28 : e.source === "sensor" ? 38 : 10);
    if (e.signal === "taken") score -= e.strength * (e.source === "timetable" ? 38 : e.source === "sensor" ? 38 : 10);
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  const cur = classesFor(room, d.getDay()).find((b) => h >= b.start && h < b.end);
  let status: Status;
  if (cur && !recentReports.some((r) => r.status === "free" && decayedReportStrength(r, now) > 0.2)) status = "class";
  else if (score >= 82) status = "free";
  else if (score >= 62) status = "likely";
  else if (score >= 42) status = "unknown";
  else status = "taken";

  let evidenceText = "No recent student report";
  if (recentReports.length) {
    const freeCount = recentReports.filter((r) => r.status === "free").length;
    const takenCount = recentReports.length - freeCount;
    if (conflicting) evidenceText = "Conflicting reports";
    else if (freeCount) evidenceText = `${freeCount} student${freeCount === 1 ? "" : "s"} say empty (${recentReports.filter((r) => r.status === "free").map((r) => ago(now, r.at)).join("; ")})`;
    else evidenceText = `${takenCount} student${takenCount === 1 ? "" : "s"} say full (${recentReports.filter((r) => r.status === "taken").map((r) => ago(now, r.at)).join("; ")})`;
  }
  if (disputed) evidenceText += " · disputed report ignored";
  if (cur) evidenceText += ` · class until ${hhmm(cur.end)}`;
  if (simulatedSensor) evidenceText += " · simulated sensor contributing";
  return { score, status, evidenceText, conflicting, sources, disputed };
}

export function computeStatus(room: Room, building: Building, report: Report[] | Report | null | undefined, now: number, sensor = false): RoomStatus {
  const c = computeConfidence(room, building, report, now, sensor);
  if (c.status === "closed") return { status: "closed", line: `Closed · opens ${hhmm(building.open)}${new Date(now).getHours() >= building.close ? " tomorrow" : ""}` };
  const d = new Date(now); const h = d.getHours() + d.getMinutes() / 60;
  const nextFree = nextRoomFreeTime(room, building, now);
  const line = c.status === "taken" || c.status === "class"
    ? `Likely free around ${clock(nextFree)}`
    : `Free until ${clock(nextFree)}`;
  return { status: c.status, line, note: c.evidenceText };
}

export function nextRoomFreeTime(room: Room, building: Building, now: number): number {
  const d = new Date(now); const h = d.getHours() + d.getMinutes() / 60;
  const blocks = classesFor(room, d.getDay());
  const current = blocks.find((b) => h >= b.start && h < b.end);
  if (current) return new Date(now).setHours(Math.floor(current.end), Math.round((current.end % 1) * 60), 0, 0);
  const next = blocks.find((b) => b.start >= h);
  if (next) return new Date(now).setHours(Math.floor(next.start), Math.round((next.start % 1) * 60), 0, 0);
  return new Date(now).setHours(Math.floor(building.close), 0, 0, 0);
}

export interface RoomPreferences { people: number; durationMinutes: number; features: Feature[]; building: string }
export function rankRooms(preferences: RoomPreferences, reports: Record<string, Report[]>, now: number, sensor = false) {
  return ROOMS.map((room) => {
    const building = BUILDINGS.find((b) => b.id === room.building)!;
    const confidence = computeConfidence(room, building, reports[room.id] ?? [], now, sensor);
    const freeUntil = nextRoomFreeTime(room, building, now);
    const freeMinutes = Math.max(0, (freeUntil - now) / 60000);
    const featureMatches = preferences.features.filter((f) => room.features.includes(f)).length;
    const seatPenalty = room.seats < preferences.people ? 100 : room.seats > preferences.people * 3 ? (room.seats - preferences.people * 3) * 2 : 0;
    const proximity = !preferences.building || preferences.building === room.building ? 12 : 0;
    const durationBonus = freeMinutes >= preferences.durationMinutes ? 20 : -Math.min(40, (preferences.durationMinutes - freeMinutes) / 5);
    const featureBonus = featureMatches * 18;
    const score = confidence.score + durationBonus + featureBonus - seatPenalty + proximity;
    const reasons = [
      `${confidence.score}% confidence`,
      freeMinutes >= preferences.durationMinutes ? `free for at least ${preferences.durationMinutes} min` : `free for about ${Math.round(freeMinutes)} min`,
      `${room.seats} seats`,
      featureMatches === preferences.features.length ? "has all requested features" : `${featureMatches}/${preferences.features.length} features matched`,
    ];
    return { room, confidence, freeUntil, score, reasons };
  }).sort((a, b) => b.score - a.score);
}

export function checkRateLimit(history: number[], now: number): { allowed: boolean; retryAfter: number } {
  const recent = history.filter((t) => now - t < 60 * 60_000);
  const minute = recent.filter((t) => now - t < 60_000);
  if (minute.length >= 1) return { allowed: false, retryAfter: 60_000 - (now - minute[0]) };
  if (recent.length >= 10) return { allowed: false, retryAfter: 60 * 60_000 - (now - recent[0]) };
  return { allowed: true, retryAfter: 0 };
}
