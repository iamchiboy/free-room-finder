import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BUILDINGS,
  ROOMS,
  STATUS_ORDER,
  checkRateLimit,
  computeConfidence,
  computeStatus,
  filterRooms,
  heatmapPrior,
  makeReport,
  nextRoomFreeTime,
  rankRooms,
  type Feature,
  type Room,
  type RoomType,
  type Status,
} from "@/lib/rooms";
import { useReports, type Sync } from "@/hooks/use-reports";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ashesi Free Rooms — find a free room" },
      { name: "description", content: "Trusted campus room availability during exam week · Berekuso." },
    ],
  }),
  component: Index,
});

const LABEL: Record<Status, string> = {
  free: "Free",
  likely: "Likely free",
  unknown: "Unconfirmed",
  taken: "Taken",
  class: "In class",
  closed: "Closed",
};
const MARK: Record<Status, string> = {
  free: "●",
  likely: "◐",
  unknown: "?",
  taken: "■",
  class: "▲",
  closed: "✕",
};
const STATUS_CLASS: Record<Status, string> = {
  free: "border-st-free text-st-free bg-st-free/10",
  likely: "border-st-likely text-st-likely bg-st-likely/10",
  unknown: "border-st-unknown text-st-unknown bg-st-unknown/10",
  taken: "border-st-taken text-st-taken bg-st-taken/10",
  class: "border-st-class text-st-class bg-st-class/10",
  closed: "border-st-closed text-st-closed bg-st-closed/10",
};
const TYPE_LABEL: Record<RoomType, string> = { study: "Study", lab: "Lab", seminar: "Classroom" };
const FEAT: Record<Feature, string> = { power: "Power", pcs: "Computers", board: "Whiteboard" };
const SYNC: Record<Sync, string> = {
  connecting: "Connecting",
  live: "Live",
  local: "This device only",
  unreachable: "Can't reach shared data",
};
const DURATIONS = [
  { m: 30, l: "30 min" },
  { m: 60, l: "1 h" },
  { m: 90, l: "1.5 h" },
  { m: 120, l: "2 h" },
];
type Claim = { roomId: string; until: number };

const memoryStore: Record<string, string> = {};
function safeGet(key: string): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(key) : memoryStore[key] ?? null;
  } catch {
    return memoryStore[key] ?? null;
  }
}
function safeSet(key: string, value: string) {
  memoryStore[key] = value;
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
  } catch {
    // In-memory fallback already updated
  }
}

function loadQRCode(): Promise<void> {
  return new Promise((resolve, reject) => {
    if ((window as any).QRCode) return resolve();
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("QR library unavailable"));
    document.head.appendChild(s);
  });
}

function getHash() {
  return typeof window !== "undefined" ? window.location.hash : "";
}

function formatDayTime(ms: number) {
  return new Date(ms).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" });
}

function Index() {
  const { reports, sync, submit } = useReports();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const [dark, setDark] = useState(() => {
    const saved = safeGet("fr-theme");
    if (saved === "dark") return true;
    if (saved === "light") return false;
    return Boolean(typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  });
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    safeSet("fr-theme", dark ? "dark" : "light");
  }, [dark]);

  const [updates, setUpdates] = useState<number>(() => {
    const n = Number(safeGet("fr-updates") || "0");
    return Number.isFinite(n) && n > 0 ? n : 0;
  });

  const [bld, setBld] = useState("all");
  const [type, setType] = useState<"all" | RoomType>("all");
  const [feats, setFeats] = useState<Feature[]>([]);
  const [minSeats, setMinSeats] = useState(0);
  const [hideTakenClosed, setHideTakenClosed] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [durByRoom, setDurByRoom] = useState<Record<string, number>>({});

  const [claim, setClaim] = useState<Claim | null>(() => {
    try {
      const x = JSON.parse(safeGet("fr-claim") || "null");
      return x && typeof x.roomId === "string" && typeof x.until === "number" && x.until > Date.now() ? x : null;
    } catch {
      return null;
    }
  });
  const [toast, setToast] = useState<string | null>(null);
  const [finder, setFinder] = useState(false);
  const [people, setPeople] = useState(1);
  const [duration, setDuration] = useState(60);
  const [need, setNeed] = useState<Feature[]>([]);
  const [preferred, setPreferred] = useState("all");
  const [notifyRoom, setNotifyRoom] = useState("all");
  const [sensor, setSensor] = useState(false);
  const [qrSheet, setQrSheet] = useState(() => getHash() === "#qr-sheet");
  const [hashRoom, setHashRoom] = useState<string | null>(() => getHash().match(/^#room-[a-z0-9-]+$/)?.[0].slice(6) || null);
  const qrRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const fn = () => {
      const h = getHash();
      setHashRoom(h.match(/^#room-[a-z0-9-]+$/)?.[0].slice(6) || null);
      setQrSheet(h === "#qr-sheet");
    };
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!qrSheet) return;
    let cancelled = false;
    loadQRCode()
      .then(() => {
        if (cancelled || !qrRef.current) return;
        qrRef.current.querySelectorAll("[data-qr]").forEach((el: Element) => {
          el.innerHTML = "";
          new (window as any).QRCode(el, {
            text: `${location.origin}${location.pathname}#room-${el.getAttribute("data-qr")}`,
            width: 120,
            height: 120,
            correctLevel: (window as any).QRCode.CorrectLevel.M,
          });
        });
      })
      .catch(() => setToast("QR library unavailable"));
    return () => {
      cancelled = true;
    };
  }, [qrSheet]);

  const all = useMemo(
    () =>
      ROOMS.map((room) => {
        const building = BUILDINGS.find((b) => b.id === room.building)!;
        const confidence = computeConfidence(room, building, reports[room.id] ?? [], now, sensor);
        const roomStatus = computeStatus(room, building, reports[room.id] ?? [], now, sensor);
        return { room, building, confidence, roomStatus };
      }),
    [reports, now, sensor],
  );

  const freeNowCount = all.filter((x) => x.confidence.status === "free" || x.confidence.status === "likely").length;
  const unconfirmedCount = all.filter((x) => x.confidence.status === "unknown").length;
  const takenOrClassCount = all.filter((x) => x.confidence.status === "taken" || x.confidence.status === "class").length;

  const shown = useMemo(
    () =>
      filterRooms(all, { building: bld, type, features: feats, minSeats, hideTakenAndClosed: hideTakenClosed }).sort(
        (a, b) => STATUS_ORDER.indexOf(a.confidence.status) - STATUS_ORDER.indexOf(b.confidence.status),
      ),
    [all, bld, type, feats, minSeats, hideTakenClosed],
  );

  const groups = useMemo(() => {
    const freeCountFor = (buildingId: string) =>
      all.filter(
        (x) => x.room.building === buildingId && (x.confidence.status === "free" || x.confidence.status === "likely"),
      ).length;
    return BUILDINGS.map((b) => ({
      b,
      freeCount: freeCountFor(b.id),
      items: shown.filter((x) => x.room.building === b.id),
    }))
      .filter((g) => g.items.length > 0)
      .sort((a, b) => b.freeCount - a.freeCount || a.b.name.localeCompare(b.b.name));
  }, [all, shown]);

  const saveClaim = (c: Claim | null) => {
    setClaim(c);
    safeSet("fr-claim", c ? JSON.stringify(c) : "null");
  };

  const report = async (roomId: string, kind: "using" | "empty" | "full", minutes = 60) => {
    const tapNow = Date.now();
    const key = `fr-rate-${roomId}`;
    const hourKey = "fr-rate-hour";
    let history: number[] = [];
    try {
      history = JSON.parse(safeGet(key) || "[]");
    } catch {
      history = [];
    }
    if (!Array.isArray(history)) history = [];
    let hourHistory: number[] = [];
    try {
      hourHistory = JSON.parse(safeGet(hourKey) || "[]");
    } catch {
      hourHistory = [];
    }
    if (!Array.isArray(hourHistory)) hourHistory = [];

    const check = checkRateLimit(history.concat(hourHistory), tapNow);
    if (!check.allowed) {
      setToast(`Please wait ${Math.ceil(check.retryAfter / 60_000)} minute(s)`);
      return false;
    }
    if (kind === "using" && claim && claim.until > tapNow && claim.roomId !== roomId) {
      setToast("You already have an active claim in another room");
      return false;
    }

    const rep = makeReport(kind, tapNow, minutes);
    setNow(tapNow);
    await submit(roomId, rep);
    if (kind === "using") saveClaim({ roomId, until: rep.until });
    else if (claim?.roomId === roomId) saveClaim(null);

    safeSet(key, JSON.stringify([tapNow, ...history].slice(0, 10)));
    safeSet(hourKey, JSON.stringify([tapNow, ...hourHistory].slice(0, 10)));
    setUpdates((prev) => {
      const next = prev + 1;
      safeSet("fr-updates", String(next));
      return next;
    });

    setToast(kind === "using" ? `Marked in use for ${minutes} min` : kind === "empty" ? "Thanks — marked empty" : "Thanks — marked full");
    setOpen(null);
    return true;
  };

  const activeClaim = claim && claim.until > now ? claim : null;
  const nudge = Boolean(activeClaim && activeClaim.until - now <= 5 * 60_000 && activeClaim.until > now);
  const claimedRoom = activeClaim ? ROOMS.find((r) => r.id === activeClaim.roomId) : null;

  const matches = useMemo(
    () => rankRooms({ people, durationMinutes: duration, features: need, building: preferred }, reports, now, sensor).slice(0, 3),
    [people, duration, need, preferred, reports, now, sensor],
  );

  const previousStatuses = useRef<Record<string, Status>>({});
  useEffect(() => {
    if (notifyRoom === "off") return;
    const freed = all.filter(({ room, confidence }) => {
      const was = previousStatuses.current[room.id];
      const isFree = confidence.status === "free" || confidence.status === "likely";
      const matchesRoom = notifyRoom === "all" || notifyRoom === room.id;
      return matchesRoom && isFree && !!was && was !== confidence.status && (was === "taken" || was === "class" || was === "unknown");
    });
    all.forEach(({ room, confidence }) => {
      previousStatuses.current[room.id] = confidence.status;
    });
    if (freed[0]) setToast(`${freed[0].room.name} is free now`);
  }, [all, notifyRoom]);

  const showRoomInList = (roomId: string) => {
    setFinder(false);
    setBld("all");
    setType("all");
    setFeats([]);
    setMinSeats(0);
    setHideTakenClosed(false);
    setOpen(roomId);
    setTimeout(() => {
      document.getElementById(`room-card-${roomId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  if (qrSheet) {
    return (
      <QRSheet
        onClose={() => {
          location.hash = "";
          setQrSheet(false);
        }}
        qrRef={qrRef}
      />
    );
  }
  if (hashRoom) {
    const room = ROOMS.find((r) => r.id === hashRoom);
    if (room) {
      return (
        <QRCheckIn
          room={room}
          onReport={async (kind) => {
            const ok = await report(room.id, kind, kind === "using" ? 60 : 20);
            if (ok) {
              location.hash = "";
              setHashRoom(null);
            }
          }}
          onClose={() => {
            location.hash = "";
            setHashRoom(null);
          }}
        />
      );
    }
  }

  return (
    <div className="mx-auto max-w-[760px] px-4 pb-24">
      {nudge && claimedRoom && (
        <section role="alert" className="mt-3 rounded-2xl border-2 border-primary bg-primary/10 p-4">
          <p className="font-bold">Still in {claimedRoom.name}?</p>
          <p className="text-xs text-muted-foreground">Your check-in ends in under 5 minutes.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              className="min-h-12 rounded-xl bg-primary px-3 font-bold text-primary-foreground"
              onClick={() => report(claimedRoom.id, "using", 30)}
            >
              Yes, 30 more min
            </button>
            <button
              className="min-h-12 rounded-xl border border-border bg-card px-3 font-bold"
              onClick={() => report(claimedRoom.id, "empty", 20)}
            >
              I'm leaving
            </button>
          </div>
        </section>
      )}

      {activeClaim && claimedRoom && !nudge && (
        <section className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-3">
          <div>
            <p className="text-xs font-bold uppercase text-muted-foreground">My room</p>
            <p className="font-semibold">
              {claimedRoom.name} · until {new Date(activeClaim.until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
          <button
            className="min-h-11 shrink-0 rounded-xl border border-border bg-card px-4 font-bold"
            onClick={() => report(claimedRoom.id, "empty", 20)}
          >
            I've left
          </button>
        </section>
      )}

      <header className="flex flex-wrap items-center justify-between gap-3 py-5">
        <div className="flex items-center gap-3">
          <div className="ashesi-emblem grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-accent/50 text-lg font-black" aria-label="Ashesi University">
            AU
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">Ashesi University</p>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">Free Rooms</h1>
            <p className="text-xs text-muted-foreground">
              {formatDayTime(now)} · Exam week · {updates} {updates === 1 ? "update" : "updates"} made
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            aria-label="Toggle dark mode"
            className="min-h-11 min-w-11 rounded-full border border-border bg-card px-3 text-sm font-semibold shadow-sm"
            onClick={() => setDark((v) => !v)}
          >
            {dark ? "☀" : "☾"}
          </button>
          <span className="flex min-h-11 items-center rounded-full border border-border bg-card px-3 text-xs font-medium shadow-sm">
            <span className="mr-1.5 h-2 w-2 rounded-full bg-st-free" /> {SYNC[sync]}
          </span>
        </div>
      </header>

      <section className="ashesi-hero rounded-[28px] bg-primary p-5 text-primary-foreground shadow-lg sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full border border-primary-foreground/25 bg-primary-foreground/12 px-3 py-1.5 text-xs font-bold tracking-wide">
            Exam week · Berekuso campus
          </span>
          <span className="rounded-full bg-accent px-3 py-1.5 text-xs font-black text-accent-foreground">
            LIVE CAMPUS STATUS
          </span>
        </div>
        <div className="mt-5 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-sm font-semibold opacity-90">Rooms likely free right now</p>
            <p className="mt-1 text-6xl font-black leading-none tracking-tight sm:text-7xl">{freeNowCount}</p>
            <p className="mt-3 text-xs opacity-90">
              {unconfirmedCount} unconfirmed · {takenOrClassCount} taken or in class
            </p>
          </div>
          <button
            className="min-h-14 rounded-2xl bg-accent px-6 py-3 text-sm font-black text-accent-foreground shadow-md transition-transform hover:-translate-y-0.5"
            onClick={() => setFinder(true)}
          >
            Find me a room →
          </button>
        </div>
        <p className="mt-5 border-t border-primary-foreground/20 pt-4 text-xs font-medium opacity-90">
          “At Ashesi, trust and integrity guide every report.”
        </p>
      </section>

      <nav className="mt-5 flex gap-2 overflow-x-auto pb-1" aria-label="Buildings">
        {[{ id: "all", name: "All" }, ...BUILDINGS].map((b) => {
          const count = all.filter(
            (x) => (b.id === "all" || x.room.building === b.id) && (x.confidence.status === "free" || x.confidence.status === "likely"),
          ).length;
          return (
            <button key={b.id} className={pill(bld === b.id)} onClick={() => setBld(b.id)}>
              {b.name} <b>{count}</b>
            </button>
          );
        })}
      </nav>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select
          aria-label="Room type"
          className={pill(type !== "all")}
          value={type}
          onChange={(e) => setType(e.target.value as typeof type)}
        >
          <option value="all">All types</option>
          <option value="study">Study rooms</option>
          <option value="lab">Labs</option>
          <option value="seminar">Classrooms / seminars</option>
        </select>

        <select
          aria-label="Minimum seats"
          className={pill(minSeats > 0)}
          value={minSeats}
          onChange={(e) => setMinSeats(Number(e.target.value))}
        >
          <option value={0}>Any seats</option>
          <option value={2}>2+ seats</option>
          <option value={6}>6+ seats</option>
          <option value={12}>12+ seats</option>
          <option value={20}>20+ seats</option>
        </select>

        {(["power", "pcs", "board"] as Feature[]).map((f) => (
          <button
            key={f}
            className={pill(feats.includes(f))}
            onClick={() => setFeats((v) => (v.includes(f) ? v.filter((x) => x !== f) : [...v, f]))}
          >
            {FEAT[f]}
          </button>
        ))}

        <button
          aria-pressed={hideTakenClosed}
          className={pill(hideTakenClosed)}
          onClick={() => setHideTakenClosed((v) => !v)}
        >
          Hide taken &amp; closed
        </button>
      </div>

      <main className="mt-5 space-y-6">
        {groups.length === 0 ? (
          <section className="rounded-2xl border border-border bg-card p-6 text-center">
            <p className="font-bold">No rooms match these filters right now</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try showing taken or closed rooms, or clearing a feature filter.
            </p>
            <button
              className="mt-4 min-h-11 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground"
              onClick={() => {
                setBld("all");
                setType("all");
                setFeats([]);
                setMinSeats(0);
                setHideTakenClosed(false);
              }}
            >
              Reset filters
            </button>
          </section>
        ) : (
          groups.map(({ b, freeCount, items }) => (
            <section key={b.id}>
              <h2 className="mb-2 text-sm font-bold uppercase text-muted-foreground">
                {b.name} · {freeCount} free
              </h2>
              <ul className="space-y-2">
                {items.map(({ room, confidence, roomStatus }) => {
                  const isOpen = open === room.id;
                  const selectedDuration = durByRoom[room.id] ?? 60;
                  const isMyClaim = activeClaim?.roomId === room.id;

                  return (
                    <li
                      id={`room-card-${room.id}`}
                      key={room.id}
                      className="ashesi-card overflow-hidden rounded-2xl border border-border bg-card"
                    >
                      <button
                        aria-expanded={isOpen}
                        className="block w-full p-4 text-left"
                        onClick={() => setOpen((v) => (v === room.id ? null : room.id))}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold">{room.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {room.floor === 0 ? "Ground" : `Floor ${room.floor}`} · {TYPE_LABEL[room.type]} · {room.seats} seats ·{" "}
                              {room.features.map((f) => FEAT[f]).join(", ")}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold ${STATUS_CLASS[confidence.status]}`}
                          >
                            {MARK[confidence.status]} {LABEL[confidence.status]}
                          </span>
                        </div>

                        <p className="mt-2 text-sm font-medium">{roomStatus.line}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{confidence.evidenceText}</p>

                        <div className="mt-3">
                          <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                            <span>Free confidence</span>
                            <b>{confidence.score}%</b>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-muted">
                            <div className="h-full bg-primary transition-all" style={{ width: `${confidence.score}%` }} />
                          </div>
                        </div>

                        {confidence.sources.length > 0 && (
                          <p className="mt-1.5 text-[11px] text-muted-foreground">
                            Sources:{" "}
                            {[...new Set(confidence.sources.map((s) => (s.source === "sensor" ? "simulated sensor" : s.source)))].join(
                              " · ",
                            )}
                          </p>
                        )}
                        <div className="mt-2 flex h-1.5 gap-0.5" title="Sample hourly history">
                          {[8, 10, 12, 14, 16, 18, 20].map((hour) => {
                            const c = heatmapPrior(room, new Date(now).getDay(), hour);
                            const pct = c.free / (c.free + c.taken);
                            return <span key={hour} className="flex-1 rounded-sm bg-primary" style={{ opacity: 0.15 + pct * 0.85 }} />;
                          })}
                        </div>
                      </button>

                      {isOpen && (
                        <div className="border-t border-border bg-muted/40 p-4">
                          <p className="text-xs font-bold uppercase text-muted-foreground">Update room status</p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {DURATIONS.map((d) => (
                              <button
                                key={d.m}
                                className={pill(selectedDuration === d.m)}
                                onClick={() => setDurByRoom((prev) => ({ ...prev, [room.id]: d.m }))}
                              >
                                {d.l}
                              </button>
                            ))}
                          </div>
                          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <button
                              className="min-h-12 rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground"
                              onClick={() => report(room.id, "using", selectedDuration)}
                            >
                              I'm using it ({DURATIONS.find((d) => d.m === selectedDuration)?.l ?? "1 h"})
                            </button>
                            <button
                              className="min-h-12 rounded-xl border-2 border-st-free bg-card px-3 text-sm font-bold"
                              onClick={() => report(room.id, "empty", 20)}
                            >
                              {isMyClaim ? "I just left (empty)" : "It's empty"}
                            </button>
                            <button
                              className="min-h-12 rounded-xl border-2 border-st-taken bg-card px-3 text-sm font-bold"
                              onClick={() => report(room.id, "full", 20)}
                            >
                              It's full
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </main>

      <section className="mt-6 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-bold">Tell me when a room frees up</p>
            <p className="text-xs text-muted-foreground">Alerts only work while this page is open.</p>
          </div>
          <select className={pill(false)} value={notifyRoom} onChange={(e) => setNotifyRoom(e.target.value)}>
            <option value="off">Off</option>
            <option value="all">Any room</option>
            {ROOMS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="mt-3 flex items-center justify-between rounded-2xl border border-border bg-card p-4">
        <div>
          <p className="font-bold">Simulated sensor</p>
          <p className="text-xs text-muted-foreground">Demo a door/wifi occupancy source.</p>
        </div>
        <button className={pill(sensor)} aria-pressed={sensor} onClick={() => setSensor((v) => !v)}>
          {sensor ? "On" : "Off"}
        </button>
      </section>

      <footer className="mt-8 space-y-4 border-t border-border pt-5 text-xs text-muted-foreground">
        <div>
          <p className="mb-2 font-bold text-foreground">Status legend</p>
          <div className="flex flex-wrap gap-2">
            {STATUS_ORDER.map((s) => (
              <span key={s} className={`rounded-full border px-2.5 py-1 font-semibold ${STATUS_CLASS[s]}`}>
                {MARK[s]} {LABEL[s]}
              </span>
            ))}
          </div>
        </div>
        <div>
          <p className="font-bold text-foreground">How status is decided</p>
          <p className="mt-1">
            1. Live anonymous student reports take priority and expire automatically (20 min for empty/full, up to 3 h for in-use).
            2. With no fresh report, labs and classrooms fall back to the timetable; study rooms honestly say Unconfirmed.
          </p>
        </div>
        <div className="flex flex-wrap gap-4">
          <button
            onClick={() => {
              location.hash = "qr-sheet";
              setQrSheet(true);
            }}
            className="min-h-11 font-bold text-foreground underline"
          >
            Printable QR sheet
          </button>
          <Link to="/dashboard" className="flex min-h-11 items-center font-bold text-foreground underline">
            Facilities dashboard
          </Link>
        </div>
        <p>
          Sample data notice: buildings, rooms, and timetable slots in <code>src/lib/rooms.ts</code> are clearly labelled sample
          data—not real Ashesi room numbers. Reports are anonymous, expire automatically, and do not guarantee occupancy.
        </p>
      </footer>

      {finder && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Find me a room"
        >
          <div className="max-h-[90vh] w-full max-w-[600px] overflow-y-auto rounded-t-3xl bg-card p-5 shadow-xl sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black">Find me a room</h2>
              <button
                className="min-h-11 rounded-full border border-border px-4 text-sm font-bold"
                onClick={() => setFinder(false)}
              >
                Close
              </button>
            </div>
            <div className="mt-4 space-y-4">
              <Choice
                label="How many people?"
                values={[
                  { v: 1, l: "Just me" },
                  { v: 4, l: "2–4" },
                  { v: 8, l: "5–8" },
                  { v: 9, l: "9+" },
                ]}
                selected={people}
                on={setPeople}
              />
              <Choice
                label="For how long?"
                values={[
                  { v: 30, l: "30 min" },
                  { v: 60, l: "1 hour" },
                  { v: 120, l: "2 hours" },
                  { v: 180, l: "3 hours+" },
                ]}
                selected={duration}
                on={setDuration}
              />
              <div>
                <p className="mb-2 text-sm font-semibold">What do you need?</p>
                <div className="flex flex-wrap gap-2">
                  {(["power", "pcs", "board"] as Feature[]).map((f) => (
                    <button
                      key={f}
                      className={`${pill(need.includes(f))} min-h-12`}
                      onClick={() => setNeed((v) => (v.includes(f) ? v.filter((x) => x !== f) : [...v, f]))}
                    >
                      {FEAT[f]}
                    </button>
                  ))}
                </div>
              </div>
              <label className="block text-sm font-semibold">
                Where?
                <select
                  className="mt-2 min-h-12 w-full rounded-xl border border-border bg-background px-3"
                  value={preferred}
                  onChange={(e) => setPreferred(e.target.value)}
                >
                  <option value="all">Anywhere on campus</option>
                  {BUILDINGS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-2 pt-2">
                {matches.length === 0 ? (
                  <div className="rounded-2xl border border-border bg-muted/40 p-4 text-center">
                    <p className="font-bold">No rooms match all of those right now</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Try a shorter duration, fewer required features, or searching anywhere on campus.
                    </p>
                  </div>
                ) : (
                  matches.map((m, i) => (
                    <article key={m.room.id} className="rounded-2xl border border-border p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold uppercase text-primary">
                            {i === 0 ? "Best match" : i === 1 ? "Alternative 1" : "Alternative 2"}
                          </p>
                          <p className="font-bold">{m.room.name}</p>
                          <p className="text-xs text-muted-foreground">{m.building.name}</p>
                        </div>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-xs font-bold ${STATUS_CLASS[m.confidence.status]}`}
                        >
                          {MARK[m.confidence.status]} {LABEL[m.confidence.status]}
                        </span>
                      </div>
                      <p className="mt-2 text-sm">
                        Free until {new Date(m.freeUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{m.reasons.join(" · ")}</p>
                      <button
                        className="mt-3 min-h-11 w-full rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground"
                        onClick={() => showRoomInList(m.room.id)}
                      >
                        Show this room
                      </button>
                    </article>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-sm rounded-xl bg-foreground px-4 py-3 text-center text-sm font-bold text-background shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

function pill(on: boolean) {
  return `min-h-11 shrink-0 rounded-full border px-3 text-sm font-medium ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"
    }`;
}

function Choice({
  label,
  values,
  selected,
  on,
}: {
  label: string;
  values: { v: number; l: string }[];
  selected: number;
  on: (v: number) => void;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">{label}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {values.map((x) => (
          <button key={x.v} className={`${pill(selected === x.v)} !min-h-12 !w-full`} onClick={() => on(x.v)}>
            {x.l}
          </button>
        ))}
      </div>
    </div>
  );
}

function QRCheckIn({
  room,
  onReport,
  onClose,
}: {
  room: Room;
  onReport: (kind: "using" | "empty" | "full") => void;
  onClose: () => void;
}) {
  return (
    <main className="fixed inset-0 z-50 overflow-auto bg-background p-5">
      <div className="mx-auto max-w-md">
        <button className="min-h-11 text-sm font-bold" onClick={onClose}>
          ← Back to all rooms
        </button>
        <p className="mt-6 text-xs font-bold uppercase text-primary">Ashesi Free Rooms · QR check-in</p>
        <h1 className="mt-1 text-3xl font-black">{room.name}</h1>
        <p className="mt-2 text-muted-foreground">Tap once. No account, no name — built on the Honour Code.</p>
        <div className="mt-8 grid gap-3">
          <button className="min-h-20 rounded-2xl bg-primary text-xl font-black text-primary-foreground" onClick={() => onReport("using")}>
            I'm here (1 h)
          </button>
          <button className="min-h-20 rounded-2xl border-2 border-st-free text-xl font-black" onClick={() => onReport("empty")}>
            It's empty
          </button>
          <button className="min-h-20 rounded-2xl border-2 border-st-taken text-xl font-black" onClick={() => onReport("full")}>
            It's full
          </button>
        </div>
      </div>
    </main>
  );
}

function QRSheet({ onClose, qrRef }: { onClose: () => void; qrRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <main ref={qrRef} className="min-h-screen bg-white p-6 text-black">
      <div className="mb-6 flex justify-between print:hidden">
        <button className="min-h-11 font-bold" onClick={onClose}>
          ← Back
        </button>
        <button className="min-h-11 rounded-xl border px-4 py-2 font-bold" onClick={() => window.print()}>
          Print
        </button>
      </div>
      <h1 className="text-2xl font-black">Ashesi Free Rooms — QR check-in sheet</h1>
      <p className="mb-6 text-sm">Sample campus rooms. Stick on doors so students can report current availability.</p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {ROOMS.map((r) => (
          <section key={r.id} className="break-inside-avoid rounded-xl border border-gray-300 p-3 text-center">
            <p className="mb-2 text-sm font-bold">{r.name}</p>
            <div data-qr={r.id} className="mx-auto flex min-h-[120px] w-[120px] justify-center" />
            <p className="mt-2 text-xs">#room-{r.id}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
