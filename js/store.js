import { brToSortKey } from './utils.js?v=29';

export const store = {
  dividas: [],
  pagamentos: [],
  fornecedores: [],
  users: [],
  currentUser: null,
  filterStatus: 'Todos',
  filterPeriod: 'all',
  periodStart: '',
  periodEnd: '',
  searchQuery: '',
  viewMode: 'cards',
  selectedDividaId: null,
  loading: false
};

export function isAdmin() {
  return store.currentUser?.papel === 'admin';
}

export function setStoreData(dividas, pagamentos, fornecedores) {
  store.dividas = Array.isArray(dividas) ? dividas : [];
  store.pagamentos = Array.isArray(pagamentos) ? pagamentos : [];
  if (Array.isArray(fornecedores)) {
    store.fornecedores = fornecedores;
  }
}

export function getDashboardSummary() {
  const items = getFilteredDividas();
  let totalDividas = 0;
  let totalPago = 0;
  let saldoDevedor = 0;
  let pendentes = 0;

  for (const d of items) {
    totalDividas += Number(d.valorTotal) || 0;
    totalPago += Number(d.totalPago) || 0;
    saldoDevedor += Number(d.saldoDevedor) || 0;
    if (d.status !== 'Quitado') pendentes++;
  }

  const percentPago = totalDividas > 0 ? Math.min(100, (totalPago / totalDividas) * 100) : 0;

  return {
    totalDividas,
    totalPago,
    saldoDevedor,
    percentPago,
    countTotal: items.length,
    countPendentes: pendentes
  };
}

function dateToSortKey(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return Number(`${y}${m}${d}`);
}

function isoToSortKey(iso) {
  if (!iso) return 0;
  return Number(String(iso).replace(/-/g, '')) || 0;
}

export function getPeriodBounds() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (store.filterPeriod === 'today') {
    const k = dateToSortKey(today);
    return { startKey: k, endKey: k };
  }
  if (store.filterPeriod === '7d') {
    const start = new Date(today);
    start.setDate(start.getDate() - 6);
    return { startKey: dateToSortKey(start), endKey: dateToSortKey(today) };
  }
  if (store.filterPeriod === 'month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return { startKey: dateToSortKey(start), endKey: dateToSortKey(end) };
  }
  if (store.filterPeriod === 'last_month') {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth(), 0);
    return { startKey: dateToSortKey(start), endKey: dateToSortKey(end) };
  }
  if (store.filterPeriod === 'custom') {
    return {
      startKey: isoToSortKey(store.periodStart),
      endKey: isoToSortKey(store.periodEnd)
    };
  }
  return { startKey: 0, endKey: 0 };
}

export function getFilteredDividas() {
  const query = store.searchQuery.trim().toLowerCase();
  const { startKey, endKey } = getPeriodBounds();

  return store.dividas
    .filter((d) => {
      if (store.filterStatus !== 'Todos' && d.status !== store.filterStatus) {
        return false;
      }
      if (store.filterPeriod !== 'all') {
        const itemKey = brToSortKey(d.dataCompra);
        if (!itemKey) return false;
        if (startKey && itemKey < startKey) return false;
        if (endKey && itemKey > endKey) return false;
      }
      if (query) {
        const hay = `${d.idDivida} ${d.fornecedor} ${d.descricao}`.toLowerCase();
        return hay.includes(query);
      }
      return true;
    })
    .sort((a, b) => {
      // Pendentes primeiro, depois mais recentes
      const aQuitado = a.status === 'Quitado' ? 1 : 0;
      const bQuitado = b.status === 'Quitado' ? 1 : 0;
      if (aQuitado !== bQuitado) return aQuitado - bQuitado;
      return brToSortKey(b.dataCompra) - brToSortKey(a.dataCompra);
    });
}

export function getPagamentosByDivida(idDivida) {
  return store.pagamentos
    .filter((p) => p.idDivida === idDivida)
    .sort((a, b) => brToSortKey(b.dataPagamento) - brToSortKey(a.dataPagamento));
}
