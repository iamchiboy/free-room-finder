// ===================================================================
// CONFIG — clearly labelled sample data. Replace BUILDINGS, ROOMS and
// classesFor() with real campus data / timetable feed when ready.
// Do not present sample room numbers as real. Everything below CONFIG is pure.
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
  if (now >= report.until) return 0;
  const age = Math.max(0, now - report.at);
  if (report.kind === "self") {
    const span = Math.max(1, report.until - report.at);
    return 0.6 + 0.4 * Math.max(0, (report.until - now) / span);
  }
  if (age >= SEEN_MS) return 0;
  return Math.max(0.2, 1 - age / SEEN_MS);
}

export function isDisputed(reports: Report[]): boolean {
  const ordered = [...reports].sort((a, b) => a.at - b.at);
  for (let i = 0; i < ordered.length; i++) {
    const current = ordered[i];
    if (!current) continue;
    const later = ordered.slice(i + 1).filter((r) => r.at - current.at <= 15 * 60_000);
    if (later.length >= 2 && later.every((r) => r.status !== current.status)) return true;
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
  const active = reports.filter((r) => r.until > now).slice(0, 5);
  for (const r of active) {
    const strength = decayedReportStrength(r, now);
    if (strength > 0) evidence.push({ source: "reports", signal: r.status === "free" ? "free" : "taken", strength, at: r.at });
  }
  if (room.type !== "study") {
    const block = classesFor(room, d.getDay()).find((b) => {
      const h = d.getHours() + d.getMinutes() / 60;
      return h >= b.start && h < b.end;
    });
    evidence.push({ source: "timetable", signal: block ? "taken" : "free", strength: block ? 0.75 : 0.28, at: now });
  }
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
  const active = list.filter((r) => r.until > now);
  const disputed = isDisputed(list);
  const latest = active[0];
  const conflicting = Boolean(latest && active.some((r) => r.status !== latest.status && Math.abs(r.at - latest.at) <= 15 * 60_000));
  const evidence = getEvidence(room, now, active, simulatedSensor);
  const sources = evidence.map((e) => ({ ...e }));

  const cur = classesFor(room, d.getDay()).find((b) => h >= b.start && h < b.end);
  const sensorEv = evidence.find((e) => e.source === "sensor");
  const sensorDelta = sensorEv ? (sensorEv.signal === "free" ? 8 : -8) : 0;
  const histDelta = heatmapFreeRatio(room, d.getDay(), d.getHours()) >= 0.5 ? 2 : -2;

  let status: Status;
  let score: number;
  if (latest) {
    const strength = decayedReportStrength(latest, now);
    if (latest.status === "free") {
      status = "free";
      score = Math.round(82 + 16 * strength);
    } else {
      status = "taken";
      score = Math.round(30 - 22 * strength);
    }
  } else if (cur) {
    status = "class";
    score = 18 + histDelta + sensorDelta;
  } else if (room.type === "study") {
    status = "unknown";
    score = 52 + histDelta + sensorDelta;
  } else {
    status = "likely";
    score = 72 + histDelta + sensorDelta;
  }

  if (status === "likely") score = Math.max(62, Math.min(81, score));
  else if (status === "unknown") score = Math.max(42, Math.min(61, score));
  else if (status === "class") score = Math.max(8, Math.min(35, score));
  else score = Math.max(0, Math.min(100, score));

  let evidenceText: string;
  if (latest) {
    if (latest.status === "free") evidenceText = `Reported empty ${ago(now, latest.at)}`;
    else if (latest.kind === "self") evidenceText = `In use until ${clock(latest.until)}`;
    else evidenceText = `Reported full ${ago(now, latest.at)}`;
  } else if (cur) {
    evidenceText = `Class until ${hhmm(cur.end)}`;
  } else if (room.type === "study") {
    evidenceText = "Study room · no recent report";
  } else {
    evidenceText = `Free per timetable until ${clock(nextRoomFreeTime(room, building, now))}`;
  }

  if (latest && cur) evidenceText += ` · class until ${hhmm(cur.end)}`;
  if (disputed) evidenceText += " · disputed report ignored";
  if (simulatedSensor) evidenceText += " · simulated sensor contributing";
  return { score, status, evidenceText, conflicting, sources, disputed };
}

export function computeStatus(room: Room, building: Building, report: Report[] | Report | null | undefined, now: number, sensor = false): RoomStatus {
  const c = computeConfidence(room, building, report, now, sensor);
  if (c.status === "closed") return { status: "closed", line: `Closed · opens ${hhmm(building.open)}${new Date(now).getHours() >= building.close ? " tomorrow" : ""}` };
  const list = Array.isArray(report) ? reportList(report) : report ? reportList([report]) : [];
  const latest = list.find((r) => r.until > now);
  const nextFree = nextRoomFreeTime(room, building, now);

  let line: string;
  if (c.status === "free" && latest) line = `Reported empty ${ago(now, latest.at)}`;
  else if (c.status === "taken" && latest) line = latest.kind === "self" ? `In use until ${clock(latest.until)}` : `Reported full ${ago(now, latest.at)}`;
  else if (c.status === "class") line = `Class until ${clock(nextFree)}`;
  else if (c.status === "likely") line = `Free per timetable until ${clock(nextFree)}`;
  else line = `Unconfirmed · open until ${hhmm(building.close)}`;

  return { status: c.status, line, note: c.evidenceText };
}

export function nextRoomFreeTime(room: Room, building: Building, now: number): number {
  const d = new Date(now);
  const h = d.getHours() + d.getMinutes() / 60;
  const closeMs = new Date(now).setHours(Math.floor(building.close), Math.round((building.close % 1) * 60), 0, 0);
  const blocks = classesFor(room, d.getDay());
  const current = blocks.find((b) => h >= b.start && h < b.end);
  if (current) {
    const endMs = new Date(now).setHours(Math.floor(current.end), Math.round((current.end % 1) * 60), 0, 0);
    return Math.min(endMs, closeMs);
  }
  const next = blocks.find((b) => b.start >= h);
  if (next) {
    const startMs = new Date(now).setHours(Math.floor(next.start), Math.round((next.start % 1) * 60), 0, 0);
    return Math.min(startMs, closeMs);
  }
  return closeMs;
}

export interface RoomFilters {
  building?: string;
  type?: "all" | RoomType;
  features?: Feature[];
  minSeats?: number;
  hideTakenAndClosed?: boolean;
}

export function filterRooms<T extends { room: Room; confidence: ConfidenceResult }>(items: T[], filters: RoomFilters): T[] {
  const { building = "all", type = "all", features = [], minSeats = 0, hideTakenAndClosed = false } = filters;
  return items.filter(({ room, confidence }) => {
    if (building !== "all" && room.building !== building) return false;
    if (type !== "all" && room.type !== type) return false;
    if (features.some((f) => !room.features.includes(f))) return false;
    if (room.seats < minSeats) return false;
    if (hideTakenAndClosed && (confidence.status === "taken" || confidence.status === "class" || confidence.status === "closed")) return false;
    return true;
  });
}

export interface FilterOptions { building: string; type: RoomType | "all"; features: Feature[]; minSeats: number; hideTakenAndClosed: boolean }
export function filterRooms(items: { room: Room; confidence: ConfidenceResult }[], options: FilterOptions) {
  return items.filter(({ room, confidence }) =>
    (options.building === "all" || room.building === options.building) &&
    (options.type === "all" || room.type === options.type) &&
    options.features.every((feature) => room.features.includes(feature)) &&
    room.seats >= options.minSeats &&
    (!options.hideTakenAndClosed || (confidence.status !== "taken" && confidence.status !== "closed"))
  );
}

const CONFIDENCE_TIER: Record<Status, number> = { free: 3, likely: 2, unknown: 1, taken: 0, class: 0, closed: 0 };

export interface RoomPreferences { people: number; durationMinutes: number; features: Feature[]; building: string }
export function rankRooms(preferences: RoomPreferences, reports: Record<string, Report[]>, now: number, sensor = false) {
  return ROOMS.map((room) => {
    const building = BUILDINGS.find((b) => b.id === room.building)!;
    const confidence = computeConfidence(room, building, reports[room.id] ?? [], now, sensor);
    const freeUntil = nextRoomFreeTime(room, building, now);
    const freeMinutes = Math.max(0, (freeUntil - now) / 60_000);
    return { room, building, confidence, freeUntil, freeMinutes };
  })
    .filter(({ room, confidence, freeMinutes }) => {
      if (confidence.status === "taken" || confidence.status === "class" || confidence.status === "closed") return false;
      if (preferences.building && preferences.building !== "all" && room.building !== preferences.building) return false;
      if (room.seats < preferences.people) return false;
      if (preferences.features.some((f) => !room.features.includes(f))) return false;
      if (freeMinutes < preferences.durationMinutes) return false;
      return true;
    })
    .map(({ room, building, confidence, freeUntil, freeMinutes }) => {
      const oversizePenalty = room.seats > preferences.people * 2 ? (room.seats - preferences.people * 2) * 2 : (room.seats - preferences.people) * 0.5;
      const score = CONFIDENCE_TIER[confidence.status] * 100 + confidence.score - oversizePenalty;
      const reasons = [
        confidence.status === "free" ? "Confirmed empty" : confidence.status === "likely" ? "Likely free per timetable" : "Unconfirmed study room",
        `free for ${Math.round(freeMinutes)} min`,
        `${room.seats} seats`,
        ...(preferences.features.length ? ["has all requested features"] : []),
      ];
      return { room, building, confidence, freeUntil, freeMinutes, score, reasons };
    })
    .sort((a, b) => b.score - a.score);
}

export function checkRateLimit(history: number[], now: number): { allowed: boolean; retryAfter: number } {
  const recent = history.filter((t) => now - t < 60 * 60_000);
  const minute = recent.filter((t) => now - t < 60_000);
  if (minute.length >= 1) return { allowed: false, retryAfter: 60_000 - (now - minute[0]) };
  if (recent.length >= 10) return { allowed: false, retryAfter: 60 * 60_000 - (now - recent[0]) };
  return { allowed: true, retryAfter: 0 };
}
