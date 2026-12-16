import { getApiUrl, isLocalCsvServer, isOnlineMode } from './config.js?v=29';
import { getDashboardSummary, getFilteredDividas, getPagamentosByDivida, isAdmin, store } from './store.js?v=31';
import { escapeHTML, formatBRL } from './utils.js?v=29';

function statusBadgeClass(status) {
  if (status === 'Quitado') return 'badge badge--paid';
  if (status === 'Pago Parcialmente') return 'badge badge--partial';
  return 'badge badge--open';
}

export function renderConnectionBadge() {
  const badge = document.getElementById('btn-connection-badge');
  const label = document.getElementById('connection-label');
  const online = isOnlineMode();

  badge.classList.toggle('online', online);
  if (getApiUrl()) {
    label.textContent = 'Google Sheets Conectado';
  } else if (isLocalCsvServer()) {
    label.textContent = 'CSV Local Conectado';
  } else {
    label.textContent = 'Modo Demo Local';
  }
}

export function renderDashboard() {
  const summary = getDashboardSummary();
  document.getElementById('kpi-total-dividas').textContent = formatBRL(summary.totalDividas);
  document.getElementById('kpi-total-pago').textContent = formatBRL(summary.totalPago);
  document.getElementById('kpi-saldo-devedor').textContent = formatBRL(summary.saldoDevedor);

  document.getElementById('kpi-count-dividas').textContent =
    `${summary.countTotal} ${summary.countTotal === 1 ? 'dívida' : 'dívidas'}`;
  document.getElementById('kpi-percent-pago').textContent =
    `${summary.percentPago.toFixed(1).replace('.', ',')}% amortizado`;
  document.getElementById('kpi-count-aberto').textContent =
    `${summary.countPendentes} ${summary.countPendentes === 1 ? 'pendente' : 'pendentes'}`;
}

export function renderFilterFooterSummary(items) {
  const footer = document.getElementById('filter-footer-summary');
  if (!footer) return;

  const hasFilter = store.searchQuery.trim() !== '' || store.filterStatus !== 'Todos' || store.filterPeriod !== 'all';
  if (!hasFilter) {
    footer.classList.add('hidden');
    footer.innerHTML = '';
    return;
  }

  let totalPago = 0;
  let totalAberto = 0;
  for (const d of items) {
    totalPago += Number(d.totalPago) || 0;
    totalAberto += Number(d.saldoDevedor) || 0;
  }

  const countLabel = `${items.length} ${items.length === 1 ? 'lançamento' : 'lançamentos'}`;
  footer.innerHTML = `
    <span>Resumo do filtro: <strong>${countLabel}</strong></span>
    <div class="filter-footer-metrics">
      <span>Pago: <strong class="metric-paid">${formatBRL(totalPago)}</strong></span>
      <span>Em aberto: <strong class="metric-open">${formatBRL(totalAberto)}</strong></span>
    </div>
  `;
  footer.classList.remove('hidden');
}

export function renderPrintReport(items) {
  const report = document.getElementById('print-report');
  if (!report) return;

  const now = new Date();
  const dateStr = now.toLocaleDateString('pt-BR') + ' ' + now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const filters = [];
  if (store.filterStatus !== 'Todos') filters.push(`Status: ${store.filterStatus}`);
  if (store.filterPeriod !== 'all') {
    const label = document.getElementById('period-filter-label')?.textContent || store.filterPeriod;
    filters.push(`Período: ${label}`);
  }
  if (store.searchQuery.trim()) filters.push(`Busca: "${store.searchQuery.trim()}"`);
  const filterInfo = filters.length > 0 ? filters.join(' | ') : 'Todos os registros';

  let sumOriginal = 0;
  let sumPago = 0;
  let sumSaldo = 0;

  const rowsHtml = items.length === 0
    ? `<tr><td colspan="8" style="text-align:center;padding:16px;">Nenhum registro encontrado.</td></tr>`
    : items.map((d) => {
        sumOriginal += Number(d.valorTotal) || 0;
        sumPago += Number(d.totalPago) || 0;
        sumSaldo += Number(d.saldoDevedor) || 0;
        return `
          <tr>
            <td>${escapeHTML(d.idDivida)}</td>
            <td><strong>${escapeHTML(d.fornecedor)}</strong></td>
            <td>${escapeHTML(d.descricao)}</td>
            <td>${escapeHTML(d.dataCompra)}</td>
            <td class="num">${formatBRL(d.valorTotal)}</td>
            <td class="num">${formatBRL(d.totalPago)}</td>
            <td class="num">${formatBRL(d.saldoDevedor)}</td>
            <td>${escapeHTML(d.status)}</td>
          </tr>
        `;
      }).join('');

  report.innerHTML = `
    <div class="print-report-header">
      <div>
        <h2>Relatório de Pagamentos a Fornecedores</h2>
        <div style="font-size:10px;color:#475569;margin-top:2px;">Filtro: ${escapeHTML(filterInfo)}</div>
      </div>
      <div class="print-report-meta">
        <div>Emitido em ${escapeHTML(dateStr)}</div>
        <div>${items.length} ${items.length === 1 ? 'registro' : 'registros'}</div>
      </div>
    </div>
    <table class="print-report-table">
      <thead>
        <tr>
          <th>ID</th>
          <th>Fornecedor</th>
          <th>Descrição</th>
          <th>Vencimento</th>
          <th class="num">Original</th>
          <th class="num">Pago</th>
          <th class="num">Saldo</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
      <tfoot>
        <tr>
          <td colspan="4">Totais do Relatório (${items.length} ${items.length === 1 ? 'lançamento' : 'lançamentos'})</td>
          <td class="num">${formatBRL(sumOriginal)}</td>
          <td class="num">${formatBRL(sumPago)}</td>
          <td class="num">${formatBRL(sumSaldo)}</td>
          <td></td>
        </tr>
      </tfoot>
    </table>
  `;
}

export function renderDebtsList() {
  const container = document.getElementById('debts-container');
  const items = getFilteredDividas();
  const isList = store.viewMode === 'list';

  container.classList.toggle('debts-list--list', isList);
  renderFilterFooterSummary(items);
  renderPrintReport(items);

  if (items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p><strong>Nenhuma dívida encontrada</strong></p>
        <p>Tente ajustar os filtros de status/busca ou cadastre uma nova dívida.</p>
      </div>
    `;
    return;
  }

  if (isList) {
    container.innerHTML = items.map((d) => {
      const pct = d.valorTotal > 0 ? Math.min(100, Math.round((d.totalPago / d.valorTotal) * 100)) : 0;
      const isQuitado = d.status === 'Quitado';

      return `
        <article class="debt-row" data-id="${escapeHTML(d.idDivida)}">
          <div class="debt-row-main" data-action="extrato" data-id="${escapeHTML(d.idDivida)}">
            <div class="debt-row-title">
              <span class="id-tag">${escapeHTML(d.idDivida)}</span>
              <strong>${escapeHTML(d.fornecedor)}</strong>
              <span class="${statusBadgeClass(d.status)}">${escapeHTML(d.status)}</span>
            </div>
            <div class="debt-row-sub">${escapeHTML(d.descricao)} • Vencimento: ${escapeHTML(d.dataCompra)} (${pct}% pago)</div>
          </div>

          <div class="progress-wrap">
            <div class="progress-labels">
              <span>Pago</span>
              <span>${pct}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill ${isQuitado ? 'progress-fill--paid' : ''}" style="width: ${pct}%"></div>
            </div>
          </div>

          <div class="debt-row-values">
            <div><span>Total: </span><strong>${formatBRL(d.valorTotal)}</strong></div>
            <div><span>Saldo: </span><strong style="color:var(--primary)">${formatBRL(d.saldoDevedor)}</strong></div>
          </div>

          <div class="debt-row-actions">
            <button type="button" class="btn btn-outline" data-action="extrato" data-id="${escapeHTML(d.idDivida)}">Extrato</button>
            ${isAdmin() ? `<button type="button" class="btn btn-success" data-action="pagar" data-id="${escapeHTML(d.idDivida)}" ${isQuitado ? 'disabled' : ''}>
              ${isQuitado ? 'Quitado' : 'Pagar'}
            </button>` : ''}
          </div>
        </article>
      `;
    }).join('');
    return;
  }

  container.innerHTML = items.map((d) => {
    const pct = d.valorTotal > 0 ? Math.min(100, Math.round((d.totalPago / d.valorTotal) * 100)) : 0;
    const isQuitado = d.status === 'Quitado';

    return `
      <article class="debt-card" data-id="${escapeHTML(d.idDivida)}">
        <div class="debt-card-header" data-action="extrato" data-id="${escapeHTML(d.idDivida)}">
          <div>
            <h3 class="debt-supplier">${escapeHTML(d.fornecedor)}</h3>
            <div class="debt-meta">
              <span class="id-tag">${escapeHTML(d.idDivida)}</span>
              <span>Vencimento: ${escapeHTML(d.dataCompra)}</span>
            </div>
          </div>
          <span class="${statusBadgeClass(d.status)}">${escapeHTML(d.status)}</span>
        </div>

        <p class="debt-desc" data-action="extrato" data-id="${escapeHTML(d.idDivida)}">${escapeHTML(d.descricao)}</p>

        <div class="progress-wrap">
          <div class="progress-labels">
            <span>Progresso da quitação</span>
            <span>${pct}%</span>
          </div>
          <div class="progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="progress-fill ${isQuitado ? 'progress-fill--paid' : ''}" style="width: ${pct}%"></div>
          </div>
        </div>

        <div class="debt-amounts">
          <div class="amount-item">
            <span>Original</span>
            <strong>${formatBRL(d.valorTotal)}</strong>
          </div>
          <div class="amount-item amount-item--paid">
            <span>Já Pago</span>
            <strong>${formatBRL(d.totalPago)}</strong>
          </div>
          <div class="amount-item amount-item--balance">
            <span>Saldo</span>
            <strong>${formatBRL(d.saldoDevedor)}</strong>
          </div>
        </div>

        <div class="debt-actions">
          <button type="button" class="btn btn-outline" data-action="extrato" data-id="${escapeHTML(d.idDivida)}">
            Extrato
          </button>
          ${isAdmin() ? `<button type="button" class="btn btn-success" data-action="pagar" data-id="${escapeHTML(d.idDivida)}" ${isQuitado ? 'disabled' : ''}>
            ${isQuitado ? 'Quitado' : 'Pagar'}
          </button>` : ''}
        </div>
      </article>
    `;
  }).join('');
}

export function renderExtratoModal(idDivida) {
  const divida = store.dividas.find((d) => d.idDivida === idDivida);
  if (!divida) return;

  const pagamentos = getPagamentosByDivida(idDivida);
  const pct = divida.valorTotal > 0 ? Math.min(100, Math.round((divida.totalPago / divida.valorTotal) * 100)) : 0;
  const isQuitado = divida.status === 'Quitado';
  const fornInfo = store.fornecedores.find(
    (f) => f.nome.toLowerCase() === divida.fornecedor.toLowerCase()
  );
  const fornContactLine = fornInfo
    ? [fornInfo.contato ? `Contato: ${fornInfo.contato}` : '', fornInfo.telefone ? `Tel: ${fornInfo.telefone}` : '']
        .filter(Boolean)
        .join(' • ')
    : '';

  document.getElementById('modal-ext-title').textContent = divida.fornecedor;
  document.getElementById('ext-subtitle').textContent = `${divida.idDivida} • Vencimento: ${divida.dataCompra}`;

  const historyHtml = pagamentos.length === 0
    ? `<div class="empty-state"><p>Nenhum pagamento parcial registrado para esta dívida ainda.</p></div>`
    : pagamentos.map((p) => `
      <div class="history-item">
        <div class="history-info">
          <div class="history-top">
            <span class="id-tag">${escapeHTML(p.idPagamento)}</span>
            <span class="history-amount">${formatBRL(p.valorPago)}</span>
          </div>
          <div class="history-meta">
            ${escapeHTML(p.dataPagamento)} • ${escapeHTML(p.formaPagamento)}
          </div>
          ${p.observacao ? `<div class="history-obs">${escapeHTML(p.observacao)}</div>` : ''}
        </div>
        ${isAdmin() ? `<button type="button" class="btn-danger-ghost" data-action="delete-pag" data-pag-id="${escapeHTML(p.idPagamento)}">
          Excluir
        </button>` : ''}
      </div>
    `).join('');

  document.getElementById('extrato-body').innerHTML = `
    <div class="print-only-header">Controle de Pagamentos — ${escapeHTML(divida.fornecedor)}</div>

    <div class="debt-mini-banner">
      <div class="debt-mini-top">
        <strong>${escapeHTML(divida.descricao)}</strong>
        <span class="${statusBadgeClass(divida.status)}">${escapeHTML(divida.status)}</span>
      </div>
      ${fornContactLine ? `<div class="history-meta">${escapeHTML(fornContactLine)}</div>` : ''}
      <div class="progress-wrap" style="margin-top:6px;">
        <div class="progress-labels">
          <span>Quitado</span>
          <span>${pct}%</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${isQuitado ? 'progress-fill--paid' : ''}" style="width:${pct}%"></div>
        </div>
      </div>
      <div class="debt-amounts" style="margin-top:8px;">
        <div class="amount-item">
          <span>Original</span>
          <strong>${formatBRL(divida.valorTotal)}</strong>
        </div>
        <div class="amount-item amount-item--paid">
          <span>Já Pago</span>
          <strong>${formatBRL(divida.totalPago)}</strong>
        </div>
        <div class="amount-item amount-item--balance">
          <span>Falta</span>
          <strong>${formatBRL(divida.saldoDevedor)}</strong>
        </div>
      </div>
    </div>

    ${isQuitado ? `<div class="alert-success" role="status">✅ Dívida quitada! Todo o saldo devedor foi pago.</div>` : ''}

    <div class="extrato-share-row">
      <button type="button" class="btn btn-outline" data-action="copy-extrato" data-id="${escapeHTML(divida.idDivida)}">
        📋 Copiar Extrato
      </button>
      <button type="button" class="btn btn-whatsapp" data-action="whatsapp-extrato" data-id="${escapeHTML(divida.idDivida)}">
        💬 Enviar WhatsApp
      </button>
      <button type="button" class="btn btn-outline btn-print-extrato" data-action="print-extrato" data-id="${escapeHTML(divida.idDivida)}">
        🖨️ Imprimir
      </button>
    </div>

    ${isAdmin() ? `
      <div class="extrato-share-row" style="grid-template-columns: 1fr 1fr;">
        <button type="button" class="btn btn-outline" data-action="edit-divida" data-id="${escapeHTML(divida.idDivida)}">
          ✏️ Editar Dívida
        </button>
        <button type="button" class="btn btn-outline" style="color:var(--danger);border-color:var(--danger);" data-action="delete-divida" data-id="${escapeHTML(divida.idDivida)}">
          🗑️ Excluir Dívida
        </button>
      </div>
    ` : ''}

    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <strong style="font-size:0.92rem;">Histórico de Pagamentos (${pagamentos.length})</strong>
      ${isAdmin() && !isQuitado ? `<button type="button" class="btn btn-success" style="min-height:38px;padding:0 12px;font-size:0.84rem;" data-action="pagar-from-ext" data-id="${escapeHTML(divida.idDivida)}">+ Novo Pagamento</button>` : ''}
    </div>

    <div class="history-list">
      ${historyHtml}
    </div>

    <div class="print-only-footer">
      Controle de Pagamentos — Fornecedor: <strong>${escapeHTML(divida.fornecedor)}</strong>
    </div>
  `;
}

export function renderFornecedoresDatalist() {
  const dl = document.getElementById('fornecedores-datalist');
  if (!dl) return;
  const names = [...new Set([
    ...store.fornecedores.map((f) => f.nome),
    ...store.dividas.map((d) => d.fornecedor)
  ].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

  dl.innerHTML = names.map((n) => `<option value="${escapeHTML(n)}"></option>`).join('');
}

export function renderFornecedoresList() {
  const container = document.getElementById('fornecedores-list');
  if (!container) return;
  if (!store.fornecedores || store.fornecedores.length === 0) {
    container.innerHTML = `<div class="empty-state"><p>Nenhum fornecedor cadastrado ainda.</p></div>`;
    return;
  }

  container.innerHTML = store.fornecedores.map((f) => {
    const details = [f.contato ? `Contato: ${f.contato}` : '', f.telefone ? `Tel: ${f.telefone}` : '']
      .filter(Boolean)
      .join(' • ');
    return `
      <div class="history-item">
        <div class="history-info">
          <div class="history-top">
            <span class="id-tag">${escapeHTML(f.idFornecedor)}</span>
            <strong>${escapeHTML(f.nome)}</strong>
          </div>
          ${details ? `<div class="history-meta">${escapeHTML(details)}</div>` : ''}
          ${f.observacao ? `<div class="history-obs">${escapeHTML(f.observacao)}</div>` : ''}
        </div>
        <div class="user-actions-inline">
          <button type="button" class="btn btn-outline" style="min-height:34px;padding:0 10px;font-size:0.8rem;" data-forn-action="edit" data-forn-id="${escapeHTML(f.idFornecedor)}">Editar</button>
          <button type="button" class="btn-danger-ghost" data-forn-action="delete" data-forn-id="${escapeHTML(f.idFornecedor)}">Excluir</button>
        </div>
      </div>
    `;
  }).join('');
}

export function getBackupCycleCount(backups) {
  if (!Array.isArray(backups) || backups.length === 0) return 0;
  let maxNum = 0;
  for (const b of backups) {
    const m = String(b.idBackup || '').match(/(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  if (maxNum === 0) return Math.min(7, backups.length);
  return ((maxNum - 1) % 7) + 1;
}

export function renderBackupsList(backups) {
  const countLabel = document.getElementById('backups-count-label');
  const cycleCount = getBackupCycleCount(backups);
  if (countLabel) {
    countLabel.textContent = cycleCount === 7
      ? `(7/7 • próximo exclui o mais antigo e reinicia)`
      : `(${cycleCount}/7)`;
  }

  const container = document.getElementById('backups-list');
  if (!container) return;
  if (!backups || backups.length === 0) {
    container.innerHTML = `<div class="empty-state"><p>Nenhum backup salvo na base ainda.</p></div>`;
    return;
  }

  container.innerHTML = backups.map((b) => {
    const tipoClass = b.tipo === 'Automático' ? 'badge badge--paid' : 'badge badge--partial';
    return `
      <div class="history-item">
        <div class="history-info">
          <div class="history-top">
            <span class="id-tag">${escapeHTML(b.idBackup)}</span>
            <span class="${tipoClass}">${escapeHTML(b.tipo)}</span>
            <strong style="font-size:0.84rem;">${escapeHTML(b.dataHora)}</strong>
          </div>
          <div class="history-meta">${escapeHTML(b.resumo)} • por ${escapeHTML(b.usuario || '-')}</div>
        </div>
        <div class="user-actions-inline">
          <button type="button" class="btn btn-outline" style="min-height:34px;padding:0 10px;font-size:0.8rem;" data-bkp-action="restore" data-bkp-id="${escapeHTML(b.idBackup)}">Restaurar</button>
          <button type="button" class="btn-danger-ghost" data-bkp-action="delete" data-bkp-id="${escapeHTML(b.idBackup)}">Excluir</button>
        </div>
      </div>
    `;
  }).join('');
}

export function renderUsersList(users) {
  const container = document.getElementById('users-list');
  if (!users || users.length === 0) {
    container.innerHTML = `<div class="empty-state"><p>Nenhum usuário encontrado.</p></div>`;
    return;
  }

  container.innerHTML = users.map((u) => {
    const roleLabel = u.papel === 'admin' ? 'Admin (Total)' : 'Somente Visualizar';
    const roleClass = u.papel === 'admin' ? 'badge badge--paid' : 'badge badge--partial';
    const statusLabel = u.ativo ? 'Ativo' : 'Inativo';
    return `
      <div class="history-item">
        <div class="history-info">
          <div class="history-top">
            <strong>${escapeHTML(u.usuario)}</strong>
            <span class="${roleClass}">${roleLabel}</span>
            ${!u.ativo ? `<span class="badge badge--open">${statusLabel}</span>` : ''}
          </div>
          <div class="history-meta">Criado em: ${escapeHTML(u.criadoEm || '-')}</div>
        </div>
        <div class="user-actions-inline">
          <button type="button" class="btn btn-outline" style="min-height:34px;padding:0 10px;font-size:0.8rem;" data-user-action="edit" data-username="${escapeHTML(u.usuario)}">Editar</button>
          <button type="button" class="btn-danger-ghost" data-user-action="delete" data-username="${escapeHTML(u.usuario)}">Excluir</button>
        </div>
      </div>
    `;
  }).join('');
}

export function renderAll() {
  renderConnectionBadge();
  renderDashboard();
  renderDebtsList();
  renderFornecedoresDatalist();
  renderFornecedoresList();
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'success' ? 'toast--success' : type === 'error' ? 'toast--error' : ''}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3600);
}
