import { createFileRoute, Link } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BUILDINGS, ROOMS, heatmapPrior } from "@/lib/rooms";

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [{ title: "Facilities dashboard — Ashesi Free Rooms" }] }),
  component: Dashboard,
});

function Dashboard() {
  const weekday = 3;
  const hours = [8, 10, 12, 14, 16, 18, 20];
  const hourly = hours.map((hour) => {
    let free = 0, taken = 0;
    ROOMS.forEach((room) => { const c = heatmapPrior(room, weekday, hour); free += c.free; taken += c.taken; });
    return { hour: `${hour}:00`, free, taken, utilisation: Math.round(taken / (free + taken) * 100) };
  });
  const buildings = BUILDINGS.map((building) => {
    const rooms = ROOMS.filter((r) => r.building === building.id);
    let free = 0, taken = 0;
    rooms.forEach((room) => { const c = heatmapPrior(room, weekday, 14); free += c.free; taken += c.taken; });
    const unused = Math.round(free / (free + taken) * 100);
    return { name: building.name, utilisation: 100 - unused, unused };
  });
  const peak = [...hourly].sort((a, b) => b.utilisation - a.utilisation)[0];
  const mostUnusedBuilding = [...buildings].sort((a, b) => b.unused - a.unused)[0];
  const highDemand = ROOMS.map((room) => ({ room, taken: heatmapPrior(room, weekday, 14).taken })).sort((a, b) => b.taken - a.taken).slice(0, 3);

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16">
      <header className="flex items-center justify-between gap-3 py-5">
        <div className="flex items-center gap-3">
          <div className="ashesi-emblem grid h-12 w-12 place-items-center rounded-2xl text-sm font-black">AU</div>
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Facilities · Ashesi University</p><h1 className="text-2xl font-black">Utilisation dashboard</h1></div>
        </div>
        <Link to="/" className="min-h-11 rounded-xl border border-border bg-card px-4 py-3 text-sm font-bold shadow-sm">← Back to rooms</Link>
      </header>
      <p className="mb-5 rounded-2xl border border-primary/15 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">Sample aggregate data for demo planning. Counters are by room, weekday and hour — no individual reports are stored.</p>

      <section className="grid gap-3 sm:grid-cols-3"><Metric label="Peak exam-week hour" value={`${peak?.hour ?? "—"}`} detail={`${peak?.utilisation ?? 0}% utilisation`}/><Metric label="Highest reported demand" value={highDemand[0]?.room.name ?? "—"} detail={`${highDemand[0]?.taken ?? 0} taken observations`}/><Metric label="Most unused capacity" value={mostUnusedBuilding?.name ?? "—"} detail={`~${mostUnusedBuilding?.unused ?? 0}% unused at 14:00`}/></section>

      <section className="mt-5 rounded-2xl border border-border bg-card p-4 shadow-sm"><h2 className="mb-4 font-bold">Utilisation by hour</h2><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={hourly} accessibilityLayer><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="hour"/><YAxis/><Tooltip/><Legend/><Bar dataKey="utilisation" name="Utilisation %" fill="oklch(0.43 0.17 20)" radius={[6,6,0,0]}/></BarChart></ResponsiveContainer></div></section>

      <section className="mt-5 grid gap-5 md:grid-cols-2"><div className="rounded-2xl border border-border bg-card p-4"><h2 className="mb-4 font-bold">Building utilisation</h2><div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={buildings} layout="vertical" accessibilityLayer><CartesianGrid strokeDasharray="3 3"/><XAxis type="number" domain={[0,100]}/><YAxis type="category" dataKey="name" width={105}/><Tooltip/><Bar dataKey="utilisation" name="Utilisation %" fill="oklch(0.84 0.145 83)" radius={[0,6,6,0]}/></BarChart></ResponsiveContainer></div></div>
      <div className="rounded-2xl border border-border bg-card p-4"><h2 className="mb-3 font-bold">Demand watchlist</h2><ul className="space-y-3">{highDemand.map(({room,taken})=><li key={room.id} className="rounded-xl bg-muted p-3"><p className="font-semibold">{room.name}</p><p className="text-sm text-muted-foreground">High taken count at 14:00 · {taken} aggregate observations</p></li>)}</ul></div></section>

      <section className="mt-5 rounded-2xl border border-border bg-card p-4"><h2 className="font-bold">Timetabled, usually empty</h2><p className="mt-2 text-sm text-muted-foreground">Sample finding: seminar and lab rooms with low 14:00 taken counts may have timetable blocks but little observed demand. These findings require review by facilities staff before acting.</p></section>
    </main>
  );
}

function Metric({label,value,detail}:{label:string;value:string;detail:string}){return <article className="ashesi-card rounded-2xl border border-border bg-card p-4"><p className="text-xs font-bold uppercase text-primary">{label}</p><p className="mt-2 text-xl font-black">{value}</p><p className="mt-1 text-sm text-muted-foreground">{detail}</p></article>}
