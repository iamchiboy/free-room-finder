import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { BUILDINGS, ROOMS, STATUS_ORDER, computeStatus, makeReport, type Feature, type RoomType, type Status } from "@/lib/rooms";
import { useReports, type Sync } from "@/hooks/use-reports";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Free Rooms — find a free study room now" }, { name: "description", content: "Live, student-reported free study rooms, labs and seminar rooms on campus." }] }),
  component: Index,
});

const LABEL: Record<Status, string> = { free: "Free", likely: "Likely free", unknown: "Unconfirmed", taken: "Taken", class: "In class", closed: "Closed" };
const MARK: Record<Status, string> = { free: "●", likely: "◐", unknown: "?", taken: "■", class: "▲", closed: "✕" };
const COLOR: Record<Status, string> = { free: "text-st-free border-st-free", likely: "text-st-likely border-st-likely", unknown: "text-st-unknown border-st-unknown", taken: "text-st-taken border-st-taken", class: "text-st-class border-st-class", closed: "text-st-closed border-st-closed" };
const FEAT: Record<Feature, string> = { power: "Power", pcs: "Computers", board: "Whiteboard" };
const SYNC: Record<Sync, string> = { connecting: "Connecting", live: "Live", local: "This device only", unreachable: "Can't reach shared data" };
const DURS = [30, 60, 90, 120];

function Pill({ s }: { s: Status }) {
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${COLOR[s]}`}><span aria-hidden>{MARK[s]}</span>{LABEL[s]}</span>;
}

function Index() {
  const { reports, sync, submit } = useReports();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const [bld, setBld] = useState("all");
  const [type, setType] = useState<"all" | RoomType>("all");
  const [feats, setFeats] = useState<Feature[]>([]);
  const [minSeats, setMinSeats] = useState(0);
  const [hide, setHide] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [dur, setDur] = useState(60);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2500); return () => clearTimeout(t); }, [toast]);

  const all = useMemo(() => ROOMS.map((r) => ({ room: r, st: computeStatus(r, BUILDINGS.find((b) => b.id === r.building)!, reports[r.id], now) })), [reports, now]);
  const isFree = (s: Status) => s === "free" || s === "likely";
  const freeCount = all.filter((x) => isFree(x.st.status)).length;
  const unconf = all.filter((x) => x.st.status === "unknown").length;
  const busy = all.filter((x) => x.st.status === "taken" || x.st.status === "class").length;

  const shown = all.filter(({ room, st }) =>
    (bld === "all" || room.building === bld) && (type === "all" || room.type === type) &&
    feats.every((f) => room.features.includes(f)) && room.seats >= minSeats &&
    !(hide && (st.status === "taken" || st.status === "closed")));
  const groups = BUILDINGS.map((b) => ({ b, items: shown.filter((x) => x.room.building === b.id).sort((a, c) => STATUS_ORDER.indexOf(a.st.status) - STATUS_ORDER.indexOf(c.st.status)) }))
    .filter((g) => g.items.length)
    .sort((a, c) => c.items.filter((x) => isFree(x.st.status)).length - a.items.filter((x) => isFree(x.st.status)).length);

  const onClick = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (!el) return;
    const { act, id, v } = el.dataset;
    if (act === "toggle" && id) setOpen((o) => (o === id ? null : id));
    if (act === "dur" && v) setDur(Number(v));
    if ((act === "using" || act === "empty" || act === "full") && id) {
      const rep = makeReport(act, Date.now(), dur);
      setNow(Date.now());
      submit(id, rep).then((ok) => { if (!ok) setToast("Saved on this device only — couldn't share"); });
      setToast(act === "using" ? `Marked in use for ${dur} min` : act === "empty" ? "Thanks — marked empty for 20 min" : "Thanks — marked full for 20 min");
      setOpen(null);
    }
  };

  const d = new Date(now);
  const chip = (on: boolean) => `shrink-0 rounded-full border px-3 min-h-9 text-sm ${on ? "bg-foreground text-background border-foreground" : "bg-card border-border"}`;

  return (
    <div className="mx-auto max-w-[720px] px-4 pb-16" onClick={onClick}>
      <header className="flex items-center justify-between gap-2 py-4">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold tracking-tight">Free Rooms</h1>
          <p className="text-sm text-muted-foreground">{d.toLocaleDateString(undefined, { weekday: "long" })} · {d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>
        </div>
        <span className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium" aria-live="polite">
          <span aria-hidden className={sync === "live" ? "text-st-free" : sync === "unreachable" ? "text-st-taken" : "text-st-unknown"}>● </span>{SYNC[sync]}
        </span>
      </header>

      <section className="rounded-3xl bg-primary p-6 text-primary-foreground">
        <p className="text-sm font-medium opacity-90">Free right now</p>
        <p className="text-7xl font-black leading-none tracking-tighter">{freeCount}</p>
        <p className="mt-2 text-sm opacity-90">{unconf} unconfirmed · {busy} taken or in class</p>
      </section>

      <nav className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Buildings">
        {[{ id: "all", name: "All" }, ...BUILDINGS].map((b) => (
          <button key={b.id} className={chip(bld === b.id)} onClick={() => setBld(b.id)}>
            {b.name} <b>{all.filter((x) => (b.id === "all" || x.room.building === b.id) && isFree(x.st.status)).length}</b>
          </button>))}
      </nav>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select aria-label="Room type" className={chip(false)} value={type} onChange={(e) => setType(e.target.value as typeof type)}>
          <option value="all">All types</option><option value="study">Study rooms</option><option value="lab">Labs</option><option value="seminar">Seminar rooms</option>
        </select>
        {(Object.keys(FEAT) as Feature[]).map((f) => (
          <button key={f} aria-pressed={feats.includes(f)} className={chip(feats.includes(f))} onClick={() => setFeats((c) => (c.includes(f) ? c.filter((x) => x !== f) : [...c, f]))}>{FEAT[f]}</button>))}
        <select aria-label="Minimum seats" className={chip(false)} value={minSeats} onChange={(e) => setMinSeats(Number(e.target.value))}>
          {[0, 6, 10, 20, 30].map((n) => <option key={n} value={n}>{n ? `${n}+ seats` : "Any seats"}</option>)}
        </select>
        <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} className="size-4 accent-[var(--primary)]" />Hide taken & closed</label>
      </div>

      <main className="mt-5 space-y-6">
        {groups.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border p-8 text-center">
            <p className="font-semibold">No rooms match these filters</p>
            <p className="mt-1 text-sm text-muted-foreground">Try another building, fewer features, or turn off "Hide taken & closed".</p>
          </div>)}
        {groups.map(({ b, items }) => (
          <section key={b.id}>
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-muted-foreground">{b.name} · {items.filter((x) => isFree(x.st.status)).length} free</h2>
            <ul className="space-y-2">
              {items.map(({ room, st }) => (
                <li key={room.id} className="overflow-hidden rounded-2xl border border-border bg-card">
                  <button data-act="toggle" data-id={room.id} aria-expanded={open === room.id} className="block w-full p-4 text-left">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{room.name}</p>
                        <p className="text-xs text-muted-foreground">Floor {room.floor} · {room.type} · {room.seats} seats{room.features.length ? " · " + room.features.map((f) => FEAT[f]).join(", ") : ""}</p>
                      </div>
                      <Pill s={st.status} />
                    </div>
                    <p className="mt-2 text-sm">{st.line}</p>
                    {st.note && <p className="mt-1 text-xs text-muted-foreground">⚠ {st.note}</p>}
                  </button>
                  {open === room.id && st.status !== "closed" && (
                    <div className="border-t border-border bg-muted p-4">
                      <p className="mb-2 text-xs font-medium text-muted-foreground">If you're using it, for how long?</p>
                      <div className="mb-3 flex gap-2">
                        {DURS.map((m) => <button key={m} data-act="dur" data-v={m} aria-pressed={dur === m} className={chip(dur === m)}>{m < 60 ? `${m} min` : `${m / 60} h`}</button>)}
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <button data-act="using" data-id={room.id} className="min-h-11 rounded-xl bg-foreground text-sm font-semibold text-background">I'm using it</button>
                        <button data-act="empty" data-id={room.id} className="min-h-11 rounded-xl border-2 border-st-free bg-card text-sm font-semibold">It's empty</button>
                        <button data-act="full" data-id={room.id} className="min-h-11 rounded-xl border-2 border-st-taken bg-card text-sm font-semibold">It's full</button>
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">Reports are anonymous and expire on their own ("empty" and "full" after 20 min).</p>
                    </div>)}
                </li>))}
            </ul>
          </section>))}
      </main>

      <footer className="mt-10 space-y-4 border-t border-border pt-6 text-sm text-muted-foreground">
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">{STATUS_ORDER.map((s) => <li key={s}><Pill s={s} /></li>)}</ul>
        <p><b className="text-foreground">How status is decided:</b> a fresh student report always wins ("empty"/"full" last 20 min, "in use" for the chosen time). Without one, labs and seminar rooms fall back to the class timetable; study rooms have no timetable, so they stay unconfirmed. Outside opening hours everything is closed.</p>
        <p>Rooms and timetable are sample data, generated in one config section that a real timetable feed can replace.</p>
      </footer>

      {toast && <div role="status" className="fixed inset-x-4 bottom-4 mx-auto max-w-sm rounded-xl bg-foreground px-4 py-3 text-center text-sm font-medium text-background shadow-lg">{toast}</div>}
    </div>
  );
}
