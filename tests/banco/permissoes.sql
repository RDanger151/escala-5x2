\set ON_ERROR_STOP 0
\pset tuples_only on
\echo == anon
set role anon;
select 'anon le registros', count(*) from public.registros;
select 'anon eh_membro', public.eh_membro();
reset role;
\echo == ana (membro)
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select 'ana eh_membro', public.eh_membro();
select 'ana le registros', count(*) from public.registros;
insert into public.registros(col,id,dados,por,atualizado_em) values ('func','f2','{"nome":"Novo"}','FALSO','2000-01-01');
select 'carimbo', por, atualizado_em > now() - interval '1 minute' from public.registros where id='f2';
update public.registros set dados='{"nome":"Mudou"}', por='FALSO' where id='f1';
select 'carimbo update', por from public.registros where id='f1';
delete from public.registros where id='f2';
select 'versoes', acao, por, dados->>'nome' from public.registros_versoes order by n;
insert into public.alteracoes(quem,o_que,quando) values ('Bia','teste','2000-01-01');
select 'alteracao', quem, quando > now() - interval '1 minute' from public.alteracoes;
insert into public.registros(col,id,dados) values ('func','grande', jsonb_build_object('x', repeat(md5(random()::text), 4000)));
insert into public.registros_versoes(col,id,acao) values ('func','x','hack');
delete from public.registros_versoes;
select 'versoes depois do delete', count(*) from public.registros_versoes;
update public.membros set nome='Hack';
insert into public.membros(email,nome) values ('hack@x.com','Hack');
delete from public.alteracoes;
select 'alteracoes depois do delete', count(*) from public.alteracoes;
select 'ana le membros', count(*) from public.membros;
reset role;
\echo == nao membro
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
select 'x eh_membro', public.eh_membro();
select 'x le registros', count(*) from public.registros;
select 'x le membros', count(*) from public.membros;
select 'x le versoes', count(*) from public.registros_versoes;
insert into public.registros(col,id,dados) values ('func','x1','{}');
reset role;
\echo == carla sem e-mail confirmado (intruso que criou a conta)
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select 'carla eh_membro antes', public.eh_membro();
reset role;
update auth.users set email_confirmed_at = now() where email='carla@x.com';
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select 'carla eh_membro depois de confirmar', public.eh_membro();
reset role;
\echo == membro novo criado depois do usuario
insert into auth.users(id,email,email_confirmed_at) values ('00000000-0000-0000-0000-00000000000e','dani@x.com',now());
insert into public.membros(email,nome) values ('  Dani@X.com ','Dani');
select 'dani ligada', email, user_id is not null from public.membros where nome='Dani';
\echo == usuario criado depois do membro
insert into public.membros(email,nome) values ('eva@x.com','Eva');
insert into auth.users(id,email,email_confirmed_at) values ('00000000-0000-0000-0000-00000000000f','EVA@x.com',now());
select 'eva ligada', user_id is not null from public.membros where nome='Eva';
\echo == usuario apagado
delete from auth.users where email='eva@x.com' or email='EVA@x.com';
select 'eva desligada', user_id is null from public.membros where nome='Eva';
