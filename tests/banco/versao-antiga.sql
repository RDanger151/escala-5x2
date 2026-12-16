-- Escala 5x2: banco no Supabase.
-- Cole tudo no SQL Editor do seu projeto e clique em Run.
-- ANTES de rodar, troque os dois e-mails e nomes no fim deste arquivo pelos das duas pessoas que vão usar.
-- Cada e-mail só pode aparecer uma vez. Pode rodar de novo quando quiser: não apaga dados.

create table if not exists public.membros (
  email text primary key,
  nome  text not null
);

create table if not exists public.registros (
  col           text not null check (col in ('func', 'turnos', 'escalas')),
  id            text not null,
  dados         jsonb not null,
  atualizado_em timestamptz not null default now(),
  por           text,
  primary key (col, id)
);

create table if not exists public.alteracoes (
  id     bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  quem   text,
  o_que  text
);

-- só quem está na tabela membros entra
create or replace function public.eh_membro()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

alter table public.membros    enable row level security;
alter table public.registros  enable row level security;
alter table public.alteracoes enable row level security;

drop policy if exists "membros leem membros" on public.membros;
create policy "membros leem membros" on public.membros for select to authenticated using (public.eh_membro());

drop policy if exists "membros leem" on public.registros;
drop policy if exists "membros criam" on public.registros;
drop policy if exists "membros alteram" on public.registros;
drop policy if exists "membros apagam" on public.registros;
create policy "membros leem"    on public.registros for select to authenticated using (public.eh_membro());
create policy "membros criam"   on public.registros for insert to authenticated with check (public.eh_membro());
create policy "membros alteram" on public.registros for update to authenticated using (public.eh_membro()) with check (public.eh_membro());
create policy "membros apagam"  on public.registros for delete to authenticated using (public.eh_membro());

drop policy if exists "membros leem historico" on public.alteracoes;
drop policy if exists "membros registram" on public.alteracoes;
create policy "membros leem historico" on public.alteracoes for select to authenticated using (public.eh_membro());
create policy "membros registram"      on public.alteracoes for insert to authenticated with check (public.eh_membro());

-- libera as tabelas para quem entrou (projetos novos do Supabase não liberam sozinhos)
grant usage on schema public to authenticated;
grant select on public.membros to authenticated;
grant select, insert, update, delete on public.registros to authenticated;
grant select, insert on public.alteracoes to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.eh_membro() to authenticated;

-- avisos em tempo real
alter table public.registros replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.registros;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.alteracoes;
exception when duplicate_object then null; end $$;

-- ===== TROQUE AQUI pelos e-mails e nomes das duas pessoas =====
insert into public.membros (email, nome) values
  ('pessoa1@exemplo.com', 'Nome da pessoa 1'),
  ('pessoa2@exemplo.com', 'Nome da pessoa 2')
on conflict (email) do update set nome = excluded.nome;

-- avisa o Supabase das tabelas novas
notify pgrst, 'reload schema';
