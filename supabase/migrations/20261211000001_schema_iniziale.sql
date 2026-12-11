-- =====================================================================
-- Campagna Carburante · Schema iniziale (Fase 1)
--
-- Punti vendita, personale con accessi per punto vendita, tessere
-- (una per targa e per punto vendita), rifornimenti, premi, registro.
--
-- Principi (ripresi dalla Campagna GPL):
--  * Nessun accesso anonimo; RLS attivo su ogni tabella: senza una regola
--    che lo permetta, l'operazione è negata.
--  * Un dipendente legge e scrive solo nei punti vendita a cui è assegnato.
--  * Niente si cancella e niente si riscrive: rifornimenti e premi si
--    annullano (solo il titolare, con motivo).
--  * Data, ora, autore, punto vendita e importi li decide il database.
--  * Il saldo non è salvato: si ricalcola sempre dalle righe valide.
--
-- Promozione: 5 € ogni 600 litri. Alla riscossione il cliente riceve 5 €
-- per ogni 600 litri interi; i litri avanzati restano sulla tessera.
-- Stessi valori e stesso calcolo di src/lib/dominio/ (un test li confronta).
-- =====================================================================

-- ---------- Regole della campagna ------------------------------------
create function public.soglia_litri() returns numeric
language sql immutable set search_path = '' as $$ select 600::numeric $$;

create function public.euro_premio() returns numeric
language sql immutable set search_path = '' as $$ select 5::numeric $$;

create function public.litri_massimi_riga() returns numeric
language sql immutable set search_path = '' as $$ select 150::numeric $$;

-- ---------- Profili ----------------------------------------------------
create type public.ruolo as enum ('titolare', 'dipendente');

-- Un profilo per account. Gli account li crea solo il titolare
-- (pannello o script, con la chiave segreta): registrazione pubblica chiusa.
create table public.profili (
  id           uuid primary key references auth.users (id) on delete cascade,
  nome         text not null check (char_length(btrim(nome)) between 1 and 80),
  -- Nome con cui si accede (es. mario.rossi): minuscole, cifre, . _ -
  nome_utente  text not null unique check (nome_utente ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  ruolo        public.ruolo not null default 'dipendente',
  attivo       boolean not null default true,
  creato_il    timestamptz not null default now()
);

comment on table public.profili is 'Titolare e dipendenti. attivo=false blocca subito ogni accesso.';

-- Ruolo dell'utente collegato, solo se il profilo è attivo.
-- SECURITY DEFINER: le regole su "profili" non richiamano sé stesse.
create function public.ruolo_corrente()
returns public.ruolo
language sql stable security definer set search_path = ''
as $$
  select p.ruolo from public.profili p where p.id = auth.uid() and p.attivo
$$;

create function public.e_titolare()
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.ruolo_corrente() = 'titolare', false) $$;

create function public.e_personale()
returns boolean
language sql stable security definer set search_path = ''
as $$ select public.ruolo_corrente() is not null $$;

alter table public.profili enable row level security;
revoke all on public.profili from anon, authenticated;
grant select on public.profili to authenticated;
grant update (nome, ruolo, attivo) on public.profili to authenticated;

create policy profili_lettura on public.profili
  for select to authenticated
  using (id = (select auth.uid()) or (select public.e_titolare()));

create policy profili_modifica_titolare on public.profili
  for update to authenticated
  using ((select public.e_titolare()))
  with check ((select public.e_titolare()));

-- Il titolare non può togliersi il ruolo o disattivarsi da solo;
-- il nome utente non cambia (è il nome con cui si accede).
create function public.profili_proteggi()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.nome_utente <> old.nome_utente or new.creato_il <> old.creato_il then
    raise exception 'Nome utente e data di creazione non si modificano' using errcode = '42501';
  end if;
  if old.id = auth.uid() and (new.ruolo <> old.ruolo or new.attivo <> old.attivo) then
    raise exception 'Non puoi cambiare il tuo ruolo o disattivare il tuo account' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profili_proteggi before update on public.profili
  for each row execute function public.profili_proteggi();

-- ---------- Registro attività (solo aggiunte) -------------------------
create table public.registro_attivita (
  id         bigint generated always as identity primary key,
  utente_id  uuid not null default auth.uid() references auth.users (id),
  azione     text not null check (azione ~ '^[a-z][a-z_]{2,39}$'),
  dettagli   jsonb not null default '{}'::jsonb
             check (jsonb_typeof(dettagli) = 'object' and pg_column_size(dettagli) <= 4000),
  creato_il  timestamptz not null default now()
);

create index registro_attivita_creato_il_idx on public.registro_attivita (creato_il desc);

alter table public.registro_attivita enable row level security;
revoke all on public.registro_attivita from anon, authenticated;
grant select, insert on public.registro_attivita to authenticated;

create policy registro_inserimento on public.registro_attivita
  for insert to authenticated
  with check (utente_id = (select auth.uid()) and (select public.e_personale()));

create policy registro_lettura_titolare on public.registro_attivita
  for select to authenticated using ((select public.e_titolare()));

create function public.imposta_creato_il()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.creato_il := now();
  return new;
end;
$$;

create trigger registro_imposta_data before insert on public.registro_attivita
  for each row execute function public.imposta_creato_il();

create function public.blocca_modifiche()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception 'Questi dati non si modificano né si cancellano' using errcode = '42501';
end;
$$;

create trigger registro_no_modifiche before update or delete on public.registro_attivita
  for each row execute function public.blocca_modifiche();
create trigger registro_no_svuotamento before truncate on public.registro_attivita
  for each statement execute function public.blocca_modifiche();

-- Annota nel registro una modifica fatta da un utente collegato
-- (le operazioni degli script con la chiave segreta non hanno utente).
create function public.annota(p_azione text, p_dettagli jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null then
    insert into public.registro_attivita (utente_id, azione, dettagli) values (auth.uid(), p_azione, p_dettagli);
  end if;
end;
$$;

create function public.profili_annota()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.annota('profilo_modificato', jsonb_build_object(
    'profilo_id', new.id, 'nome', new.nome, 'ruolo', new.ruolo, 'attivo', new.attivo));
  return new;
end;
$$;

create trigger profili_annota after update on public.profili
  for each row execute function public.profili_annota();

-- ---------- Punti vendita ---------------------------------------------
create table public.punti_vendita (
  id         bigint generated always as identity primary key,
  nome       text not null unique check (char_length(btrim(nome)) between 2 and 80),
  indirizzo  text check (char_length(indirizzo) <= 200),
  attivo     boolean not null default true,
  creato_il  timestamptz not null default now()
);

comment on table public.punti_vendita is 'Distributori. Non si cancellano: si disattivano.';

-- Dipendente ↔ punto vendita in cui lavora.
create table public.accessi (
  profilo_id        uuid not null references public.profili (id),
  punto_vendita_id  bigint not null references public.punti_vendita (id),
  creato_il         timestamptz not null default now(),
  primary key (profilo_id, punto_vendita_id)
);

create index accessi_punto_vendita_idx on public.accessi (punto_vendita_id);

-- Può lavorare in questo punto vendita? Il titolare li vede tutti;
-- un dipendente solo quelli assegnati e attivi.
create function public.ha_accesso(p_punto_vendita bigint)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case public.ruolo_corrente()
    when 'titolare' then exists (select 1 from public.punti_vendita p where p.id = p_punto_vendita)
    when 'dipendente' then exists (
      select 1 from public.accessi a
      join public.punti_vendita p on p.id = a.punto_vendita_id
      where a.profilo_id = auth.uid() and a.punto_vendita_id = p_punto_vendita and p.attivo)
    else false
  end
$$;

alter table public.punti_vendita enable row level security;
alter table public.accessi enable row level security;
revoke all on public.punti_vendita, public.accessi from anon, authenticated;

grant select on public.punti_vendita to authenticated;
grant insert (nome, indirizzo) on public.punti_vendita to authenticated;
grant update (nome, indirizzo, attivo) on public.punti_vendita to authenticated;
grant select, delete on public.accessi to authenticated;
grant insert (profilo_id, punto_vendita_id) on public.accessi to authenticated;

create policy punti_vendita_lettura on public.punti_vendita
  for select to authenticated using ((select public.ha_accesso(id)));
create policy punti_vendita_inserimento on public.punti_vendita
  for insert to authenticated with check ((select public.e_titolare()));
create policy punti_vendita_modifica on public.punti_vendita
  for update to authenticated
  using ((select public.e_titolare())) with check ((select public.e_titolare()));

create policy accessi_lettura on public.accessi
  for select to authenticated
  using (profilo_id = (select auth.uid()) or (select public.e_titolare()));
create policy accessi_inserimento on public.accessi
  for insert to authenticated with check ((select public.e_titolare()));
create policy accessi_cancellazione on public.accessi
  for delete to authenticated using ((select public.e_titolare()));

create trigger punti_vendita_imposta_data before insert on public.punti_vendita
  for each row execute function public.imposta_creato_il();
create trigger accessi_imposta_data before insert on public.accessi
  for each row execute function public.imposta_creato_il();

create function public.punti_vendita_proteggi()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'I punti vendita non si cancellano: si disattivano' using errcode = '42501';
  end if;
  if new.creato_il <> old.creato_il then
    raise exception 'La data di creazione non si modifica' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger punti_vendita_proteggi before update or delete on public.punti_vendita
  for each row execute function public.punti_vendita_proteggi();
create trigger punti_vendita_no_svuotamento before truncate on public.punti_vendita
  for each statement execute function public.blocca_modifiche();

create function public.punti_vendita_annota()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.annota(
    case tg_op when 'INSERT' then 'punto_vendita_creato' else 'punto_vendita_modificato' end,
    jsonb_build_object('punto_vendita_id', new.id, 'nome', new.nome, 'attivo', new.attivo));
  return new;
end;
$$;

create trigger punti_vendita_annota after insert or update on public.punti_vendita
  for each row execute function public.punti_vendita_annota();

create function public.accessi_annota()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r public.accessi;
begin
  r := case tg_op when 'DELETE' then old else new end;
  perform public.annota(
    case tg_op when 'INSERT' then 'accesso_dato' else 'accesso_tolto' end,
    jsonb_build_object('profilo_id', r.profilo_id, 'punto_vendita_id', r.punto_vendita_id));
  return null;
end;
$$;

create trigger accessi_annota after insert or delete on public.accessi
  for each row execute function public.accessi_annota();

-- ---------- Tessere ------------------------------------------------
create table public.tessere (
  id                bigint generated always as identity primary key,
  punto_vendita_id  bigint not null references public.punti_vendita (id),
  -- Targa normalizzata: maiuscole, senza spazi né trattini (es. AB123CD).
  targa             text not null check (targa ~ '^[A-Z0-9]{4,10}$'),
  attiva            boolean not null default true,
  creata_da         uuid not null default auth.uid() references auth.users (id),
  creata_il         timestamptz not null default now(),
  -- Una tessera per targa e per punto vendita.
  unique (punto_vendita_id, targa)
);

create index tessere_targa_idx on public.tessere (targa);

alter table public.tessere enable row level security;
revoke all on public.tessere from anon, authenticated;
grant select on public.tessere to authenticated;
grant insert (punto_vendita_id, targa) on public.tessere to authenticated;
grant update (attiva) on public.tessere to authenticated;

create policy tessere_lettura on public.tessere
  for select to authenticated using ((select public.ha_accesso(punto_vendita_id)));
create policy tessere_inserimento on public.tessere
  for insert to authenticated
  with check (creata_da = (select auth.uid()) and (select public.ha_accesso(punto_vendita_id)));
create policy tessere_modifica_titolare on public.tessere
  for update to authenticated
  using ((select public.e_titolare())) with check ((select public.e_titolare()));

create function public.tessere_controlla()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.creata_il := now();
  new.attiva := true;
  if not exists (select 1 from public.punti_vendita p where p.id = new.punto_vendita_id and p.attivo) then
    raise exception 'Il punto vendita non è attivo' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger tessere_controlla before insert on public.tessere
  for each row execute function public.tessere_controlla();

-- Targa e punto vendita non cambiano mai; le tessere non si cancellano.
create function public.tessere_proteggi()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Le tessere non si cancellano: si disattivano' using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'attiva') <> (to_jsonb(old) - 'attiva') then
    raise exception 'Della tessera si può cambiare solo se è attiva' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger tessere_proteggi before update or delete on public.tessere
  for each row execute function public.tessere_proteggi();
create trigger tessere_no_svuotamento before truncate on public.tessere
  for each statement execute function public.blocca_modifiche();

create function public.tessere_annota()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.annota('tessera_modificata', jsonb_build_object('tessera_id', new.id, 'targa', new.targa, 'attiva', new.attiva));
  return new;
end;
$$;

create trigger tessere_annota after update on public.tessere
  for each row execute function public.tessere_annota();

-- ---------- Rifornimenti ---------------------------------------------
create table public.rifornimenti (
  id                  bigint generated always as identity primary key,
  tessera_id          bigint not null references public.tessere (id),
  -- Copiato dalla tessera dal database (non lo sceglie chi scrive).
  punto_vendita_id    bigint not null references public.punti_vendita (id),
  litri               numeric(6, 2) not null check (litri > 0 and litri <= 150),
  registrato_il       timestamptz not null default now(),
  inserito_da         uuid not null default auth.uid() references auth.users (id),
  -- Codice unico di ogni invio dal telefono: lo stesso invio ripetuto
  -- (doppio tocco, rete che cade) non crea un secondo rifornimento.
  chiave_invio        uuid not null unique,
  annullato_il        timestamptz,
  annullato_da        uuid references auth.users (id),
  motivo_annullamento text check (char_length(btrim(motivo_annullamento)) between 3 and 200),
  constraint rifornimenti_annullamento_completo check (
    (annullato_il is null and annullato_da is null and motivo_annullamento is null)
    or (annullato_il is not null and annullato_da is not null and motivo_annullamento is not null)
  )
);

create index rifornimenti_tessera_idx on public.rifornimenti (tessera_id, registrato_il desc);
create index rifornimenti_punto_vendita_idx on public.rifornimenti (punto_vendita_id, registrato_il desc);

-- ---------- Premi --------------------------------------------------
create table public.premi (
  id                  bigint generated always as identity primary key,
  tessera_id          bigint not null references public.tessere (id),
  punto_vendita_id    bigint not null references public.punti_vendita (id),
  dato_il             timestamptz not null default now(),
  dato_da             uuid not null default auth.uid() references auth.users (id),
  -- Calcolati dal database alla riscossione: quante volte 600 litri,
  -- litri tolti dal saldo, euro consegnati.
  quantita            integer not null default 0,
  litri_azzerati      numeric(9, 2) not null default 0,
  euro                numeric(8, 2) not null default 0,
  annullato_il        timestamptz,
  annullato_da        uuid references auth.users (id),
  motivo_annullamento text check (char_length(btrim(motivo_annullamento)) between 3 and 200),
  constraint premi_annullamento_completo check (
    (annullato_il is null and annullato_da is null and motivo_annullamento is null)
    or (annullato_il is not null and annullato_da is not null and motivo_annullamento is not null)
  )
);

create index premi_tessera_idx on public.premi (tessera_id, dato_il desc);
create index premi_punto_vendita_idx on public.premi (punto_vendita_id, dato_il desc);

alter table public.rifornimenti enable row level security;
alter table public.premi enable row level security;
revoke all on public.rifornimenti, public.premi from anon, authenticated;
grant select on public.rifornimenti, public.premi to authenticated;
grant insert (tessera_id, litri, chiave_invio) on public.rifornimenti to authenticated;
grant insert (tessera_id) on public.premi to authenticated;

create policy rifornimenti_lettura on public.rifornimenti
  for select to authenticated using ((select public.ha_accesso(punto_vendita_id)));
create policy rifornimenti_inserimento on public.rifornimenti
  for insert to authenticated
  with check (inserito_da = (select auth.uid()) and (select public.ha_accesso(punto_vendita_id)));

create policy premi_lettura on public.premi
  for select to authenticated using ((select public.ha_accesso(punto_vendita_id)));
create policy premi_inserimento on public.premi
  for insert to authenticated
  with check (dato_da = (select auth.uid()) and (select public.ha_accesso(punto_vendita_id)));

-- ---------- Calcolo del saldo --------------------------------------
-- Stessa logica di src/lib/dominio/saldo.ts:
--   litri_disponibili = litri dei rifornimenti validi − litri azzerati dai premi validi
--   premi_maturati    = quante volte 600 litri interi ci sono nei disponibili
--   litri_mancanti    = quanto manca ai 600 (0 se ha già diritto al premio)
create function public.calcola_riepilogo(p_tessera_id bigint)
returns table (
  tessera_id bigint,
  litri_totali numeric,
  litri_disponibili numeric,
  premi_maturati integer,
  euro_maturati numeric,
  litri_mancanti numeric,
  diritto_premio boolean,
  riscossioni integer,
  euro_riscossi numeric
)
language sql stable security invoker set search_path = ''
as $$
  with t as (
    select
      coalesce((select sum(r.litri) from public.rifornimenti r
                where r.tessera_id = p_tessera_id and r.annullato_il is null), 0) as litri,
      coalesce((select sum(p.litri_azzerati) from public.premi p
                where p.tessera_id = p_tessera_id and p.annullato_il is null), 0) as azzerati,
      (select count(*)::integer from public.premi p
       where p.tessera_id = p_tessera_id and p.annullato_il is null) as riscossioni,
      coalesce((select sum(p.euro) from public.premi p
                where p.tessera_id = p_tessera_id and p.annullato_il is null), 0) as euro
  ),
  d as (
    select t.*, greatest(t.litri - t.azzerati, 0) as disponibili from t
  )
  select
    p_tessera_id,
    d.litri,
    d.disponibili,
    floor(d.disponibili / public.soglia_litri())::integer,
    floor(d.disponibili / public.soglia_litri()) * public.euro_premio(),
    greatest(public.soglia_litri() - d.disponibili, 0),
    d.disponibili >= public.soglia_litri(),
    d.riscossioni,
    d.euro
  from d
$$;

-- ---------- Controlli all'inserimento ------------------------------
create function public.rifornimenti_controlla()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.registrato_il := now();
  new.annullato_il := null;
  new.annullato_da := null;
  new.motivo_annullamento := null;
  select t.punto_vendita_id into new.punto_vendita_id
  from public.tessere t
  join public.punti_vendita p on p.id = t.punto_vendita_id
  where t.id = new.tessera_id and t.attiva and p.attivo;
  if not found then
    raise exception 'Tessera o punto vendita non attivi' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger rifornimenti_controlla before insert on public.rifornimenti
  for each row execute function public.rifornimenti_controlla();

-- Il premio lo calcola il database: blocca la tessera (due premi
-- simultanei passano uno alla volta), rifiuta il premio sotto i 600 litri
-- e consegna 5 € per ogni 600 litri interi; i litri avanzati restano.
create function public.premi_controlla()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_disponibili numeric;
  v_quante integer;
begin
  new.dato_il := now();
  new.annullato_il := null;
  new.annullato_da := null;
  new.motivo_annullamento := null;

  select t.punto_vendita_id into new.punto_vendita_id
  from public.tessere t
  join public.punti_vendita p on p.id = t.punto_vendita_id
  where t.id = new.tessera_id and t.attiva and p.attivo
  for update of t;
  if not found then
    raise exception 'Tessera o punto vendita non attivi' using errcode = '22023';
  end if;

  select r.litri_disponibili into v_disponibili from public.calcola_riepilogo(new.tessera_id) r;
  v_quante := floor(v_disponibili / public.soglia_litri())::integer;
  if v_quante < 1 then
    raise exception 'Il cliente non ha ancora % litri: premio non dovuto (già riscosso?)', public.soglia_litri()
      using errcode = '22023';
  end if;

  new.quantita := v_quante;
  new.litri_azzerati := v_quante * public.soglia_litri();
  new.euro := v_quante * public.euro_premio();
  return new;
end;
$$;

create trigger premi_controlla before insert on public.premi
  for each row execute function public.premi_controlla();

-- Sulle righe già scritte si può solo impostare l'annullamento, una volta.
create function public.solo_annullamento()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  vecchio jsonb := to_jsonb(old) - array['annullato_il', 'annullato_da', 'motivo_annullamento'];
  nuovo   jsonb := to_jsonb(new) - array['annullato_il', 'annullato_da', 'motivo_annullamento'];
begin
  if tg_op = 'DELETE' then
    raise exception 'Le registrazioni non si cancellano: si annullano' using errcode = '42501';
  end if;
  if vecchio <> nuovo then
    raise exception 'Le registrazioni non si modificano: si annullano' using errcode = '42501';
  end if;
  if old.annullato_il is not null then
    raise exception 'Registrazione già annullata' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger rifornimenti_solo_annullamento before update or delete on public.rifornimenti
  for each row execute function public.solo_annullamento();
create trigger premi_solo_annullamento before update or delete on public.premi
  for each row execute function public.solo_annullamento();
create trigger rifornimenti_no_svuotamento before truncate on public.rifornimenti
  for each statement execute function public.blocca_modifiche();
create trigger premi_no_svuotamento before truncate on public.premi
  for each statement execute function public.blocca_modifiche();

-- ---------- Operazioni dell'app --------------------------------------
-- Targa + litri in un solo passaggio: crea la tessera se in questo punto
-- vendita non esiste, poi registra il rifornimento. Tutto o niente.
-- Gira con i permessi di chi la chiama: valgono tutte le regole RLS.
create function public.registra_rifornimento(
  p_punto_vendita bigint,
  p_targa text,
  p_litri numeric,
  p_chiave uuid
)
returns table (id_tessera bigint, id_rifornimento bigint, tessera_nuova boolean)
language plpgsql security invoker set search_path = ''
as $$
declare
  v_tessera bigint;
  v_rifornimento bigint;
  v_nuova boolean := false;
begin
  if not public.e_personale() then
    raise exception 'Account non abilitato' using errcode = '42501';
  end if;
  if p_chiave is null then
    raise exception 'Codice d''invio mancante' using errcode = '22023';
  end if;
  if p_litri is null or p_litri <> round(p_litri, 2) then
    raise exception 'Litri non validi (al massimo due decimali)' using errcode = '22023';
  end if;
  if not public.ha_accesso(p_punto_vendita) then
    raise exception 'Non lavori in questo punto vendita' using errcode = '42501';
  end if;

  -- Stesso invio già salvato (doppio tocco o rete caduta): si restituisce quello.
  select r.tessera_id, r.id into v_tessera, v_rifornimento
  from public.rifornimenti r where r.chiave_invio = p_chiave;
  if found then
    return query select v_tessera, v_rifornimento, false;
    return;
  end if;

  insert into public.tessere (punto_vendita_id, targa)
  values (p_punto_vendita, p_targa)
  on conflict (punto_vendita_id, targa) do nothing
  returning id into v_tessera;

  if v_tessera is not null then
    v_nuova := true;
    insert into public.registro_attivita (azione, dettagli)
    values ('tessera_creata', jsonb_build_object(
      'tessera_id', v_tessera, 'targa', p_targa, 'punto_vendita_id', p_punto_vendita));
  else
    select t.id into v_tessera from public.tessere t
    where t.punto_vendita_id = p_punto_vendita and t.targa = p_targa;
  end if;

  insert into public.rifornimenti (tessera_id, litri, chiave_invio)
  values (v_tessera, p_litri, p_chiave)
  on conflict (chiave_invio) do nothing
  returning id into v_rifornimento;

  if v_rifornimento is null then
    -- Lo stesso invio è arrivato due volte nello stesso istante: vale il primo.
    select r.tessera_id, r.id into v_tessera, v_rifornimento
    from public.rifornimenti r where r.chiave_invio = p_chiave;
    v_nuova := false;
  end if;

  return query select v_tessera, v_rifornimento, v_nuova;
end;
$$;

-- Riscossione del premio: importo e litri li calcola il database.
create function public.registra_premio(p_tessera_id bigint)
returns table (quantita integer, euro numeric, litri_azzerati numeric)
language plpgsql security invoker set search_path = ''
as $$
declare
  v public.premi;
begin
  if not public.e_personale() then
    raise exception 'Account non abilitato' using errcode = '42501';
  end if;
  insert into public.premi (tessera_id) values (p_tessera_id) returning * into v;
  insert into public.registro_attivita (azione, dettagli)
  values ('premio_dato', jsonb_build_object(
    'tessera_id', p_tessera_id, 'premio_id', v.id, 'quantita', v.quantita, 'euro', v.euro));
  return query select v.quantita, v.euro, v.litri_azzerati;
end;
$$;

-- Annullamenti: solo il titolare, con motivo, scritti nel registro.
create function public.annulla_rifornimento(p_id bigint, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.e_titolare() then
    raise exception 'Solo il titolare può annullare un rifornimento' using errcode = '42501';
  end if;
  update public.rifornimenti
     set annullato_il = now(), annullato_da = auth.uid(), motivo_annullamento = btrim(p_motivo)
   where id = p_id;
  if not found then
    raise exception 'Rifornimento non trovato' using errcode = 'P0002';
  end if;
  perform public.annota('annulla_rifornimento', jsonb_build_object('id', p_id, 'motivo', btrim(p_motivo)));
end;
$$;

create function public.annulla_premio(p_id bigint, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.e_titolare() then
    raise exception 'Solo il titolare può annullare un premio' using errcode = '42501';
  end if;
  update public.premi
     set annullato_il = now(), annullato_da = auth.uid(), motivo_annullamento = btrim(p_motivo)
   where id = p_id;
  if not found then
    raise exception 'Premio non trovato' using errcode = 'P0002';
  end if;
  perform public.annota('annulla_premio', jsonb_build_object('id', p_id, 'motivo', btrim(p_motivo)));
end;
$$;

-- ---------- Vista per ricerca ed elenchi ------------------------------
-- security_invoker: chi la legge passa comunque per le regole RLS.
create view public.riepilogo_tessere
with (security_invoker = true)
as
select t.id, t.punto_vendita_id, p.nome as punto_vendita, t.targa, t.attiva, t.creata_il,
       r.litri_totali, r.litri_disponibili, r.premi_maturati, r.euro_maturati, r.litri_mancanti,
       r.diritto_premio, r.riscossioni, r.euro_riscossi,
       (select max(f.registrato_il) from public.rifornimenti f
         where f.tessera_id = t.id and f.annullato_il is null) as ultimo_rifornimento
from public.tessere t
join public.punti_vendita p on p.id = t.punto_vendita_id
cross join lateral public.calcola_riepilogo(t.id) r;

revoke all on public.riepilogo_tessere from anon, authenticated;
grant select on public.riepilogo_tessere to authenticated;

-- ---------- Permessi sulle funzioni ----------------------------------
-- Supabase rende eseguibile a tutti ogni nuova funzione: si toglie tutto
-- e si ridà solo ciò che serve al personale collegato.
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.soglia_litri(), public.euro_premio(), public.litri_massimi_riga(),
  public.ruolo_corrente(), public.e_titolare(), public.e_personale(), public.ha_accesso(bigint),
  public.calcola_riepilogo(bigint),
  public.registra_rifornimento(bigint, text, numeric, uuid), public.registra_premio(bigint),
  public.annulla_rifornimento(bigint, text), public.annulla_premio(bigint, text)
to authenticated;
