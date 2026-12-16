#!/usr/bin/env bash
# Testa o supabase/configurar.sql num PostgreSQL: instalação nova, migração da versão antiga,
# rodar duas vezes e as permissões (quem lê, quem escreve, carimbo de autor, versões, limites).
# Uso: PGHOST=... PGPORT=... PGUSER=postgres bash tests/banco/rodar.sh
set -euo pipefail
cd "$(dirname "$0")"
P="psql -v ON_ERROR_STOP=1 -q -X"
membros() { sed "s/  ('pessoa1@exemplo.com', 'Nome da pessoa 1'),/  ('ana@x.com', 'Ana'), ('carla@x.com','Carla'),/; s/  ('pessoa2@exemplo.com', 'Nome da pessoa 2')/  ('bia@x.com', 'Bia')/" "$1"; }
tx() { { echo "begin;"; cat; echo "commit;"; } | $P -d escala_teste 2>&1 | grep -v NOTICE || true; }
$P -d postgres -c "set client_min_messages=warning" -c "drop database if exists escala_teste" -c "create database escala_teste"
$P -d escala_teste -f supabase-falso.sql 2>&1 | grep -v "wal_level\|HINT" || true
# versão antiga, com um e-mail em maiúsculas, e os usuários
sed "s/('pessoa1@exemplo.com', 'Nome da pessoa 1'),/('ana@x.com','Ana'),('carla@x.com','Carla'),/; s/('pessoa2@exemplo.com', 'Nome da pessoa 2')/('Bia@X.com','Bia')/" versao-antiga.sql | tx
$P -d escala_teste -c "insert into auth.users(id,email,email_confirmed_at) values ('00000000-0000-0000-0000-00000000000a','ana@x.com',now()),('00000000-0000-0000-0000-00000000000b','bia@x.com',now()),('00000000-0000-0000-0000-00000000000c','carla@x.com',null),('00000000-0000-0000-0000-00000000000d','x@x.com',now()); insert into public.registros(col,id,dados,por) values ('func','f1','{\"nome\":\"Velho\"}','Ana');"
# versão nova duas vezes (tem que ser segura para rodar de novo)
for i in 1 2; do membros ../../supabase/configurar.sql | tx; done
psql -q -X -d escala_teste -f permissoes.sql 2>&1 | grep -v '^$' | sed 's/^psql:permissoes.sql:[0-9]*: //' > /tmp/escala-banco-saida.txt
if diff -u esperado.txt /tmp/escala-banco-saida.txt; then echo "banco: tudo certo"; else echo "banco: resultado diferente do esperado"; exit 1; fi
