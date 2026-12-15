# Escala 5x2

App de escala semanal 5x2: quem folga em cada dia, entrada e saída, hora extra, banco de horas e o histórico de todas as semanas. Funciona no navegador, pode ser instalado no computador ou no celular, e guarda os dados num banco Supabase (gratuito) protegido por e-mail e senha.

- **App no navegador:** https://rdanger151.github.io/escala-5x2/
- **Instalador para Windows:** [Escala-5x2-Instalador.exe](../../releases/latest/download/Escala-5x2-Instalador.exe)

## Preparar o banco (uma vez só)

1. Crie uma conta grátis em [supabase.com](https://supabase.com) e um projeto novo.
2. No projeto, abra **SQL Editor**, cole o conteúdo de [`supabase/configurar.sql`](supabase/configurar.sql) (o app também tem um botão para copiá-lo), troque os dois e-mails e nomes no final e clique em **Run** (cada e-mail uma vez só; repetido dá erro e nada é criado). O aviso de "destructive operations" é normal, e o código pode ser rodado de novo sem apagar dados.
3. Em **Authentication > Users > Add user**, crie as duas pessoas com e-mail e senha, marcando **Auto Confirm User**.
4. Em **Authentication > Sign In / Providers**, desligue **Allow new users to sign up**.
5. Em **Project Settings > API Keys**, copie o **Project URL** e a chave **anon / publishable**. No app, cole os dois, depois o e-mail e a senha, e clique em **Entrar**.

## Segurança

- Só os e-mails da tabela `membros` conseguem ler ou alterar qualquer dado (regras RLS no banco). Mesmo com a chave pública, ninguém de fora acessa nada.
- A chave pública pode ficar no app; a chave secreta (`service_role`) nunca deve ser colada em lugar nenhum.
- Toda alteração fica registrada na tabela `alteracoes` com quem fez e quando.

## Como funciona

- As mudanças aparecem na hora para a outra pessoa, com um aviso de quem alterou e o quê.
- Sem internet, o app abre com a última cópia e envia as alterações quando a conexão volta.
- Em **Cadastros > Importar dados** dá para trazer o que já foi lançado na planilha antiga ou numa cópia de segurança.
- O projeto gratuito do Supabase pausa depois de 7 dias sem nenhum uso; se acontecer, é só entrar no painel do Supabase e clicar em **Restore**.

## Instalador para Windows

Cada versão nova gera automaticamente **Escala-5x2-Instalador.exe** na página [Releases](../../releases). Não precisa de administrador. Como o instalador não tem assinatura digital paga, o Windows pode mostrar "O Windows protegeu o computador": clique em **Mais informações** e depois em **Executar assim mesmo**.

Os alertas seguem a regra 5x2 (EC 141/2026) e não substituem o contador nem a convenção coletiva.

## Testes automáticos

A pasta `tests/` tem 109 testes que conferem os cálculos (saída prevista, hora extra, banco de horas, saldo entre semanas, limites de 44h, 42h e 40h, alertas de descanso, intervalo e folgas), o texto do WhatsApp, a planilha, as telas no celular e no computador (claro e escuro) e o login, a sincronização, o modo sem internet e a importação com um Supabase de teste. Eles rodam sozinhos no GitHub a cada mudança (aba Actions, "Testes"). Para rodar no computador:

```
npm install
npx playwright install chromium
npm test
```
