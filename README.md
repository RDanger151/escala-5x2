# Escala 5x2

App de escala semanal 5x2: quem folga em cada dia, entrada e saída, hora extra, banco de horas e o histórico de todas as semanas. Funciona no navegador, pode ser instalado no computador ou no celular e guarda os dados numa planilha Google que é sua, de graça.

## Como usar

1. Abra o link do app (GitHub Pages deste repositório).
2. Na primeira vez, o app mostra 5 passos para ligar a uma planilha Google:
   - crie uma planilha nova;
   - em **Extensões > Apps Script**, cole o código de [`apps-script/Codigo.gs`](apps-script/Codigo.gs) (o app também tem um botão para copiá-lo);
   - rode a função `configurar` uma vez e anote o **código de acesso** que aparece no registro;
   - em **Implantar > Nova implantação > App da Web**, escolha *Executar como: Eu* e *Quem pode acessar: Qualquer pessoa*, e copie o link que termina em `/exec`;
   - cole o link, o código e o seu nome no app.
3. A segunda pessoa só abre o link e faz o último passo, com o mesmo link e o mesmo código.

## Instalar

- **Computador (Chrome ou Edge):** botão **Instalar app** no topo, ou o ícone de instalar na barra de endereço.
- **Android:** menu do Chrome > *Instalar app*.
- **iPhone:** Safari > Compartilhar > *Adicionar à Tela de Início*.

## Como os dados ficam guardados

- A planilha tem as abas `func`, `turnos`, `escalas` e `alteracoes` (quem mudou o quê e quando).
- O app guarda uma cópia no aparelho para abrir rápido e continuar funcionando sem internet; as alterações são enviadas quando a conexão volta.
- A cada 20 segundos o app confere se a outra pessoa mudou algo e mostra um aviso com o nome e o que foi alterado.
- O código de acesso fica só na planilha e no aparelho de quem usa; nenhum dado fica neste repositório.

## Limites e como crescer

- O Apps Script gratuito atende com folga algumas pessoas e algumas dezenas de funcionários.
- Para muitas empresas ou muitos usuários editando ao mesmo tempo, o próximo passo é trocar a planilha por um banco (por exemplo Supabase, que tem plano gratuito) com login por pessoa. A tela continua a mesma: só a parte de sincronização em `index.html` muda.

Os alertas seguem a regra 5x2 (EC 141/2026) e não substituem o contador nem a convenção coletiva.

## Instalador para Windows

Cada versão nova (tag `v*`) gera automaticamente o arquivo **Escala-5x2-Instalador.exe** na página [Releases](../../releases). O instalador leva o app dentro, então funciona sem depender do link do GitHub Pages; os dados continuam na planilha Google de quem usa.

- Não precisa de administrador: instala só para o usuário do Windows.
- Como o instalador não tem assinatura digital paga, o Windows pode mostrar "O Windows protegeu o computador". Clique em **Mais informações** e depois em **Executar assim mesmo**.
- Para gerar uma versão nova: altere o app, suba a versão em `src-tauri/tauri.conf.json` e crie uma tag, por exemplo `v1.0.1`.
