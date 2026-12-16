import { brToSortKey } from './utils.js';

export const store = {
  dividas: [],
  pagamentos: [],
  fornecedores: [],
  users: [],
  currentUser: null,
  filterStatus: 'Todos',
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
  let totalDividas = 0;
  let totalPago = 0;
  let saldoDevedor = 0;
  let pendentes = 0;

  for (const d of store.dividas) {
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
    countTotal: store.dividas.length,
    countPendentes: pendentes
  };
}

export function getFilteredDividas() {
  const query = store.searchQuery.trim().toLowerCase();

  return store.dividas
    .filter((d) => {
      if (store.filterStatus !== 'Todos' && d.status !== store.filterStatus) {
        return false;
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
