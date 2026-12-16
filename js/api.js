import { getApiUrl, isLocalCsvServer, STORAGE_KEYS } from './config.js?v=29';
import { store } from './store.js?v=29';
import { isoToBR, nextSequentialId, parseBRL, sha256Hex } from './utils.js?v=29';

const DEFAULT_ADMIN_HASH = '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9'; // admin123

function loadDemoUsers() {
  const raw = localStorage.getItem(STORAGE_KEYS.DEMO_USERS);
  if (raw) return JSON.parse(raw);
  const initial = [
    {
      usuario: 'admin',
      senhaHash: DEFAULT_ADMIN_HASH,
      papel: 'admin',
      ativo: true,
      criadoEm: isoToBR(new Date().toISOString().slice(0, 10))
    }
  ];
  localStorage.setItem(STORAGE_KEYS.DEMO_USERS, JSON.stringify(initial));
  return initial;
}

function saveDemoUsers(users) {
  localStorage.setItem(STORAGE_KEYS.DEMO_USERS, JSON.stringify(users));
}

function loadDemoFornecedores() {
  const raw = localStorage.getItem(STORAGE_KEYS.DEMO_FORNECEDORES);
  return raw ? JSON.parse(raw) : [];
}

function saveDemoFornecedores(list) {
  localStorage.setItem(STORAGE_KEYS.DEMO_FORNECEDORES, JSON.stringify(list));
}

function loadDemoBackups() {
  const raw = localStorage.getItem(STORAGE_KEYS.DEMO_BACKUPS);
  return raw ? JSON.parse(raw) : [];
}

function saveDemoBackups(list) {
  localStorage.setItem(STORAGE_KEYS.DEMO_BACKUPS, JSON.stringify(list.slice(-7)));
}

function getAuthPayload() {
  if (!store.currentUser) throw new Error('Sessão expirada. Faça login novamente.');
  return {
    authUser: store.currentUser.usuario,
    authPassHash: store.currentUser.passHash
  };
}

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
  const options = { method, redirect: 'follow', cache: 'no-store' };
  let targetUrl = url;

  if (method === 'GET') {
    const sep = url.includes('?') ? '&' : '?';
    targetUrl = `${url}${sep}_t=${Date.now()}`;
  } else if (method === 'POST') {
    options.headers = { 'Content-Type': 'text/plain;charset=utf-8' };
    options.body = JSON.stringify(payload);
  }

  let res;
  try {
    res = await fetch(targetUrl, options);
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

export async function loginUser(usuario, senha) {
  const senhaHash = await sha256Hex(senha);
  return verifySession(usuario, senhaHash);
}

export async function verifySession(usuario, senhaHash) {
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    const res = await requestEndpoint(endpoint, 'POST', {
      action: 'login',
      usuario,
      senhaHash
    });
    return { ...res.user, passHash: senhaHash };
  }

  const users = loadDemoUsers();
  const u = String(usuario || '').trim().toLowerCase();
  const found = users.find((item) => item.usuario === u);
  if (!found || !found.ativo || found.senhaHash !== senhaHash) {
    throw new Error('Usuário ou senha inválidos (ou usuário inativo).');
  }
  return { usuario: found.usuario, papel: found.papel, passHash: senhaHash };
}

export async function listUsers() {
  const auth = getAuthPayload();
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', { action: 'listUsers', ...auth });
  }

  const users = loadDemoUsers();
  return {
    ok: true,
    users: users.map(({ usuario, papel, ativo, criadoEm }) => ({ usuario, papel, ativo, criadoEm }))
  };
}

export async function saveUser({ usuario, senha, papel, ativo }) {
  const auth = getAuthPayload();
  const senhaHash = senha ? await sha256Hex(senha) : '';
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', {
      action: 'saveUser',
      ...auth,
      usuario,
      senhaHash,
      papel,
      ativo
    });
  }

  const users = loadDemoUsers();
  const clean = String(usuario || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  if (!clean) throw new Error('Nome de usuário inválido.');

  const existing = users.find((u) => u.usuario === clean);
  if (existing) {
    if (existing.usuario === auth.authUser && (!ativo || papel !== 'admin')) {
      throw new Error('Você não pode remover seu próprio acesso de administrador.');
    }
    existing.papel = papel === 'admin' ? 'admin' : 'padrao';
    existing.ativo = ativo !== false;
    if (senhaHash) existing.senhaHash = senhaHash;
  } else {
    if (!senhaHash) throw new Error('Senha é obrigatória para criar um novo usuário.');
    users.push({
      usuario: clean,
      senhaHash,
      papel: papel === 'admin' ? 'admin' : 'padrao',
      ativo: ativo !== false,
      criadoEm: isoToBR(new Date().toISOString().slice(0, 10))
    });
  }

  saveDemoUsers(users);
  return {
    ok: true,
    users: users.map(({ usuario: u, papel: p, ativo: a, criadoEm: c }) => ({ usuario: u, papel: p, ativo: a, criadoEm: c }))
  };
}

export async function deleteUser(usuario) {
  const auth = getAuthPayload();
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', {
      action: 'deleteUser',
      ...auth,
      usuario
    });
  }

  const users = loadDemoUsers();
  const clean = String(usuario || '').trim().toLowerCase();
  if (clean === auth.authUser) throw new Error('Você não pode excluir o usuário logado.');
  const target = users.find((u) => u.usuario === clean);
  if (!target) throw new Error('Usuário não encontrado.');

  const activeAdmins = users.filter((u) => u.papel === 'admin' && u.ativo);
  if (target.papel === 'admin' && target.ativo && activeAdmins.length <= 1) {
    throw new Error('Não é possível excluir o único administrador ativo.');
  }

  const filtered = users.filter((u) => u.usuario !== clean);
  saveDemoUsers(filtered);
  return {
    ok: true,
    users: filtered.map(({ usuario: u, papel: p, ativo: a, criadoEm: c }) => ({ usuario: u, papel: p, ativo: a, criadoEm: c }))
  };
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
    pagamentos,
    fornecedores: loadDemoFornecedores()
  };
}

export async function saveFornecedor({ idFornecedor, nome, contato, telefone, observacao }) {
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', {
      action: 'saveFornecedor',
      ...getAuthPayload(),
      idFornecedor,
      nome,
      contato,
      telefone,
      observacao
    });
  }

  const cleanNome = String(nome || '').trim();
  if (!cleanNome) throw new Error('Nome do fornecedor é obrigatório.');

  const list = loadDemoFornecedores();
  let savedId = idFornecedor;
  if (idFornecedor) {
    const target = list.find((f) => f.idFornecedor === idFornecedor);
    if (!target) throw new Error(`Fornecedor ${idFornecedor} não encontrado.`);
    target.nome = cleanNome;
    target.contato = String(contato || '').trim();
    target.telefone = String(telefone || '').trim();
    target.observacao = String(observacao || '').trim();
  } else {
    savedId = nextSequentialId(list, 'idFornecedor', 'FOR');
    list.push({
      idFornecedor: savedId,
      nome: cleanNome,
      contato: String(contato || '').trim(),
      telefone: String(telefone || '').trim(),
      observacao: String(observacao || '').trim(),
      criadoEm: isoToBR(new Date().toISOString().slice(0, 10))
    });
  }

  saveDemoFornecedores(list);
  const { dividas, pagamentos } = loadDemoRaw();
  return {
    ok: true,
    savedId,
    dividas: computeDerivedDividas(dividas, pagamentos),
    pagamentos,
    fornecedores: list
  };
}

export async function deleteFornecedor(idFornecedor) {
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', {
      action: 'deleteFornecedor',
      ...getAuthPayload(),
      idFornecedor
    });
  }

  const list = loadDemoFornecedores();
  const filtered = list.filter((f) => f.idFornecedor !== idFornecedor);
  if (filtered.length === list.length) throw new Error(`Fornecedor ${idFornecedor} não encontrado.`);
  saveDemoFornecedores(filtered);

  const { dividas, pagamentos } = loadDemoRaw();
  return {
    ok: true,
    deletedId: idFornecedor,
    dividas: computeDerivedDividas(dividas, pagamentos),
    pagamentos,
    fornecedores: filtered
  };
}

export async function createDivida({ fornecedor, descricao, dataCompra, valorTotal, parcelas = 1, intervaloDias = 30 }) {
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', {
      action: 'createDivida',
      ...getAuthPayload(),
      fornecedor,
      descricao,
      dataCompra,
      valorTotal,
      parcelas,
      intervaloDias
    });
  }

  const { dividas, pagamentos } = loadDemoRaw();
  const valor = parseBRL(valorTotal);
  if (valor <= 0) throw new Error('O valor total deve ser maior que zero.');

  const totalParcelas = Math.max(1, Math.min(60, parseInt(parcelas, 10) || 1));
  const intervalo = Math.max(1, Math.min(365, parseInt(intervaloDias, 10) || 30));
  const valorBase = Math.floor((valor / totalParcelas) * 100) / 100;

  const [y, m, d] = String(dataCompra).split('-').map(Number);
  const baseDate = y && m && d ? new Date(y, m - 1, d) : new Date();
  const createdIds = [];

  for (let p = 1; p <= totalParcelas; p++) {
    const idDivida = nextSequentialId(dividas, 'idDivida', 'DIV');
    const valorParcela = p === totalParcelas
      ? Math.round((valor - valorBase * (totalParcelas - 1)) * 100) / 100
      : valorBase;
    const descParcela = totalParcelas > 1
      ? `${descricao.trim()} (Parcela ${p}/${totalParcelas})`
      : descricao.trim();

    const dt = new Date(baseDate.getTime());
    if (p > 1) dt.setDate(dt.getDate() + (p - 1) * intervalo);
    const dataStr = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;

    dividas.push({
      idDivida,
      fornecedor: fornecedor.trim(),
      descricao: descParcela,
      dataCompra: dataStr,
      valorTotal: valorParcela
    });
    createdIds.push(idDivida);
  }

  saveDemoRaw(dividas, pagamentos);
  return {
    ok: true,
    createdId: createdIds[0],
    createdIds,
    dividas: computeDerivedDividas(dividas, pagamentos),
    pagamentos,
    fornecedores: loadDemoFornecedores()
  };
}

export async function updateDivida({ idDivida, fornecedor, descricao, dataCompra, valorTotal }) {
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', {
      action: 'updateDivida',
      ...getAuthPayload(),
      idDivida,
      fornecedor,
      descricao,
      dataCompra,
      valorTotal
    });
  }

  const { dividas, pagamentos } = loadDemoRaw();
  const target = dividas.find((d) => d.idDivida === idDivida);
  if (!target) throw new Error(`Dívida ${idDivida} não encontrada.`);

  const valor = parseBRL(valorTotal);
  if (valor <= 0) throw new Error('O valor total deve ser maior que zero.');

  const totalPago = pagamentos
    .filter((p) => p.idDivida === idDivida)
    .reduce((acc, p) => acc + (Number(p.valorPago) || 0), 0);
  if (valor + 0.001 < totalPago) {
    throw new Error(`O valor total não pode ser menor que o total já pago (${totalPago.toFixed(2)}).`);
  }

  target.fornecedor = fornecedor.trim();
  target.descricao = descricao.trim();
  target.dataCompra = isoToBR(dataCompra);
  target.valorTotal = valor;

  saveDemoRaw(dividas, pagamentos);
  return {
    ok: true,
    updatedId: idDivida,
    dividas: computeDerivedDividas(dividas, pagamentos),
    pagamentos
  };
}

export async function deleteDivida(idDivida) {
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', {
      action: 'deleteDivida',
      ...getAuthPayload(),
      idDivida
    });
  }

  const { dividas, pagamentos } = loadDemoRaw();
  const filteredDivs = dividas.filter((d) => d.idDivida !== idDivida);
  if (filteredDivs.length === dividas.length) {
    throw new Error(`Dívida ${idDivida} não encontrada.`);
  }
  const filteredPags = pagamentos.filter((p) => p.idDivida !== idDivida);

  saveDemoRaw(filteredDivs, filteredPags);
  return {
    ok: true,
    deletedId: idDivida,
    dividas: computeDerivedDividas(filteredDivs, filteredPags),
    pagamentos: filteredPags
  };
}

export async function createPagamento({ idDivida, dataPagamento, valorPago, formaPagamento, observacao }) {
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', {
      action: 'createPagamento',
      ...getAuthPayload(),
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
      ...getAuthPayload(),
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

export async function importDividasBatch(items) {
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', {
      action: 'importDividas',
      ...getAuthPayload(),
      items
    });
  }

  const { dividas, pagamentos } = loadDemoRaw();
  let importedCount = 0;

  for (const item of items) {
    const forn = String(item.fornecedor || '').trim();
    const desc = String(item.descricao || '').trim();
    const valor = parseBRL(item.valorTotal);
    if (!forn || !desc || valor <= 0) continue;

    const totalParcelas = Math.max(1, Math.min(60, parseInt(item.parcelas, 10) || 1));
    const intervalo = Math.max(1, Math.min(365, parseInt(item.intervaloDias, 10) || 30));
    const valorBase = Math.floor((valor / totalParcelas) * 100) / 100;

    let baseDate = new Date();
    const dc = String(item.dataCompra || '').trim();
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(dc)) {
      const [d, m, y] = dc.split('/').map(Number);
      baseDate = new Date(y, m - 1, d);
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(dc)) {
      const [y, m, d] = dc.split('-').map(Number);
      baseDate = new Date(y, m - 1, d);
    }

    for (let p = 1; p <= totalParcelas; p++) {
      const idDivida = nextSequentialId(dividas, 'idDivida', 'DIV');
      const valorParcela = p === totalParcelas
        ? Math.round((valor - valorBase * (totalParcelas - 1)) * 100) / 100
        : valorBase;
      const descParcela = totalParcelas > 1 ? `${desc} (Parcela ${p}/${totalParcelas})` : desc;
      const dt = new Date(baseDate.getTime());
      if (p > 1) dt.setDate(dt.getDate() + (p - 1) * intervalo);
      const dataStr = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;

      dividas.push({
        idDivida,
        fornecedor: forn,
        descricao: descParcela,
        dataCompra: dataStr,
        valorTotal: valorParcela
      });
      importedCount++;
    }
  }

  if (importedCount === 0) throw new Error('Nenhum registro válido encontrado para importar.');

  saveDemoRaw(dividas, pagamentos);
  return {
    ok: true,
    importedCount,
    dividas: computeDerivedDividas(dividas, pagamentos),
    pagamentos,
    fornecedores: loadDemoFornecedores()
  };
}

export async function listBackups() {
  const auth = getAuthPayload();
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', { action: 'listBackups', ...auth });
  }

  const list = loadDemoBackups().map(({ idBackup, dataHora, tipo, usuario, resumo }) => ({
    idBackup,
    dataHora,
    tipo,
    usuario,
    resumo
  }));
  return { ok: true, backups: list.reverse() };
}

export async function createBackup(tipo = 'Manual') {
  const auth = getAuthPayload();
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', { action: 'createBackup', ...auth, tipo });
  }

  const { dividas, pagamentos } = loadDemoRaw();
  const computedDividas = computeDerivedDividas(dividas, pagamentos);
  const fornecedores = loadDemoFornecedores();
  const list = loadDemoBackups();
  const idBackup = nextSequentialId(list, 'idBackup', 'BKP');
  const now = new Date();
  const dataHora = `${now.toLocaleDateString('pt-BR')} ${now.toLocaleTimeString('pt-BR')}`;
  const resumo = `${computedDividas.length} dívida(s) • ${pagamentos.length} pagto(s) • ${fornecedores.length} fornec.`;
  const snapshot = { dividas: computedDividas, pagamentos, fornecedores };

  list.push({ idBackup, dataHora, tipo, usuario: auth.authUser, resumo, snapshot });
  saveDemoBackups(list);

  return {
    ok: true,
    createdId: idBackup,
    snapshot,
    backups: list.map(({ idBackup: id, dataHora: dh, tipo: t, usuario: u, resumo: r }) => ({
      idBackup: id,
      dataHora: dh,
      tipo: t,
      usuario: u,
      resumo: r
    })).reverse()
  };
}

export async function restoreBackup({ idBackup, snapshot }) {
  const auth = getAuthPayload();
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', { action: 'restoreBackup', ...auth, idBackup, snapshot });
  }

  let snap = snapshot;
  if (!snap && idBackup) {
    const found = loadDemoBackups().find((b) => b.idBackup === idBackup);
    if (!found) throw new Error(`Backup ${idBackup} não encontrado.`);
    snap = found.snapshot;
  }
  if (!snap || !Array.isArray(snap.dividas) || !Array.isArray(snap.pagamentos)) {
    throw new Error('Dados de backup inválidos.');
  }

  const rawDivs = snap.dividas.map((d) => ({
    idDivida: d.idDivida,
    fornecedor: d.fornecedor,
    descricao: d.descricao,
    dataCompra: d.dataCompra,
    valorTotal: parseBRL(d.valorTotal)
  }));
  saveDemoRaw(rawDivs, snap.pagamentos);
  saveDemoFornecedores(Array.isArray(snap.fornecedores) ? snap.fornecedores : []);

  return {
    ok: true,
    dividas: computeDerivedDividas(rawDivs, snap.pagamentos),
    pagamentos: snap.pagamentos,
    fornecedores: Array.isArray(snap.fornecedores) ? snap.fornecedores : []
  };
}

export async function deleteBackup(idBackup) {
  const auth = getAuthPayload();
  const endpoint = getActiveEndpoint();
  if (endpoint) {
    return requestEndpoint(endpoint, 'POST', { action: 'deleteBackup', ...auth, idBackup });
  }

  const list = loadDemoBackups();
  const filtered = list.filter((b) => b.idBackup !== idBackup);
  if (filtered.length === list.length) throw new Error(`Backup ${idBackup} não encontrado.`);
  saveDemoBackups(filtered);

  return {
    ok: true,
    backups: filtered.map(({ idBackup: id, dataHora, tipo, usuario, resumo }) => ({
      idBackup: id,
      dataHora,
      tipo,
      usuario,
      resumo
    })).reverse()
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
