-- Escala 5x2: banco no Supabase.
-- Cole tudo no SQL Editor do seu projeto e clique em Run (o aviso de "destructive operations" é normal).
-- ANTES de rodar, troque os dois e-mails e nomes no fim deste arquivo pelos das duas pessoas que vão usar.
-- Cada e-mail só pode aparecer uma vez. Pode rodar de novo quando quiser: não apaga dados.
-- Quem já tinha configurado uma versão anterior: rode este arquivo inteiro de novo; ele atualiza tudo.

-- ---------- tabelas ----------
create table if not exists public.membros (
  email text primary key,
  nome  text not null
);
-- cada membro fica ligado ao usuário (login) dele, e não só ao e-mail
alter table public.membros add column if not exists user_id uuid unique references auth.users(id) on delete set null;
-- e-mails sempre em minúsculas (junta repetidos que só mudavam maiúsculas)
delete from public.membros m where m.email <> lower(trim(m.email))
   and exists (select 1 from public.membros o where o.email = lower(trim(m.email)));
update public.membros set email = lower(trim(email)) where email <> lower(trim(email));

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

-- versões anteriores de cada registro (para desfazer um erro), guardadas por 180 dias
create table if not exists public.registros_versoes (
  n       bigint generated always as identity primary key,
  col     text not null,
  id      text not null,
  dados   jsonb,
  acao    text not null,
  quando  timestamptz not null default now(),
  por     text
);
create index if not exists registros_versoes_reg on public.registros_versoes (col, id, quando desc);

-- limites de tamanho (evita lixo ou abuso)
do $$ begin
  alter table public.registros add constraint registros_tamanho check (pg_column_size(dados) < 65536 and length(id) <= 80);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.alteracoes add constraint alteracoes_tamanho check (length(o_que) <= 300);
exception when duplicate_object then null; end $$;

-- ---------- ligar o login ao membro ----------
-- só liga quando o e-mail do usuário está confirmado
create or replace function public.ligar_membro_usuario()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null then
    update public.membros set user_id = new.id
     where lower(email) = lower(new.email) and (user_id is null or user_id = new.id);
  end if;
  return new;
end $$;
revoke execute on function public.ligar_membro_usuario() from public, anon, authenticated;
drop trigger if exists escala_ligar_membro on auth.users;
create trigger escala_ligar_membro after insert or update of email, email_confirmed_at on auth.users
  for each row execute function public.ligar_membro_usuario();

create or replace function public.ligar_usuario_membro()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.email := lower(trim(new.email));
  if new.user_id is null then
    select u.id into new.user_id from auth.users u
     where lower(u.email) = new.email and u.email_confirmed_at is not null limit 1;
  end if;
  return new;
end $$;
revoke execute on function public.ligar_usuario_membro() from public, anon, authenticated;
drop trigger if exists membros_ligar on public.membros;
create trigger membros_ligar before insert or update of email on public.membros
  for each row execute function public.ligar_usuario_membro();

-- liga quem já existe
update public.membros m set user_id = u.id
  from auth.users u
 where lower(u.email) = lower(m.email) and u.email_confirmed_at is not null and m.user_id is null;

-- só quem está na tabela membros, ligado ao próprio login, entra
create or replace function public.eh_membro()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membros where user_id = (select auth.uid()));
$$;
revoke execute on function public.eh_membro() from public, anon;
grant execute on function public.eh_membro() to authenticated;

-- ---------- quem alterou e quando: carimbado pelo banco, não pelo aparelho ----------
create or replace function public.carimbar_autor()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_nome text;
begin
  select nome into v_nome from public.membros where user_id = (select auth.uid());
  if tg_table_name = 'alteracoes' then
    new.quem := v_nome; new.quando := now();
  else
    new.por := v_nome; new.atualizado_em := now();
  end if;
  return new;
end $$;
revoke execute on function public.carimbar_autor() from public, anon, authenticated;
drop trigger if exists alteracoes_autor on public.alteracoes;
create trigger alteracoes_autor before insert on public.alteracoes
  for each row execute function public.carimbar_autor();
drop trigger if exists registros_autor on public.registros;
create trigger registros_autor before insert or update on public.registros
  for each row execute function public.carimbar_autor();

-- guarda a versão antiga antes de mudar ou apagar
create or replace function public.guardar_versao()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.registros_versoes (col, id, dados, acao, por)
  values (old.col, old.id, old.dados, lower(tg_op),
          (select nome from public.membros where user_id = (select auth.uid())));
  delete from public.registros_versoes where quando < now() - interval '180 days';
  return null;
end $$;
revoke execute on function public.guardar_versao() from public, anon, authenticated;
drop trigger if exists registros_versao on public.registros;
create trigger registros_versao after update or delete on public.registros
  for each row execute function public.guardar_versao();

-- ---------- permissões ----------
alter table public.membros           enable row level security;
alter table public.registros         enable row level security;
alter table public.alteracoes        enable row level security;
alter table public.registros_versoes enable row level security;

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

drop policy if exists "membros leem versoes" on public.registros_versoes;
create policy "membros leem versoes" on public.registros_versoes for select to authenticated using (public.eh_membro());

-- ninguém sem login enxerga nada; quem entrou só faz o que o app precisa
revoke all on public.membros, public.registros, public.alteracoes, public.registros_versoes from anon;
revoke all on public.membros, public.registros, public.alteracoes, public.registros_versoes from authenticated;
grant usage on schema public to authenticated;
grant select on public.membros to authenticated;
grant select, insert, update, delete on public.registros to authenticated;
grant select, insert on public.alteracoes to authenticated;
grant select on public.registros_versoes to authenticated;

-- avisos em tempo real
alter table public.registros replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.registros;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.alteracoes;
exception when duplicate_object then null; end $$;

-- ===== TROQUE AQUI pelos e-mails e nomes das duas pessoas =====
-- (linhas com @exemplo.com são ignoradas; cada e-mail uma vez só)
insert into public.membros (email, nome)
select email, nome from (values
  ('pessoa1@exemplo.com', 'Nome da pessoa 1'),
  ('pessoa2@exemplo.com', 'Nome da pessoa 2')
) as v(email, nome)
where email not like '%@exemplo.com'
on conflict (email) do update set nome = excluded.nome;

-- avisa o Supabase das mudanças
notify pgrst, 'reload schema';
