import { getApiUrl, isLocalCsvServer, STORAGE_KEYS } from './config.js';
import { isoToBR, nextSequentialId, parseBRL } from './utils.js';

const INITIAL_DEMO_DIVIDAS = [
  {
    idDivida: 'DIV-001',
    fornecedor: 'Fornecedor Exemplo',
    descricao: 'Compra de material',
    dataCompra: '14/12/2026',
    valorTotal: 1000
  }
];

const INITIAL_DEMO_PAGAMENTOS = [
  {
    idPagamento: 'PAG-001',
    idDivida: 'DIV-001',
    dataPagamento: '14/12/2026',
    valorPago: 350,
    formaPagamento: 'Carteira/Dinheiro',
    observacao: 'Pagamento parcial inicial'
  }
];

function loadDemoRaw() {
  const dRaw = localStorage.getItem(STORAGE_KEYS.DEMO_DIVIDAS);
  const pRaw = localStorage.getItem(STORAGE_KEYS.DEMO_PAGAMENTOS);

  const dividas = dRaw ? JSON.parse(dRaw) : INITIAL_DEMO_DIVIDAS;
  const pagamentos = pRaw ? JSON.parse(pRaw) : INITIAL_DEMO_PAGAMENTOS;

  if (!dRaw) localStorage.setItem(STORAGE_KEYS.DEMO_DIVIDAS, JSON.stringify(dividas));
  if (!pRaw) localStorage.setItem(STORAGE_KEYS.DEMO_PAGAMENTOS, JSON.stringify(pagamentos));

  return { dividas, pagamentos };
}

function saveDemoRaw(dividas, pagamentos) {
  localStorage.setItem(STORAGE_KEYS.DEMO_DIVIDAS, JSON.stringify(dividas));
  localStorage.setItem(STORAGE_KEYS.DEMO_PAGAMENTOS, JSON.stringify(pagamentos));
}

function computeDerivedDividas(rawDividas, pagamentos) {
  return rawDividas.map((d) => {
    const totalPago = pagamentos
      .filter((p) => p.idDivida === d.idDivida)
      .reduce((acc, p) => acc + (Number(p.valorPago) || 0), 0);

    const valorTotal = Number(d.valorTotal) || 0;
    const saldoDevedor = Math.max(0, Number((valorTotal - totalPago).toFixed(2)));

    let status = 'Em Aberto';
    if (saldoDevedor <= 0) status = 'Quitado';
    else if (totalPago > 0) status = 'Pago Parcialmente';

    return {
      ...d,
      valorTotal,
      totalPago: Number(totalPago.toFixed(2)),
      saldoDevedor,
      status
    };
  });
}

async function requestEndpoint(url, method, payload = null) {
  const options = { method, redirect: 'follow' };

  if (method === 'POST') {
    options.headers = { 'Content-Type': 'text/plain;charset=utf-8' };
    options.body = JSON.stringify(payload);
  }

  let res;
  try {
    res = await fetch(url, options);
  } catch (networkErr) {
    throw new Error(
      'Falha de conexão com o servidor. Verifique se o servidor local está rodando ou se o Google Apps Script está publicado como "Qualquer pessoa".'
    );
  }
  if (!res.ok) {
    throw new Error(`Erro HTTP ${res.status} ao comunicar com o banco de dados.`);
  }

  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error || 'Erro desconhecido ao processar requisição.');
  }
  return data;
}

function getActiveEndpoint() {
  if (getApiUrl()) return getApiUrl();
  if (isLocalCsvServer()) return '/api/local';
  return null;
}

export async function fetchAllData() {
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'GET');
  }

  const { dividas, pagamentos } = loadDemoRaw();
  return {
    ok: true,
    dividas: computeDerivedDividas(dividas, pagamentos),
    pagamentos
  };
}

export async function createDivida({ fornecedor, descricao, dataCompra, valorTotal }) {
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', {
      action: 'createDivida',
      fornecedor,
      descricao,
      dataCompra,
      valorTotal
    });
  }

  const { dividas, pagamentos } = loadDemoRaw();
  const idDivida = nextSequentialId(dividas, 'idDivida', 'DIV');
  const valor = parseBRL(valorTotal);

  if (valor <= 0) throw new Error('O valor total deve ser maior que zero.');

  dividas.push({
    idDivida,
    fornecedor: fornecedor.trim(),
    descricao: descricao.trim(),
    dataCompra: isoToBR(dataCompra),
    valorTotal: valor
  });

  saveDemoRaw(dividas, pagamentos);
  return {
    ok: true,
    createdId: idDivida,
    dividas: computeDerivedDividas(dividas, pagamentos),
    pagamentos
  };
}

export async function createPagamento({ idDivida, dataPagamento, valorPago, formaPagamento, observacao }) {
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', {
      action: 'createPagamento',
      idDivida,
      dataPagamento,
      valorPago,
      formaPagamento,
      observacao
    });
  }

  const { dividas, pagamentos } = loadDemoRaw();
  const computed = computeDerivedDividas(dividas, pagamentos);
  const target = computed.find((d) => d.idDivida === idDivida);

  if (!target) throw new Error(`Dívida ${idDivida} não encontrada.`);

  const valor = parseBRL(valorPago);
  if (valor <= 0) throw new Error('O valor pago deve ser maior que zero.');
  if (valor > target.saldoDevedor + 0.001) {
    throw new Error('Pagamento bloqueado: o valor informado excede o saldo devedor atual.');
  }

  const idPagamento = nextSequentialId(pagamentos, 'idPagamento', 'PAG');
  pagamentos.push({
    idPagamento,
    idDivida,
    dataPagamento: isoToBR(dataPagamento),
    valorPago: valor,
    formaPagamento: formaPagamento || 'Carteira/Dinheiro',
    observacao: (observacao || '').trim()
  });

  saveDemoRaw(dividas, pagamentos);
  return {
    ok: true,
    createdId: idPagamento,
    dividas: computeDerivedDividas(dividas, pagamentos),
    pagamentos
  };
}

export async function deletePagamento(idPagamento) {
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', {
      action: 'deletePagamento',
      idPagamento
    });
  }

  const { dividas, pagamentos } = loadDemoRaw();
  const filtered = pagamentos.filter((p) => p.idPagamento !== idPagamento);
  if (filtered.length === pagamentos.length) {
    throw new Error(`Pagamento ${idPagamento} não encontrado.`);
  }

  saveDemoRaw(dividas, filtered);
  return {
    ok: true,
    deletedId: idPagamento,
    dividas: computeDerivedDividas(dividas, filtered),
    pagamentos: filtered
  };
}

export function importDemoDividasFromCSV(parsedDividas) {
  const { pagamentos } = loadDemoRaw();
  saveDemoRaw(parsedDividas, pagamentos);
  return {
    ok: true,
    dividas: computeDerivedDividas(parsedDividas, pagamentos),
    pagamentos
  };
}
