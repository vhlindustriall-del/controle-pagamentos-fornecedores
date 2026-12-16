# Controle de Pagamentos Parciais a Fornecedores (Pagamentos em Carteira)

Aplicativo web responsivo (*mobile-first*, otimizado para celular e PC) para controle de dívidas com fornecedores e baixas parciais em carteira, integrado ao **Google Sheets** (`Controle Pagamentos Fornecedores`) via **Google Apps Script**, com suporte a **Servidor Local CSV** (`server.ps1`), **Modo Demo Local** (`localStorage`) e **Controle de Acesso por Usuário**.

## Estrutura do Projeto

- `index.html` — Tela de login (com logo VHL), painel superior fixo, área de rolagem independente, menu sanduíche (`☰`) e modais
- `manifest.webmanifest` — Manifesto Web App (PWA) para atalho na tela inicial do celular
- `assets/logo-vhl.png` / `assets/icon-vhl.svg` / `assets/icon-vhl-192.png` / `assets/icon-vhl-512.png` — Logo de login e ícones do app/atalho
- `css/variables.css` — Paleta de cores (tema claro/escuro com identidade azul marinho VHL e alto contraste)
- `css/styles.css` — Layout responsivo (*mobile-first*, *bottom-sheets* no celular e estilos `@media print` para relatório e extrato)
- `js/config.js` — URL padrão do Google Apps Script (`DEFAULT_API_URL`) e chaves de armazenamento local
- `js/utils.js` — Formatação BRL (`R$ 1.250,00`), datas `DD/MM/AAAA`, hash `SHA-256`, parser CSV (`;` / `,`) e gerador de modelo CSV
- `js/api.js` — Comunicação com Google Apps Script (`GET`/`POST` sem cache), Servidor Local CSV e Modo Demo
- `js/store.js` — Estado da aplicação, permissões (`admin` / `padrao`), fornecedores, filtros e cálculos do Dashboard
- `js/ui.js` — Renderização em Cartões ou Lista, barras de progresso, resumo discreto no rodapé, relatório de impressão, extrato detalhado, fornecedores e usuários
- `js/app.js` — Autenticação, *auto-sync* (15s e ao focar aba), importação CSV em lote, impressão, WhatsApp e validações
- `apps-script/Code.gs` — API REST otimizada em Google Apps Script para as abas `Dividas`, `Pagamentos`, `Fornecedores`, `Usuarios` e `Backups`
- `server.ps1` / `iniciar-local.bat` — Servidor HTTP local em PowerShell com leitura/gravação direta em arquivos CSV

## Controle de Acesso e Usuários

- **Login inicial:** Usuário **`admin`** e senha **`admin123`** *(altere a senha após o primeiro acesso no Gerenciador de Usuários)*.
- **Manter-me conectado neste aparelho:** Marcado por padrão; salva a sessão no `localStorage` (ou apenas na aba atual via `sessionStorage` se desmarcado).
- **Níveis de acesso:**
  - `admin` (**Acesso Total**): Cadastra, edita e exclui dívidas; cadastra fornecedores; importa CSV em lote; registra e exclui pagamentos; acessa Configurações e o **Gerenciador de Usuários**.
  - `padrao` (**Somente Visualizar**): Visualiza dashboard, dívidas, extratos, impressão e compartilhamento (sem botões nem permissão de alteração).

## Como Conectar ao Google Sheets

1. Abra a planilha **`Controle Pagamentos Fornecedores`** no Google Sheets.
2. Acesse **Extensões → Apps Script**.
3. Cole o conteúdo de [`apps-script/Code.gs`](apps-script/Code.gs) e salve (`Ctrl + S`).
4. Clique em **Implantar → Nova implantação** (ou **Gerenciar implantações → Editar → Versão: Nova versão**):
   - **Tipo:** `App da Web`
   - **Executar como:** `Eu`
   - **Quem pode acessar:** `Qualquer pessoa`
5. Copie a URL terminada em `/exec` e configure em `DEFAULT_API_URL` no arquivo [`js/config.js`](js/config.js) (ou pela tela **Configurações** no menu `☰`).

## Como Executar

### 1. Localmente no Windows (com CSV ou Google Sheets)
Dê um duplo clique em **`iniciar-local.bat`** para iniciar o servidor em `http://localhost:8080/` e abrir o app no navegador.

### 2. Na Nuvem (GitHub Pages)
Suba para um repositório público no GitHub os arquivos do app (`index.html`, `manifest.webmanifest`, `README.md`, `assets/`, `css/`, `js/` e opcionalmente `apps-script/`). Ative **Settings → Pages → Deploy from a branch (`main` / `/ (root)`)**.

> **Nota:** Não envie arquivos locais com dados reais (`*.csv`, `*.gsheet`) ou scripts locais (`server.ps1`, `iniciar-local.bat`) para repositórios públicos.

## Funcionalidades

- **Painel Fixo e Dashboard Dinâmico:** Cabeçalho, os 3 indicadores do Dashboard (*Total Dívidas*, *Amortizado*, *Saldo Devedor*) na mesma linha — atualizados em tempo real conforme os filtros aplicados — e controles fixos no topo, com rolagem independente apenas na lista de dívidas.
- **Filtros de Status e Período em Menu Sanduíche:** Posicionados à esquerda da busca por fornecedor/descrição, com filtro por **Status** (*Todos*, *Em Aberto*, *Pago Parcialmente*, *Quitado*) e filtro por **Período de Vencimento** (*Todo o período*, *Hoje*, *Últimos 7 dias*, *Este mês*, *Mês passado* e *Período personalizado*).
- **Resumo Discreto no Rodapé:** Quando há busca ou filtro ativo, exibe no rodapé a quantidade de lançamentos filtrados, total pago e total em aberto.
- **Cadastro de Fornecedores:** Gerenciamento de fornecedores com nome, contato, telefone e observação (com preenchimento automático no cadastro de dívidas e exibição do contato no extrato).
- **Cadastro de Dívidas com Parcelamento:** Geração sequencial (`DIV-002`, ...) com opção de parcelamento (ex.: 3x, 5x, até 60x) e intervalo em dias, criando automaticamente todas as parcelas em lote.
- **Importação em Lote via Modelo CSV:** Em `☰` → **Importar / Exportar CSV**, permite baixar o modelo (`modelo-importacao-dividas.csv`), preencher no Excel/Planilhas e importar em lote diretamente para a base.
- **Baixa de Pagamento Parcial:** Geração automática de `ID_Pagamento` (`PAG-002`, ...), data padrão hoje, forma padrão *Carteira/Dinheiro* e **Trava de Segurança** dupla (frontend e backend) bloqueando valores `<= 0` ou maiores que o `Saldo_Devedor`.
- **Extrato Detalhado, WhatsApp & Impressão:** Barra de progresso, mensagem de quitação quando quitada, histórico cronológico com exclusão de lançamentos, **Copiar Extrato**, **Enviar WhatsApp** e **Imprimir** (relatório tabular simples na tela principal sem os cards do dashboard, e extrato detalhado com identificação do fornecedor).
- **Backup & Restauração (Automático e Manual):** Em `☰` → **Backup & Restauração** (somente `admin`), permite gerar backups manuais, programar backups automáticos por período (*Diário*, *Semanal*, *Quinzenal* ou *Mensal*), baixar/restaurar arquivos `.json` e restaurar qualquer ponto salvo diretamente na base. Mantém automaticamente apenas os **últimos 7 backups**, com contador cíclico `(1/7)` a `(7/7)` (ao atingir `7/7`, avisa que o próximo excluirá o mais antigo e reiniciará o ciclo). Também inclui a função `backupAgendadoAutomatico()` no `Code.gs` para execução automática via **Acionador por tempo** no Google Apps Script mesmo com o app fechado, além de bloqueio de concorrência (`LockService`) aplicado apenas em escrita para nunca travar o login.
- **Sincronização Automática & Tema:** Atualização automática a cada 15 segundos e ao retornar para a aba, além de tema claro/escuro persistido no navegador.
