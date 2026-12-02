import { useCallback, useEffect, useRef, useState } from "react";
import { ROOMS, validateReport, type Report } from "@/lib/rooms";

export type Sync = "connecting" | "live" | "local" | "unreachable";
const ROOM_IDS = new Set(ROOMS.map((r) => r.id));
type Row = { room_id: unknown; status: unknown; kind: unknown; at: unknown; until: unknown };

function accept(map: Record<string, Report[]>, row: Row) {
  if (typeof row.room_id !== "string" || !ROOM_IDS.has(row.room_id)) return;
  const rep = validateReport({ status: row.status, kind: row.kind, at: Number(row.at), until: Number(row.until) });
  if (!rep) return;
  const cur = map[row.room_id] ?? [];
  if (!cur.some((r) => r.at === rep.at && r.status === rep.status)) {
    map[row.room_id] = [...cur, rep].sort((a, b) => b.at - a.at).slice(0, 5);
  }
}

export function useReports() {
  const [reports, setReports] = useState<Record<string, Report[]>>({});
  const [sync, setSync] = useState<Sync>("connecting");
  const clientRef = useRef<any>(null);
  const queues = useRef<Record<string, Promise<unknown>>>({});

  useEffect(() => {
    let cancelled = false;
    let channel: any;
    let gotData = false;
    const timer = setTimeout(() => { if (!gotData && !cancelled) setSync("unreachable"); }, 10_000);
    (async () => {
      try {
        if (!import.meta.env["VITE_SUPABASE_URL"]) throw new Error("no backend");
        const { supabase } = await import("@/integrations/supabase/client");
        if (cancelled) return;
        clientRef.current = supabase;
        const { data, error } = await supabase.from("room_reports").select("*");
        if (error) throw error;
        if (cancelled) return;
        gotData = true;
        setSync("live");
        setReports((cur) => { const m = { ...cur }; (data ?? []).forEach((r) => accept(m, r as Row)); return m; });
        channel = supabase
          .channel(`room-reports-${Math.random().toString(36).slice(2)}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "room_reports" }, (p: { new: unknown }) => {
            const row = p.new as Row;
            if (row) setReports((cur) => { const m = { ...cur }; accept(m, row); return m; });
          })
          .subscribe((st: string) => { if (!cancelled && (st === "CHANNEL_ERROR" || st === "TIMED_OUT")) setSync("unreachable"); else if (st === "SUBSCRIBED") setSync("live"); });
      } catch {
        if (!cancelled) { clearTimeout(timer); clientRef.current = null; setSync("local"); }
      }
    })();
    return () => { cancelled = true; clearTimeout(timer); if (channel && clientRef.current) clientRef.current.removeChannel(channel); };
  }, []);

  // Called only from user actions. Optimistic, then serialised write per room.
  const submit = useCallback((roomId: string, rep: Report) => {
    if (!ROOM_IDS.has(roomId) || !validateReport(rep)) return Promise.resolve(false);
    setReports((cur) => ({ ...cur, [roomId]: [rep, ...(cur[roomId] ?? [])].sort((a, b) => b.at - a.at).slice(0, 5) }));
    const client = clientRef.current;
    if (!client) return Promise.resolve(true);
    const run = (queues.current[roomId] ?? Promise.resolve()).then(async () => {
      const { error } = await client.from("room_reports").upsert({ room_id: roomId, ...rep });
      return !error;
    }).catch(() => false);
    queues.current[roomId] = run;
    return run;
  }, []);

  return { reports, sync, submit };
}
