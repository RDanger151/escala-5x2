# Escala 5x2

App de escala semanal 5x2: quem folga em cada dia, entrada e saída, hora extra, banco de horas e o histórico de todas as semanas. Funciona no navegador, pode ser instalado no computador ou no celular, e guarda os dados num banco Supabase (gratuito) protegido por e-mail e senha.

- **App no navegador:** https://rdanger151.github.io/escala-5x2/
- **Instalador para Windows:** [Escala-5x2-Instalador.exe](../../releases/latest/download/Escala-5x2-Instalador.exe)

## Preparar o banco (uma vez só)

1. Crie uma conta grátis em [supabase.com](https://supabase.com) e um projeto novo, na região **South America (São Paulo)**.
2. No projeto, abra **SQL Editor**, cole o conteúdo de [`supabase/configurar.sql`](supabase/configurar.sql) (é o mesmo código do botão "Copiar código SQL" do app), troque os dois e-mails e nomes no final e clique em **Run**. Cada e-mail entra uma vez só. O aviso de "destructive operations" é normal.
3. Em **Authentication > Users > Add user**, crie as duas pessoas com e-mail e senha (mínimo de 10 caracteres), marcando **Auto Confirm User**.
4. Em **Authentication > Sign In / Providers**: desligue **Allow new users to sign up** e deixe ligados **Confirm email** e **Secure email change**.
5. Em **Project Settings > API Keys**, copie o **Project URL** e a chave **publishable** (ou anon). No app, cole os dois, depois o e-mail e a senha, e clique em **Entrar**.

**Já tinha configurado antes?** Rode o `supabase/configurar.sql` inteiro de novo no SQL Editor, com os mesmos e-mails no final. Ele atualiza as permissões, liga cada membro ao seu login e não apaga nada.

**Usava a planilha antiga (Google Sheets)?** O app não importa mais por ela. No Apps Script da planilha, vá em **Implantar > Gerenciar implantações > Arquivar**, para o link antigo parar de funcionar.

## Segurança

- Cada membro fica ligado ao próprio login (não só ao e-mail), e só entra quem tem o e-mail confirmado. Sem estar na tabela `membros`, ninguém lê nem altera nada, nem com a chave pública (regras RLS no banco).
- Quem alterou e quando é gravado pelo próprio banco, a partir do login; o aparelho não consegue fingir ser outra pessoa.
- Cada mudança guarda a versão anterior do registro por 180 dias (tabela `registros_versoes`), para desfazer um erro.
- O app tem política de segurança de conteúdo (CSP): só roda o código do próprio app e só conversa com o Supabase.
- A cópia guardada no aparelho (para funcionar sem internet) fica criptografada (AES-256) com uma chave que não sai do aparelho. **Sair** apaga tudo, e depois de 14 dias sem abrir o app é preciso entrar de novo.
- A notificação do sistema diz só "A escala foi alterada", sem nomes.
- A chave pública pode ficar no app; a chave secreta (`service_role` / secret) nunca deve ser colada em lugar nenhum.

## Dados pessoais (LGPD)

O app guarda nome, função, horários, férias, faltas e atestados dos funcionários. Avise os funcionários de que a escala é registrada e para quê, guarde só "atestado" (nunca o CID ou o motivo), deixe o projeto na região São Paulo e apague o que não for mais necessário. As **cópias de segurança** baixadas ficam sem criptografia: guarde-as em lugar protegido e apague as antigas.

## Como funciona

- As mudanças aparecem na hora para a outra pessoa, com um aviso de quem alterou e o quê.
- Sem internet, o app abre com a última cópia e envia as alterações quando a conexão volta.
- Em **Cadastros > Importar dados** dá para trazer uma cópia de segurança.
- O projeto gratuito do Supabase pausa depois de 7 dias sem nenhum uso; se acontecer, é só entrar no painel do Supabase e clicar em **Restore**.

## Instalador para Windows

Cada versão nova gera automaticamente **Escala-5x2-Instalador.exe** na página [Releases](../../releases). Não precisa de administrador. Como o instalador não tem assinatura digital paga, o Windows pode mostrar "O Windows protegeu o computador". Baixe só deste endereço e, então, clique em **Mais informações** e depois em **Executar assim mesmo**. Cada versão traz o arquivo `SHA256.txt` com a impressão digital do instalador. As ferramentas do GitHub usadas para gerá-lo estão fixadas por versão exata (SHA) e as bibliotecas travadas (`Cargo.lock`, `package-lock.json`).

Os alertas seguem a regra 5x2 (EC 141/2026) e não substituem o contador nem a convenção coletiva.

## Testes automáticos

A pasta `tests/` tem testes que conferem os cálculos (saída prevista, hora extra, banco de horas, saldo entre semanas, limites de 44h, 42h e 40h, alertas de descanso, intervalo e folgas), o texto do WhatsApp, a planilha, as telas no celular e no computador (claro e escuro), o login, a sincronização, o modo sem internet, a criptografia da cópia local e a importação com um Supabase de teste. A pasta `tests/banco/` testa o `configurar.sql` num PostgreSQL de verdade: instalação nova, migração da versão antiga e quem pode ler ou alterar o quê. Tudo roda sozinho no GitHub a cada mudança (aba Actions, "Testes"). Para rodar no computador:

```
npm ci
npx playwright install chromium
npm test
```
