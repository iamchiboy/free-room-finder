CREATE TABLE public.room_reports (
  room_id text PRIMARY KEY CHECK (char_length(room_id) <= 40),
  status text NOT NULL CHECK (status IN ('free','taken')),
  kind text NOT NULL CHECK (kind IN ('self','seen')),
  at bigint NOT NULL,
  until bigint NOT NULL,
  CHECK (until > at AND until - at <= 10800000)
);
GRANT SELECT, INSERT, UPDATE ON public.room_reports TO anon, authenticated;
GRANT ALL ON public.room_reports TO service_role;
ALTER TABLE public.room_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read reports" ON public.room_reports FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "post reports" ON public.room_reports FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "update reports" ON public.room_reports FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_reports;