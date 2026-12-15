/**
 * Controle de Pagamentos Parciais a Fornecedores
 * Google Apps Script Web App API (Google Sheets: Controle Pagamentos Fornecedores)
 *
 * Como implantar:
 * 1. Abra a planilha no Google Sheets -> Extensões -> Apps Script.
 * 2. Cole este código em Code.gs e salve.
 * 3. Clique em Implantar -> Nova implantação -> Tipo: App da Web.
 * 4. Executar como: "Eu" | Quem pode acessar: "Qualquer pessoa".
 * 5. Copie a URL gerada e cole nas Configurações do aplicativo web.
 */

const SPREADSHEET_ID = '1SuMLo-rSmXzx4sYjYs0qFnaOvM06nQYTCTf-ySYVsD8';
const SHEET_DIVIDAS = 'Dividas';
const SHEET_PAGAMENTOS = 'Pagamentos';

function getSpreadsheet_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function parseNumber_(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (!val) return 0;
  const cleaned = String(val)
    .replace(/R\$\s?/gi, '')
    .replace(/\./g, '')
    .replace(',', '.')
    .trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function formatDateBR_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    const tz = Session.getScriptTimeZone() || 'America/Sao_Paulo';
    return Utilities.formatDate(val, tz, 'dd/MM/yyyy');
  }
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const parts = str.split('-');
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }
  return str;
}

function parseDateInput_(str) {
  if (!str) return new Date();
  const s = String(str).trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
    const [d, m, y] = s.split('/').map(Number);
    return new Date(y, m - 1, d);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(s);
}

/**
 * Encontra a última linha com ID preenchido na coluna A (ignorando linhas vazias com fórmulas).
 */
function getLastFilledRowByColA_(sheet) {
  const maxRows = sheet.getLastRow();
  if (maxRows < 2) return 1;
  const colA = sheet.getRange(1, 1, maxRows, 1).getValues();
  for (let i = colA.length - 1; i >= 1; i--) {
    if (String(colA[i][0]).trim() !== '') {
      return i + 1;
    }
  }
  return 1;
}

function generateNextId_(sheet, prefix) {
  const lastRow = getLastFilledRowByColA_(sheet);
  if (lastRow < 2) return prefix + '-001';
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  let maxNum = 0;
  const regex = new RegExp('^' + prefix + '-(\\d+)$', 'i');
  for (let i = 0; i < ids.length; i++) {
    const match = String(ids[i][0]).trim().match(regex);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const next = maxNum + 1;
  return prefix + '-' + String(next).padStart(3, '0');
}

function readAllData_() {
  const ss = getSpreadsheet_();
  const sheetDividas = ss.getSheetByName(SHEET_DIVIDAS);
  const sheetPagamentos = ss.getSheetByName(SHEET_PAGAMENTOS);

  if (!sheetDividas || !sheetPagamentos) {
    throw new Error('Abas "Dividas" ou "Pagamentos" não encontradas na planilha.');
  }

  const lastDividaRow = getLastFilledRowByColA_(sheetDividas);
  const dividas = [];
  if (lastDividaRow >= 2) {
    const rows = sheetDividas.getRange(2, 1, lastDividaRow - 1, 8).getValues();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const id = String(r[0]).trim();
      if (!id) continue;
      const valorTotal = parseNumber_(r[4]);
      const totalPago = parseNumber_(r[5]);
      const saldoDevedor = parseNumber_(r[6]);
      let status = String(r[7] || '').trim();
      if (!status || status === '#ERROR!') {
        if (saldoDevedor <= 0) status = 'Quitado';
        else if (totalPago > 0) status = 'Pago Parcialmente';
        else status = 'Em Aberto';
      }
      dividas.push({
        idDivida: id,
        fornecedor: String(r[1] || '').trim(),
        descricao: String(r[2] || '').trim(),
        dataCompra: formatDateBR_(r[3]),
        valorTotal: valorTotal,
        totalPago: totalPago,
        saldoDevedor: saldoDevedor,
        status: status
      });
    }
  }

  const lastPagRow = getLastFilledRowByColA_(sheetPagamentos);
  const pagamentos = [];
  if (lastPagRow >= 2) {
    const rows = sheetPagamentos.getRange(2, 1, lastPagRow - 1, 6).getValues();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const id = String(r[0]).trim();
      if (!id) continue;
      pagamentos.push({
        idPagamento: id,
        idDivida: String(r[1] || '').trim(),
        dataPagamento: formatDateBR_(r[2]),
        valorPago: parseNumber_(r[3]),
        formaPagamento: String(r[4] || '').trim(),
        observacao: String(r[5] || '').trim()
      });
    }
  }

  return {
    ok: true,
    dividas: dividas,
    pagamentos: pagamentos,
    updatedAt: new Date().toISOString()
  };
}

function doGet(e) {
  try {
    return jsonResponse_(readAllData_());
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    return jsonResponse_({ ok: false, error: 'Servidor ocupado. Tente novamente em instantes.' });
  }

  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = body.action;

    if (action === 'createDivida') {
      return jsonResponse_(handleCreateDivida_(body));
    }
    if (action === 'createPagamento') {
      return jsonResponse_(handleCreatePagamento_(body));
    }
    if (action === 'deletePagamento') {
      return jsonResponse_(handleDeletePagamento_(body));
    }

    return jsonResponse_({ ok: false, error: 'Ação inválida: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}

function sanitizeFormulaInput_(val) {
  const s = String(val || '').trim();
  if (/^[=+\-@\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function handleCreateDivida_(body) {
  const fornecedor = sanitizeFormulaInput_(body.fornecedor);
  const descricao = sanitizeFormulaInput_(body.descricao);
  const valorTotal = parseNumber_(body.valorTotal);
  const dataCompra = parseDateInput_(body.dataCompra);

  if (!fornecedor) throw new Error('Fornecedor é obrigatório.');
  if (!descricao) throw new Error('Descrição é obrigatória.');
  if (valorTotal <= 0) throw new Error('Valor total deve ser maior que zero.');

  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEET_DIVIDAS);
  const nextRow = getLastFilledRowByColA_(sheet) + 1;
  const idDivida = generateNextId_(sheet, 'DIV');

  sheet.getRange(nextRow, 1, 1, 5).setValues([[
    idDivida,
    fornecedor,
    descricao,
    dataCompra,
    valorTotal
  ]]);

  sheet.getRange(nextRow, 4).setNumberFormat('dd/mm/yyyy');
  sheet.getRange(nextRow, 5, 1, 3).setNumberFormat('"R$" #,##0.00');

  // Preserva e estende as fórmulas nas colunas F, G e H
  sheet.getRange(nextRow, 6).setFormula('=SUMIF(Pagamentos!B:B, A' + nextRow + ', Pagamentos!D:D)');
  sheet.getRange(nextRow, 7).setFormula('=E' + nextRow + '-F' + nextRow);
  sheet.getRange(nextRow, 8).setFormula('=IF(A' + nextRow + '="", "", IF(G' + nextRow + '<=0, "Quitado", IF(F' + nextRow + '>0, "Pago Parcialmente", "Em Aberto")))');

  SpreadsheetApp.flush();
  return Object.assign({ createdId: idDivida }, readAllData_());
}

function handleCreatePagamento_(body) {
  const idDivida = String(body.idDivida || '').trim();
  const valorPago = parseNumber_(body.valorPago);
  const dataPagamento = parseDateInput_(body.dataPagamento);
  const formaPagamento = sanitizeFormulaInput_(body.formaPagamento || 'Carteira/Dinheiro');
  const observacao = sanitizeFormulaInput_(body.observacao || '');

  if (!idDivida) throw new Error('ID da dívida é obrigatório.');
  if (valorPago <= 0) throw new Error('O valor pago deve ser maior que zero.');

  const ss = getSpreadsheet_();
  const sheetDividas = ss.getSheetByName(SHEET_DIVIDAS);
  const sheetPagamentos = ss.getSheetByName(SHEET_PAGAMENTOS);

  // Trava de Segurança: verifica saldo devedor atual na planilha
  const lastDivRow = getLastFilledRowByColA_(sheetDividas);
  let saldoAtual = null;
  if (lastDivRow >= 2) {
    const divRows = sheetDividas.getRange(2, 1, lastDivRow - 1, 8).getValues();
    for (let i = 0; i < divRows.length; i++) {
      if (String(divRows[i][0]).trim() === idDivida) {
        saldoAtual = parseNumber_(divRows[i][6]);
        break;
      }
    }
  }

  if (saldoAtual === null) {
    throw new Error('Dívida ' + idDivida + ' não encontrada.');
  }
  if (valorPago > saldoAtual + 0.001) {
    throw new Error('Pagamento bloqueado: valor informado excede o saldo devedor atual (R$ ' + saldoAtual.toFixed(2).replace('.', ',') + ').');
  }

  const nextRow = getLastFilledRowByColA_(sheetPagamentos) + 1;
  const idPagamento = generateNextId_(sheetPagamentos, 'PAG');

  sheetPagamentos.getRange(nextRow, 1, 1, 6).setValues([[
    idPagamento,
    idDivida,
    dataPagamento,
    valorPago,
    formaPagamento,
    observacao
  ]]);

  sheetPagamentos.getRange(nextRow, 3).setNumberFormat('dd/mm/yyyy');
  sheetPagamentos.getRange(nextRow, 4).setNumberFormat('"R$" #,##0.00');

  SpreadsheetApp.flush();
  return Object.assign({ createdId: idPagamento }, readAllData_());
}

function handleDeletePagamento_(body) {
  const idPagamento = String(body.idPagamento || '').trim();
  if (!idPagamento) throw new Error('ID do pagamento é obrigatório.');

  const ss = getSpreadsheet_();
  const sheetPagamentos = ss.getSheetByName(SHEET_PAGAMENTOS);
  const lastRow = getLastFilledRowByColA_(sheetPagamentos);

  if (lastRow >= 2) {
    const ids = sheetPagamentos.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]).trim() === idPagamento) {
        sheetPagamentos.deleteRow(i + 2);
        SpreadsheetApp.flush();
        return Object.assign({ deletedId: idPagamento }, readAllData_());
      }
    }
  }

  throw new Error('Pagamento ' + idPagamento + ' não encontrado.');
}
