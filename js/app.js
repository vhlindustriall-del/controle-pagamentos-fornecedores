import {
  createBackup,
  createDivida,
  createPagamento,
  deleteBackup,
  deleteDivida,
  deleteFornecedor,
  deletePagamento,
  deleteUser,
  fetchAllData,
  importDividasBatch,
  listBackups,
  listUsers,
  loginUser,
  restoreBackup,
  saveFornecedor,
  saveUser,
  updateDivida,
  verifySession
} from './api.js?v=29';
import { getApiUrl, getBackupConfig, setApiUrl, setBackupConfig, STORAGE_KEYS } from './config.js?v=29';
import { getPagamentosByDivida, isAdmin, setStoreData, store } from './store.js?v=29';
import {
  getBackupCycleCount,
  renderAll,
  renderBackupsList,
  renderConnectionBadge,
  renderExtratoModal,
  renderFornecedoresList,
  renderUsersList,
  showToast
} from './ui.js?v=29';
import {
  brToISOInput,
  exportDividasCSV,
  formatBRL,
  generateImportTemplateCSV,
  nextSequentialId,
  parseBRL,
  parseCSV,
  toISODateInput
} from './utils.js?v=29';

function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

let autoSyncTimer = null;

function stopAutoSync() {
  if (autoSyncTimer) {
    clearInterval(autoSyncTimer);
    autoSyncTimer = null;
  }
}

function startAutoSync() {
  stopAutoSync();
  autoSyncTimer = setInterval(() => {
    if (store.currentUser && !document.hidden && !store.loading) {
      syncData(true);
    }
  }, 15000);
}

function applySession(user, remember = false) {
  store.currentUser = user;
  const authScreen = document.getElementById('auth-screen');
  const appShell = document.getElementById('app-shell');

  if (!user) {
    stopAutoSync();
    sessionStorage.removeItem(STORAGE_KEYS.SESSION);
    localStorage.removeItem(STORAGE_KEYS.SESSION);
    document.body.classList.remove('role-padrao');
    authScreen.classList.remove('hidden');
    appShell.classList.add('hidden');
    return;
  }

  const serialized = JSON.stringify(user);
  sessionStorage.setItem(STORAGE_KEYS.SESSION, serialized);
  if (remember) {
    localStorage.setItem(STORAGE_KEYS.SESSION, serialized);
  } else {
    localStorage.removeItem(STORAGE_KEYS.SESSION);
  }
  document.body.classList.toggle('role-padrao', user.papel !== 'admin');
  const roleText = `${user.usuario} (${user.papel === 'admin' ? 'Admin' : 'Visualização'})`;
  document.getElementById('user-role-badge').textContent = roleText;
  const menuInfo = document.getElementById('menu-user-info');
  if (menuInfo) menuInfo.textContent = `Conectado: ${roleText}`;

  authScreen.classList.add('hidden');
  appShell.classList.remove('hidden');
  startAutoSync();
}

function resetUserForm() {
  document.getElementById('form-user').reset();
  const nomeInput = document.getElementById('usr-nome');
  nomeInput.readOnly = false;
  document.getElementById('usr-senha-hint').textContent = '(obrigatória)';
  document.getElementById('btn-user-cancel-edit').classList.add('hidden');
  document.getElementById('btn-user-save').style.gridColumn = '1 / -1';
  document.getElementById('btn-user-save').textContent = 'Salvar Usuário';
}

async function openUsersModal() {
  if (!isAdmin()) return;
  resetUserForm();
  openModal('modal-users');
  try {
    const res = await listUsers();
    store.users = res.users || [];
    renderUsersList(store.users);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function applyViewMode(mode) {
  const valid = mode === 'list' ? 'list' : 'cards';
  store.viewMode = valid;
  localStorage.setItem(STORAGE_KEYS.VIEW_MODE, valid);
  document.getElementById('btn-view-cards').classList.toggle('active', valid === 'cards');
  document.getElementById('btn-view-list').classList.toggle('active', valid === 'list');
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(STORAGE_KEYS.THEME, theme);
  const sun = document.getElementById('icon-sun');
  const moon = document.getElementById('icon-moon');
  if (theme === 'dark') {
    sun.classList.remove('hidden');
    moon.classList.add('hidden');
  } else {
    sun.classList.add('hidden');
    moon.classList.remove('hidden');
  }
}

async function syncData(silent = false) {
  const syncBtn = document.getElementById('btn-sync');
  syncBtn.classList.add('spinning');
  store.loading = true;
  try {
    const res = await fetchAllData();
    setStoreData(res.dividas, res.pagamentos, res.fornecedores);
    renderAll();
    if (!silent) showToast('Dados atualizados!', 'success');
    checkAndRunAutoBackup();
  } catch (err) {
    showToast(err.message || 'Falha ao carregar dados.', 'error');
  } finally {
    store.loading = false;
    syncBtn.classList.remove('spinning');
  }
}

let autoBackupInProgress = false;

async function checkAndRunAutoBackup() {
  if (!isAdmin() || autoBackupInProgress) return;
  const cfg = getBackupConfig();
  if (cfg.mode !== 'auto') return;

  const intervalMs = cfg.periodDays * 24 * 60 * 60 * 1000;
  if (Date.now() - cfg.lastAutoAt < intervalMs) return;

  autoBackupInProgress = true;
  try {
    await createBackup('Automático');
    cfg.lastAutoAt = Date.now();
    setBackupConfig(cfg);
    showToast('Backup automático periódico concluído!', 'success');
  } catch {
    // Silencioso para não interromper o uso normal
  } finally {
    autoBackupInProgress = false;
  }
}

function updateBackupConfigUI() {
  const cfg = getBackupConfig();
  document.getElementById('bkp-mode').value = cfg.mode;
  document.getElementById('bkp-period').value = String(cfg.periodDays);
  document.getElementById('bkp-period-group').style.opacity = cfg.mode === 'auto' ? '1' : '0.5';
  document.getElementById('bkp-period').disabled = cfg.mode !== 'auto';

  const infoEl = document.getElementById('bkp-last-info');
  if (cfg.lastAutoAt > 0) {
    const dt = new Date(cfg.lastAutoAt);
    infoEl.textContent = `Último backup automático: ${dt.toLocaleDateString('pt-BR')} às ${dt.toLocaleTimeString('pt-BR')}`;
  } else {
    infoEl.textContent = 'Último backup automático: nenhum registrado.';
  }
}

async function openBackupModal() {
  if (!isAdmin()) return;
  updateBackupConfigUI();
  openModal('modal-backup');
  try {
    const res = await listBackups();
    renderBackupsList(res.backups || []);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function resetFornecedorForm() {
  document.getElementById('form-fornecedor').reset();
  document.getElementById('forn-edit-id').value = '';
  document.getElementById('btn-forn-cancel-edit').classList.add('hidden');
  document.getElementById('btn-forn-save').style.gridColumn = '1 / -1';
  document.getElementById('btn-forn-save').textContent = 'Salvar Fornecedor';
}

function openFornecedoresModal() {
  if (!isAdmin()) return;
  resetFornecedorForm();
  renderFornecedoresList();
  openModal('modal-fornecedores');
  document.getElementById('forn-nome').focus();
}

function updateParcelasPreview() {
  const box = document.getElementById('div-parcelas-preview');
  const editId = document.getElementById('div-edit-id').value.trim();
  if (editId) {
    box.classList.add('hidden');
    return;
  }

  const valor = parseFloat(document.getElementById('div-valor').value) || 0;
  const parcelas = Math.max(1, Math.min(60, parseInt(document.getElementById('div-parcelas').value, 10) || 1));
  const intervalo = Math.max(1, Math.min(365, parseInt(document.getElementById('div-intervalo').value, 10) || 30));

  if (parcelas <= 1 || valor <= 0) {
    box.classList.add('hidden');
    return;
  }

  const valorParcela = Math.floor((valor / parcelas) * 100) / 100;
  box.textContent = `Serão lançadas ${parcelas} dívidas de ${formatBRL(valorParcela)} (Parcela 1/${parcelas} até ${parcelas}/${parcelas}), a cada ${intervalo} dias.`;
  box.classList.remove('hidden');
}

function openNewDividaModal() {
  if (!isAdmin()) return;
  document.getElementById('form-divida').reset();
  document.getElementById('div-edit-id').value = '';
  document.getElementById('div-parcelas').value = '1';
  document.getElementById('div-intervalo').value = '30';
  document.getElementById('div-parcelamento-box').classList.remove('hidden');
  document.getElementById('div-parcelas-preview').classList.add('hidden');
  document.getElementById('modal-divida-title').textContent = 'Cadastrar Nova Dívida';
  document.querySelector('#modal-divida .modal-subtitle').innerHTML =
    `ID automático: <strong id="preview-next-div-id">${nextSequentialId(store.dividas, 'idDivida', 'DIV')}</strong>`;
  document.getElementById('btn-submit-divida').textContent = 'Salvar Dívida';
  document.getElementById('div-data').value = toISODateInput();
  openModal('modal-divida');
  document.getElementById('div-fornecedor').focus();
}

function openEditDividaModal(idDivida) {
  if (!isAdmin()) return;
  const divida = store.dividas.find((d) => d.idDivida === idDivida);
  if (!divida) return;

  document.getElementById('form-divida').reset();
  document.getElementById('div-edit-id').value = divida.idDivida;
  document.getElementById('div-parcelamento-box').classList.add('hidden');
  document.getElementById('div-parcelas-preview').classList.add('hidden');
  document.getElementById('modal-divida-title').textContent = `Editar Dívida ${divida.idDivida}`;
  document.querySelector('#modal-divida .modal-subtitle').textContent =
    `Alterar dados de ${divida.fornecedor}`;
  document.getElementById('btn-submit-divida').textContent = 'Salvar Alterações';

  document.getElementById('div-fornecedor').value = divida.fornecedor;
  document.getElementById('div-descricao').value = divida.descricao;
  document.getElementById('div-data').value = brToISOInput(divida.dataCompra) || toISODateInput();
  document.getElementById('div-valor').value = divida.valorTotal.toFixed(2);

  openModal('modal-divida');
  document.getElementById('div-fornecedor').focus();
}

function openPagamentoModal(idDivida) {
  if (!isAdmin()) return;
  const divida = store.dividas.find((d) => d.idDivida === idDivida);
  if (!divida || divida.saldoDevedor <= 0) return;

  store.selectedDividaId = idDivida;
  document.getElementById('form-pagamento').reset();
  document.getElementById('pag-divida-id').value = idDivida;
  document.getElementById('pag-fornecedor-label').textContent = divida.fornecedor;
  document.getElementById('pag-id-badge').textContent = divida.idDivida;
  document.getElementById('pag-desc-label').textContent = divida.descricao;
  document.getElementById('pag-saldo-label').textContent = formatBRL(divida.saldoDevedor);
  document.getElementById('pag-data').value = toISODateInput();
  document.getElementById('pag-forma').value = 'Carteira/Dinheiro';
  document.getElementById('preview-next-pag-id').textContent =
    nextSequentialId(store.pagamentos, 'idPagamento', 'PAG');

  const alertBox = document.getElementById('pag-security-alert');
  alertBox.classList.add('hidden');
  document.getElementById('btn-submit-pagamento').disabled = false;

  openModal('modal-pagamento');
  document.getElementById('pag-valor').focus();
}

function validatePagamentoValor() {
  const divida = store.dividas.find((d) => d.idDivida === store.selectedDividaId);
  if (!divida) return false;

  const val = parseFloat(document.getElementById('pag-valor').value);
  const alertBox = document.getElementById('pag-security-alert');
  const submitBtn = document.getElementById('btn-submit-pagamento');

  if (Number.isNaN(val) || val <= 0) {
    alertBox.textContent = 'O valor pago deve ser maior que zero.';
    alertBox.classList.remove('hidden');
    submitBtn.disabled = true;
    return false;
  }

  if (val > divida.saldoDevedor + 0.001) {
    alertBox.textContent = `Trava de Segurança: o valor (${formatBRL(val)}) excede o saldo devedor atual (${formatBRL(divida.saldoDevedor)}).`;
    alertBox.classList.remove('hidden');
    submitBtn.disabled = true;
    return false;
  }

  alertBox.classList.add('hidden');
  submitBtn.disabled = false;
  return true;
}

function buildExtratoText(idDivida) {
  const divida = store.dividas.find((d) => d.idDivida === idDivida);
  if (!divida) return '';
  const pagamentos = getPagamentosByDivida(idDivida);

  const lines = [
    `*EXTRATO DE PAGAMENTO - ${divida.idDivida}*`,
    `*Fornecedor:* ${divida.fornecedor}`,
    `*Descrição:* ${divida.descricao}`,
    `*Vencimento:* ${divida.dataCompra}`,
    `*Status:* ${divida.status}`,
    '',
    `Valor Original: ${formatBRL(divida.valorTotal)}`,
    `Total Já Pago: ${formatBRL(divida.totalPago)}`,
    `Saldo Devedor: ${formatBRL(divida.saldoDevedor)}`,
    ...(divida.status === 'Quitado' ? ['', '✅ *Dívida quitada! Todo o saldo devedor foi pago.*'] : []),
    '',
    `*Histórico de Pagamentos (${pagamentos.length}):*`
  ];

  if (pagamentos.length === 0) {
    lines.push('- Nenhum pagamento registrado até o momento.');
  } else {
    for (const p of pagamentos) {
      const obs = p.observacao ? ` (${p.observacao})` : '';
      lines.push(`• ${p.dataPagamento} | ${formatBRL(p.valorPago)} | ${p.formaPagamento} [${p.idPagamento}]${obs}`);
    }
  }

  return lines.join('\n');
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}

function bindEvents() {
  // Login & Logout
  document.getElementById('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('login-error');
    const btn = document.getElementById('btn-login-submit');
    errBox.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Entrando...';

    try {
      const usuario = document.getElementById('login-usuario').value;
      const senha = document.getElementById('login-senha').value;
      const remember = document.getElementById('login-remember').checked;
      const user = await loginUser(usuario, senha);
      document.getElementById('form-login').reset();
      applySession(user, remember);
      renderConnectionBadge();
      await syncData(true);
      showToast(`Bem-vindo, ${user.usuario}!`, 'success');
    } catch (err) {
      errBox.textContent = err.message || 'Usuário ou senha inválidos.';
      errBox.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Entrar';
    }
  });

  document.getElementById('btn-logout').addEventListener('click', () => {
    applySession(null);
    showToast('Você saiu do sistema.');
  });

  // Menu Sanduíche do Cabeçalho
  const menuToggleBtn = document.getElementById('btn-menu-toggle');
  const headerDropdown = document.getElementById('header-dropdown');
  const closeHeaderMenu = () => {
    headerDropdown.classList.add('hidden');
    menuToggleBtn.setAttribute('aria-expanded', 'false');
  };

  menuToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = headerDropdown.classList.toggle('hidden');
    menuToggleBtn.setAttribute('aria-expanded', String(!isHidden));
  });

  headerDropdown.addEventListener('click', (e) => {
    if (e.target.closest('.menu-item')) {
      closeHeaderMenu();
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.header-menu-wrap')) {
      closeHeaderMenu();
    }
  });

  // Backup & Restauração (Somente Admin)
  document.getElementById('btn-backup').addEventListener('click', openBackupModal);
  document.getElementById('bkp-mode').addEventListener('change', (e) => {
    const isAuto = e.target.value === 'auto';
    document.getElementById('bkp-period-group').style.opacity = isAuto ? '1' : '0.5';
    document.getElementById('bkp-period').disabled = !isAuto;
  });

  document.getElementById('btn-save-bkp-cfg').addEventListener('click', () => {
    const cfg = getBackupConfig();
    cfg.mode = document.getElementById('bkp-mode').value === 'auto' ? 'auto' : 'manual';
    cfg.periodDays = Math.max(1, parseInt(document.getElementById('bkp-period').value, 10) || 7);
    setBackupConfig(cfg);
    updateBackupConfigUI();
    showToast('Programação de backup salva!', 'success');
    if (cfg.mode === 'auto') checkAndRunAutoBackup();
  });

  document.getElementById('btn-backup-now').addEventListener('click', async () => {
    const btn = document.getElementById('btn-backup-now');
    btn.disabled = true;
    btn.textContent = 'Gerando backup...';
    try {
      const res = await createBackup('Manual');
      const backups = res.backups || [];
      renderBackupsList(backups);
      const cycle = getBackupCycleCount(backups);
      showToast(
        cycle === 7
          ? `Backup ${res.createdId} salvo (7/7)! O próximo excluirá o mais antigo e reiniciará o ciclo.`
          : `Backup ${res.createdId} salvo (${cycle}/7)!`,
        'success'
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Fazer Backup Agora';
    }
  });

  document.getElementById('btn-backup-download').addEventListener('click', () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      dividas: store.dividas,
      pagamentos: store.pagamentos,
      fornecedores: store.fornecedores
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const stamp = toISODateInput();
    a.download = `backup-pagamentos-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Arquivo de backup baixado!', 'success');
  });

  document.getElementById('input-restore-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const snapshot = JSON.parse(text);
      if (!snapshot || !Array.isArray(snapshot.dividas) || !Array.isArray(snapshot.pagamentos)) {
        throw new Error('Arquivo de backup inválido.');
      }
      if (!confirm('ATENÇÃO: Restaurar este arquivo substituirá os dados atuais de Dívidas, Pagamentos e Fornecedores. Deseja continuar?')) {
        return;
      }
      showToast('Restaurando backup, aguarde...', 'info');
      const res = await restoreBackup({ snapshot });
      setStoreData(res.dividas, res.pagamentos, res.fornecedores);
      renderAll();
      closeModal('modal-backup');
      showToast('Backup restaurado com sucesso!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('backups-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-bkp-action]');
    if (!btn) return;
    const { bkpAction, bkpId } = btn.dataset;

    if (bkpAction === 'restore') {
      if (!confirm(`ATENÇÃO: Restaurar o backup ${bkpId} substituirá todos os dados atuais de Dívidas, Pagamentos e Fornecedores. Deseja continuar?`)) {
        return;
      }
      try {
        btn.disabled = true;
        showToast('Restaurando backup, aguarde...', 'info');
        const res = await restoreBackup({ idBackup: bkpId });
        setStoreData(res.dividas, res.pagamentos, res.fornecedores);
        renderAll();
        closeModal('modal-backup');
        showToast(`Backup ${bkpId} restaurado com sucesso!`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
      }
    } else if (bkpAction === 'delete') {
      if (!confirm(`Deseja realmente excluir o backup ${bkpId}?`)) return;
      try {
        const res = await deleteBackup(bkpId);
        renderBackupsList(res.backups || []);
        showToast(`Backup ${bkpId} excluído.`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });

  // Cadastro de Fornecedores (Somente Admin)
  document.getElementById('btn-fornecedores').addEventListener('click', openFornecedoresModal);
  document.getElementById('btn-quick-fornecedor').addEventListener('click', () => {
    closeModal('modal-divida');
    openFornecedoresModal();
  });
  document.getElementById('btn-forn-cancel-edit').addEventListener('click', resetFornecedorForm);

  document.getElementById('form-fornecedor').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-forn-save');
    btn.disabled = true;
    try {
      const res = await saveFornecedor({
        idFornecedor: document.getElementById('forn-edit-id').value.trim(),
        nome: document.getElementById('forn-nome').value,
        contato: document.getElementById('forn-contato').value,
        telefone: document.getElementById('forn-telefone').value,
        observacao: document.getElementById('forn-obs').value
      });
      setStoreData(res.dividas, res.pagamentos, res.fornecedores);
      renderAll();
      resetFornecedorForm();
      showToast('Fornecedor salvo com sucesso!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('fornecedores-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-forn-action]');
    if (!btn) return;
    const { fornAction, fornId } = btn.dataset;
    const target = store.fornecedores.find((f) => f.idFornecedor === fornId);
    if (!target) return;

    if (fornAction === 'edit') {
      document.getElementById('forn-edit-id').value = target.idFornecedor;
      document.getElementById('forn-nome').value = target.nome;
      document.getElementById('forn-contato').value = target.contato;
      document.getElementById('forn-telefone').value = target.telefone;
      document.getElementById('forn-obs').value = target.observacao;
      document.getElementById('btn-forn-cancel-edit').classList.remove('hidden');
      document.getElementById('btn-forn-save').style.gridColumn = 'auto';
      document.getElementById('btn-forn-save').textContent = 'Atualizar Fornecedor';
    } else if (fornAction === 'delete') {
      if (!confirm(`Deseja realmente excluir o fornecedor "${target.nome}"?`)) return;
      try {
        const res = await deleteFornecedor(fornId);
        setStoreData(res.dividas, res.pagamentos, res.fornecedores);
        renderAll();
        showToast(`Fornecedor "${target.nome}" excluído.`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });

  // Gerenciador de Usuários (Somente Admin)
  document.getElementById('btn-users').addEventListener('click', openUsersModal);
  document.getElementById('btn-user-cancel-edit').addEventListener('click', resetUserForm);

  document.getElementById('form-user').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-user-save');
    btn.disabled = true;
    try {
      const res = await saveUser({
        usuario: document.getElementById('usr-nome').value,
        senha: document.getElementById('usr-senha').value,
        papel: document.getElementById('usr-papel').value,
        ativo: document.getElementById('usr-ativo').value === 'true'
      });
      store.users = res.users || [];
      renderUsersList(store.users);
      resetUserForm();
      showToast('Usuário salvo com sucesso!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('users-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-user-action]');
    if (!btn) return;
    const { userAction, username } = btn.dataset;
    const target = store.users.find((u) => u.usuario === username);
    if (!target) return;

    if (userAction === 'edit') {
      document.getElementById('usr-nome').value = target.usuario;
      document.getElementById('usr-nome').readOnly = true;
      document.getElementById('usr-senha').value = '';
      document.getElementById('usr-senha-hint').textContent = '(opcional — deixe em branco para manter)';
      document.getElementById('usr-papel').value = target.papel;
      document.getElementById('usr-ativo').value = target.ativo ? 'true' : 'false';
      document.getElementById('btn-user-cancel-edit').classList.remove('hidden');
      document.getElementById('btn-user-save').style.gridColumn = 'auto';
      document.getElementById('btn-user-save').textContent = 'Atualizar Usuário';
    } else if (userAction === 'delete') {
      if (!confirm(`Deseja realmente excluir o usuário "${username}"?`)) return;
      try {
        const res = await deleteUser(username);
        store.users = res.users || [];
        renderUsersList(store.users);
        showToast(`Usuário "${username}" excluído.`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });

  // Tema
  document.getElementById('btn-theme').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  // Atualiza automaticamente quando a aba/app volta para o foco
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && store.currentUser && !store.loading) {
      syncData(true);
    }
  });

  // Sync
  document.getElementById('btn-sync').addEventListener('click', () => syncData(false));

  // Configurações
  const openSettings = () => {
    if (!isAdmin()) return;
    document.getElementById('cfg-api-url').value = getApiUrl();
    openModal('modal-settings');
  };
  document.getElementById('btn-settings').addEventListener('click', openSettings);
  document.getElementById('btn-menu-csv').addEventListener('click', () => {
    openSettings();
    setTimeout(() => {
      document.querySelector('#modal-settings .csv-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  });
  document.getElementById('btn-connection-badge').addEventListener('click', openSettings);

  document.getElementById('btn-save-api-url').addEventListener('click', async () => {
    const url = document.getElementById('cfg-api-url').value.trim();
    setApiUrl(url);
    closeModal('modal-settings');
    await syncData(false);
  });

  document.getElementById('btn-use-demo').addEventListener('click', async () => {
    setApiUrl('');
    document.getElementById('cfg-api-url').value = '';
    closeModal('modal-settings');
    await syncData(false);
  });

  // Baixar Modelo CSV para importação
  document.getElementById('btn-download-template').addEventListener('click', () => {
    const csv = generateImportTemplateCSV();
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modelo-importacao-dividas.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Modelo CSV baixado!', 'success');
  });

  // Importar CSV em lote para a base ativa (Google Sheets, CSV Local ou Demo)
  document.getElementById('input-import-csv').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const rows = parseCSV(text);
      if (rows.length < 2) throw new Error('Arquivo CSV vazio ou inválido.');

      const header = rows[0].map((h) => h.toLowerCase());
      const hasIdCol = header[0] === 'id_divida' || header[0] === 'id';

      const items = [];
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        const offset = hasIdCol ? 1 : 0;
        const fornecedor = (r[offset] || '').trim();
        const descricao = (r[offset + 1] || '').trim();
        const dataCompra = (r[offset + 2] || '').trim();
        const valorTotal = parseBRL(r[offset + 3]);
        const parcelas = hasIdCol ? 1 : parseInt(r[offset + 4], 10) || 1;
        const intervaloDias = hasIdCol ? 30 : parseInt(r[offset + 5], 10) || 30;

        if (!fornecedor || !descricao || valorTotal <= 0) continue;
        items.push({ fornecedor, descricao, dataCompra, valorTotal, parcelas, intervaloDias });
      }

      if (items.length === 0) throw new Error('Nenhum lançamento válido encontrado no CSV.');

      if (!confirm(`Foram encontrados ${items.length} lançamento(s) válidos. Deseja importar para a base de dados?`)) {
        return;
      }

      showToast('Importando registros, aguarde...', 'info');
      const res = await importDividasBatch(items);
      setStoreData(res.dividas, res.pagamentos, res.fornecedores);
      renderAll();
      closeModal('modal-settings');
      showToast(`${res.importedCount} dívida(s)/parcela(s) importada(s) com sucesso!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      e.target.value = '';
    }
  });

  // Exportar CSV
  document.getElementById('btn-export-csv').addEventListener('click', () => {
    const csv = exportDividasCSV(store.dividas);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Controle Pagamentos Fornecedores.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV exportado com sucesso!', 'success');
  });

  // Busca & Menu Sanduíche de Status
  document.getElementById('search-input').addEventListener('input', (e) => {
    store.searchQuery = e.target.value;
    renderAll();
  });

  const statusMenuBtn = document.getElementById('btn-status-menu');
  const statusDropdown = document.getElementById('status-dropdown');
  const closeStatusMenu = () => {
    statusDropdown.classList.add('hidden');
    statusMenuBtn.setAttribute('aria-expanded', 'false');
  };

  statusMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closePeriodMenu();
    const isHidden = statusDropdown.classList.toggle('hidden');
    statusMenuBtn.setAttribute('aria-expanded', String(!isHidden));
  });

  document.querySelectorAll('.status-option[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.status-option[data-filter]').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      store.filterStatus = btn.dataset.filter;
      document.getElementById('status-filter-label').textContent = btn.dataset.filter;
      closeStatusMenu();
      renderAll();
    });
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.status-menu-wrap')) {
      closeStatusMenu();
    }
    if (!e.target.closest('.period-menu-wrap')) {
      closePeriodMenu();
    }
  });

  // Menu Sanduíche de Período
  const periodMenuBtn = document.getElementById('btn-period-menu');
  const periodDropdown = document.getElementById('period-dropdown');
  const periodLabel = document.getElementById('period-filter-label');
  const periodLabelsMap = {
    all: 'Período',
    today: 'Hoje',
    '7d': '7 dias',
    month: 'Este mês',
    last_month: 'Mês passado'
  };

  const closePeriodMenu = () => {
    periodDropdown.classList.add('hidden');
    periodMenuBtn.setAttribute('aria-expanded', 'false');
  };

  periodMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeStatusMenu();
    const isHidden = periodDropdown.classList.toggle('hidden');
    periodMenuBtn.setAttribute('aria-expanded', String(!isHidden));
  });

  document.querySelectorAll('.period-option[data-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.period-option[data-period]').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      const val = btn.dataset.period;
      store.filterPeriod = val;
      store.periodStart = '';
      store.periodEnd = '';
      document.getElementById('period-start').value = '';
      document.getElementById('period-end').value = '';
      periodLabel.textContent = periodLabelsMap[val] || 'Período';
      closePeriodMenu();
      renderAll();
    });
  });

  document.getElementById('btn-apply-period').addEventListener('click', () => {
    const start = document.getElementById('period-start').value;
    const end = document.getElementById('period-end').value;
    if (!start && !end) {
      showToast('Selecione pelo menos uma data inicial ou final.', 'error');
      return;
    }
    if (start && end && start > end) {
      showToast('A data inicial não pode ser maior que a final.', 'error');
      return;
    }
    document.querySelectorAll('.period-option[data-period]').forEach((p) => p.classList.remove('active'));
    store.filterPeriod = 'custom';
    store.periodStart = start;
    store.periodEnd = end;
    const fmt = (iso) => (iso ? iso.split('-').reverse().slice(0, 2).join('/') : '...');
    periodLabel.textContent = `${fmt(start)}–${fmt(end)}`;
    closePeriodMenu();
    renderAll();
  });

  document.getElementById('btn-clear-period').addEventListener('click', () => {
    document.querySelectorAll('.period-option[data-period]').forEach((p) => p.classList.remove('active'));
    document.querySelector('.period-option[data-period="all"]')?.classList.add('active');
    store.filterPeriod = 'all';
    store.periodStart = '';
    store.periodEnd = '';
    document.getElementById('period-start').value = '';
    document.getElementById('period-end').value = '';
    periodLabel.textContent = 'Período';
    closePeriodMenu();
    renderAll();
  });

  // Alternar Modo de Apresentação (Cartões / Lista)
  document.querySelectorAll('.view-btn[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyViewMode(btn.dataset.view);
      renderAll();
    });
  });

  // Imprimir tela principal
  document.getElementById('btn-print-main').addEventListener('click', () => {
    document.body.classList.remove('printing-extrato');
    window.print();
  });

  // Botões Nova Dívida
  document.getElementById('btn-new-divida').addEventListener('click', openNewDividaModal);
  document.getElementById('btn-fab-new').addEventListener('click', openNewDividaModal);

  // Fechar Modais
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.close));
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.add('hidden');
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
    }
  });

  // Ações nos cards de Dívida
  document.getElementById('debts-container').addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const { action, id } = target.dataset;

    if (action === 'pagar') {
      openPagamentoModal(id);
    } else if (action === 'extrato') {
      store.selectedDividaId = id;
      renderExtratoModal(id);
      openModal('modal-extrato');
    }
  });

  // Ações dentro do Modal Extrato
  document.getElementById('extrato-body').addEventListener('click', async (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const { action, id, pagId } = target.dataset;

    if (action === 'pagar-from-ext') {
      closeModal('modal-extrato');
      openPagamentoModal(id);
    } else if (action === 'edit-divida') {
      closeModal('modal-extrato');
      openEditDividaModal(id);
    } else if (action === 'delete-divida') {
      if (!confirm(`Deseja realmente EXCLUIR a dívida ${id} e todos os pagamentos vinculados a ela? Esta ação não pode ser desfeita.`)) {
        return;
      }
      try {
        target.disabled = true;
        const res = await deleteDivida(id);
        setStoreData(res.dividas, res.pagamentos);
        renderAll();
        closeModal('modal-extrato');
        showToast(`Dívida ${id} excluída.`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
        target.disabled = false;
      }
    } else if (action === 'copy-extrato') {
      const text = buildExtratoText(id);
      try {
        await copyTextToClipboard(text);
        showToast('Extrato copiado para a área de transferência!', 'success');
      } catch {
        showToast('Não foi possível copiar o extrato.', 'error');
      }
    } else if (action === 'whatsapp-extrato') {
      const text = buildExtratoText(id);
      const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    } else if (action === 'print-extrato') {
      const divida = store.dividas.find((d) => d.idDivida === id);
      const originalTitle = document.title;
      if (divida) {
        document.title = `Controle de Pagamentos — ${divida.fornecedor}`;
      }
      document.body.classList.add('printing-extrato');
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-extrato');
        document.title = originalTitle;
      }, 300);
    } else if (action === 'delete-pag') {
      if (!confirm(`Deseja realmente excluir o pagamento ${pagId}? O saldo devedor será recalculado.`)) {
        return;
      }
      try {
        target.disabled = true;
        const res = await deletePagamento(pagId);
        setStoreData(res.dividas, res.pagamentos);
        renderAll();
        renderExtratoModal(store.selectedDividaId);
        showToast(`Pagamento ${pagId} excluído.`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
        target.disabled = false;
      }
    }
  });

  // Preview de Parcelamento
  ['div-valor', 'div-parcelas', 'div-intervalo'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateParcelasPreview);
  });

  // Submit Nova / Editar Dívida
  document.getElementById('form-divida').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-submit-divida');
    const editId = document.getElementById('div-edit-id').value.trim();
    btn.disabled = true;
    btn.textContent = 'Salvando...';

    try {
      const payload = {
        fornecedor: document.getElementById('div-fornecedor').value,
        descricao: document.getElementById('div-descricao').value,
        dataCompra: document.getElementById('div-data').value,
        valorTotal: document.getElementById('div-valor').value
      };

      let res;
      if (editId) {
        res = await updateDivida({ idDivida: editId, ...payload });
      } else {
        const parcelas = parseInt(document.getElementById('div-parcelas').value, 10) || 1;
        const intervaloDias = parseInt(document.getElementById('div-intervalo').value, 10) || 30;
        res = await createDivida({ ...payload, parcelas, intervaloDias });
      }

      setStoreData(res.dividas, res.pagamentos, res.fornecedores);
      renderAll();
      closeModal('modal-divida');
      const totalCriadas = res.createdIds?.length || 1;
      showToast(
        editId
          ? `Dívida ${editId} atualizada com sucesso!`
          : totalCriadas > 1
            ? `${totalCriadas} parcelas cadastradas com sucesso!`
            : `Dívida ${res.createdId} cadastrada com sucesso!`,
        'success'
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = editId ? 'Salvar Alterações' : 'Salvar Dívida';
    }
  });

  // Validação ao vivo & Submit Pagamento Parcial
  document.getElementById('pag-valor').addEventListener('input', validatePagamentoValor);
  document.getElementById('btn-fill-full-balance').addEventListener('click', () => {
    const divida = store.dividas.find((d) => d.idDivida === store.selectedDividaId);
    if (!divida) return;
    document.getElementById('pag-valor').value = divida.saldoDevedor.toFixed(2);
    validatePagamentoValor();
  });

  document.getElementById('form-pagamento').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validatePagamentoValor()) return;

    const btn = document.getElementById('btn-submit-pagamento');
    btn.disabled = true;
    btn.textContent = 'Registrando...';

    try {
      const res = await createPagamento({
        idDivida: document.getElementById('pag-divida-id').value,
        dataPagamento: document.getElementById('pag-data').value,
        valorPago: document.getElementById('pag-valor').value,
        formaPagamento: document.getElementById('pag-forma').value,
        observacao: document.getElementById('pag-obs').value
      });
      setStoreData(res.dividas, res.pagamentos);
      renderAll();
      closeModal('modal-pagamento');
      showToast(`Pagamento ${res.createdId} registrado!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Confirmar Pagamento';
    }
  });
}

// Init
(function init() {
  const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
  const savedView = localStorage.getItem(STORAGE_KEYS.VIEW_MODE) || 'cards';
  applyTheme(savedTheme);
  applyViewMode(savedView);
  bindEvents();

  const sessionRaw = sessionStorage.getItem(STORAGE_KEYS.SESSION);
  const persistentRaw = localStorage.getItem(STORAGE_KEYS.SESSION);
  const savedSession = sessionRaw || persistentRaw;
  if (savedSession) {
    try {
      const user = JSON.parse(savedSession);
      if (user?.usuario && user?.passHash) {
        const isRemembered = Boolean(persistentRaw);
        applySession(user, isRemembered);
        renderConnectionBadge();
        syncData(true);
        verifySession(user.usuario, user.passHash)
          .then((freshUser) => {
            if (freshUser.papel !== user.papel) {
              applySession(freshUser, isRemembered);
              renderAll();
            }
          })
          .catch((err) => {
            if (/inválidos|inativo|Autenticação/i.test(err.message || '')) {
              applySession(null);
              showToast('Sua sessão expirou ou o usuário foi desativado.', 'error');
            }
          });
        return;
      }
    } catch {
      sessionStorage.removeItem(STORAGE_KEYS.SESSION);
      localStorage.removeItem(STORAGE_KEYS.SESSION);
    }
  }
  applySession(null);
})();
