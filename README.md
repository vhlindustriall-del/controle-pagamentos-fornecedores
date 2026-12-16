# Controle de Pagamentos Parciais a Fornecedores (Pagamentos em Carteira)

Aplicativo web responsivo (*mobile-first*, otimizado para celular e PC) para controle de dívidas com fornecedores e baixas parciais em carteira, integrado ao **Google Sheets** (`Controle Pagamentos Fornecedores`) via **Google Apps Script**, com suporte a **Servidor Local CSV** (`server.ps1`), **Modo Demo Local** (`localStorage`) e **Controle de Acesso por Usuário**.

## Estrutura do Projeto

- `index.html` — Tela de login, dashboard resumo, filtros, listagem (Cartões/Lista), menu sanduíche (`☰`) e modais
- `css/variables.css` — Variáveis de tema claro/escuro
- `css/styles.css` — Layout responsivo (*mobile-first*, *bottom-sheets* no celular e estilos `@media print`)
- `js/config.js` — URL padrão do Google Apps Script (`DEFAULT_API_URL`) e chaves de armazenamento local
- `js/utils.js` — Formatação BRL (`R$ 1.250,00`), datas `DD/MM/AAAA`, hash `SHA-256` e parser/exportador CSV
- `js/api.js` — Comunicação com Google Apps Script (`GET`/`POST` sem cache), Servidor Local CSV e Modo Demo
- `js/store.js` — Estado da aplicação, permissões (`admin` / `padrao`), filtros e cálculos do Dashboard
- `js/ui.js` — Renderização em Cartões ou Lista, barras de progresso, extrato detalhado e lista de usuários
- `js/app.js` — Autenticação, *auto-sync* (15s e ao focar aba), impressão, WhatsApp e validações
- `apps-script/Code.gs` — API REST em Google Apps Script para as abas `Dividas`, `Pagamentos` e `Usuarios`
- `server.ps1` / `iniciar-local.bat` — Servidor HTTP local em PowerShell com leitura/gravação direta em arquivos CSV

## Controle de Acesso e Usuários

- **Login inicial:** Usuário **`admin`** e senha **`admin123`** *(altere a senha após o primeiro acesso no Gerenciador de Usuários)*.
- **Manter-me conectado neste aparelho:** Salva a sessão no `localStorage` (ou apenas na aba atual via `sessionStorage` se desmarcado).
- **Níveis de acesso:**
  - `admin` (**Acesso Total**): Cadastra, edita e exclui dívidas; registra e exclui pagamentos; acessa Configurações e o **Gerenciador de Usuários**.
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
Suba para um repositório público no GitHub os arquivos do app (`index.html`, `README.md`, `css/`, `js/` e opcionalmente `apps-script/`). Ative **Settings → Pages → Deploy from a branch (`main` / `/ (root)`)**.

> **Nota:** Não envie arquivos locais com dados reais (`*.csv`, `*.gsheet`) ou scripts locais (`server.ps1`, `iniciar-local.bat`) para repositórios públicos.

## Funcionalidades

- **Dashboard Resumo:** Total Geral em Dívidas, Total Já Amortizado (% amortizado) e Saldo Devedor Total, em layout compacto para celular e 3 colunas no PC.
- **Visualização Cartões / Lista & Filtros:** Alternância entre visualização em cartões ou lista compacta, busca por fornecedor/descrição e filtros por status (*Todos*, *Em Aberto*, *Pago Parcialmente*, *Quitado*).
- **CRUD Completo de Dívidas:** Cadastro com `ID_Divida` sequencial (`DIV-002`, ...), edição (impedindo reduzir o total abaixo do valor já pago) e exclusão em cascata dos pagamentos vinculados.
- **Baixa de Pagamento Parcial:** Geração automática de `ID_Pagamento` (`PAG-002`, ...), data padrão hoje, forma padrão *Carteira/Dinheiro* e **Trava de Segurança** dupla (frontend e backend) bloqueando valores `<= 0` ou maiores que o `Saldo_Devedor`.
- **Extrato Detalhado, WhatsApp & Impressão:** Barra de progresso, mensagem de quitação quando quitada, histórico cronológico com exclusão de lançamentos, botões **Copiar Extrato**, **Enviar WhatsApp** e **Imprimir** (na tela principal e no extrato com identificação do fornecedor).
- **Sincronização Automática & Tema:** Atualização automática a cada 15 segundos e ao retornar para a aba, além de tema claro/escuro persistido no navegador.
