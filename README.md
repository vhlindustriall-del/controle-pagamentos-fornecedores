# Controle de Pagamentos Parciais a Fornecedores (Pagamentos em Carteira)

Aplicativo web responsivo (*mobile-first*) para controle de dívidas com fornecedores e baixas parciais em carteira, integrado ao **Google Sheets** (`Controle Pagamentos Fornecedores`) via **Google Apps Script**, com suporte adicional a **Modo Demo Local** e **Importação/Exportação CSV**.

## Estrutura do Projeto

- `index.html` — Interface principal (Dashboard, filtros, lista de dívidas e modais)
- `css/variables.css` — Variáveis de tema claro/escuro
- `css/styles.css` — Estilos responsivos (*mobile-first* com *bottom-sheet* em telas pequenas)
- `js/config.js` — Persistência de configurações e URL da API
- `js/utils.js` — Formatação BRL (`R$ 1.250,00`), datas `DD/MM/AAAA` e parser/exportador CSV
- `js/api.js` — Comunicação com Google Apps Script (`GET`/`POST`) + Modo Demo Local
- `js/store.js` — Estado da aplicação, filtros e cálculos do Dashboard
- `js/ui.js` — Renderização dos cards, barras de progresso e extrato detalhado
- `js/app.js` — Eventos, validações (incluindo trava de segurança) e inicialização
- `apps-script/Code.gs` — API REST em Google Apps Script para a planilha Google Sheets

## Como Conectar ao Google Sheets

1. Abra a planilha **`Controle Pagamentos Fornecedores`** no Google Sheets.
2. Acesse **Extensões → Apps Script**.
3. Substitua o conteúdo padrão pelo código do arquivo [`apps-script/Code.gs`](apps-script/Code.gs) e salve.
4. Clique em **Implantar → Nova implantação**.
5. Em **Tipo**, selecione **App da Web**:
   - **Executar como:** `Eu`
   - **Quem pode acessar:** `Qualquer pessoa`
6. Autorize o script e copie a **URL do App da Web** (`https://script.google.com/macros/s/.../exec`).
7. Abra o aplicativo web, clique no ícone de **Configurações** (engrenagem no topo) ou no selo **Modo Demo Local**, cole a URL e clique em **Salvar e Conectar**.

> **Importante:** Como o navegador bloqueia ES Modules (`type="module"`) quando abertos via `file://`, hospede os arquivos em qualquer servidor estático (GitHub Pages, Vercel, Netlify, Live Server do VS Code, etc.) para executar no navegador ou no celular.

## Funcionalidades Implementadas

- **Dashboard Resumo:** Total Geral em Dívidas, Total Já Amortizado (% amortizado) e Saldo Devedor Total.
- **Filtros Rápidos & Busca:** Filtro por status (*Todos*, *Em Aberto*, *Pago Parcialmente*, *Quitado*) e busca por fornecedor/descrição.
- **Cadastro de Nova Dívida:** Geração automática de `ID_Divida` sequencial (`DIV-002`, `DIV-003`...) e extensão automática das fórmulas nas colunas `F`, `G` e `H` da aba `Dividas`.
- **Baixa de Pagamento Parcial:** Geração automática de `ID_Pagamento` (`PAG-002`...), data padrão hoje, forma padrão *Carteira/Dinheiro* e **Trava de Segurança** dupla (frontend e backend) bloqueando valores `<= 0` ou maiores que o `Saldo_Devedor`.
- **Extrato Detalhado e Barra de Progresso:** Percentual quitado em cada card, histórico cronológico de pagamentos vinculados e exclusão de lançamentos incorretos.
- **Tema Claro / Escuro & CSV:** Alternância de tema persistida no navegador e importação/exportação de `Controle Pagamentos Fornecedores.csv`.
