-- =====================================================================
-- Fase 4 · Pannello del titolare: totali per punto vendita.
-- Solo una vista di lettura: nessuna tabella e nessun dato cambiano.
-- security_invoker: chi la legge passa per le regole RLS (il titolare
-- vede tutti i punti vendita, un dipendente solo i suoi).
-- "Oggi" è il giorno italiano (il database lavora in UTC).
-- =====================================================================

create view public.totali_punti_vendita
with (security_invoker = true)
as
with oggi as (
  select ((now() at time zone 'Europe/Rome')::date::timestamp at time zone 'Europe/Rome') as inizio
)
select
  p.id,
  p.nome,
  p.indirizzo,
  p.attivo,
  (select count(*)::integer from public.tessere t where t.punto_vendita_id = p.id) as tessere,
  (select coalesce(sum(r.litri), 0) from public.rifornimenti r
    where r.punto_vendita_id = p.id and r.annullato_il is null) as litri,
  (select count(*)::integer from public.rifornimenti r
    where r.punto_vendita_id = p.id and r.annullato_il is null) as rifornimenti,
  (select coalesce(sum(r.litri), 0) from public.rifornimenti r, oggi
    where r.punto_vendita_id = p.id and r.annullato_il is null and r.registrato_il >= oggi.inizio) as litri_oggi,
  (select count(*)::integer from public.rifornimenti r, oggi
    where r.punto_vendita_id = p.id and r.annullato_il is null and r.registrato_il >= oggi.inizio) as rifornimenti_oggi,
  (select count(*)::integer from public.premi q
    where q.punto_vendita_id = p.id and q.annullato_il is null) as riscossioni,
  (select coalesce(sum(q.euro), 0) from public.premi q
    where q.punto_vendita_id = p.id and q.annullato_il is null) as euro,
  (select count(*)::integer from public.riepilogo_tessere v
    where v.punto_vendita_id = p.id and v.attiva and v.diritto_premio) as da_premiare
from public.punti_vendita p;

revoke all on public.totali_punti_vendita from anon, authenticated;
grant select on public.totali_punti_vendita to authenticated;
