export const DEFAULT_API_URL =
  'https://script.google.com/macros/s/AKfycbxTbtYDNZv10e0DomIMmw8yEhXuXi0u2IHSLKsC2iR_6zBbIyXo6RYtz25AAS4UZYTn/exec';

const CONFIG_VERSION = 'v6';

export const STORAGE_KEYS = {
  API_URL: 'cp_fornecedores_api_url',
  FORCE_DEMO: 'cp_fornecedores_force_demo',
  CONFIG_VER: 'cp_fornecedores_config_ver',
  THEME: 'cp_fornecedores_theme',
  VIEW_MODE: 'cp_fornecedores_view_mode',
  SESSION: 'cp_fornecedores_session',
  DEMO_DIVIDAS: 'cp_fornecedores_demo_dividas',
  DEMO_PAGAMENTOS: 'cp_fornecedores_demo_pagamentos',
  DEMO_USERS: 'cp_fornecedores_demo_users',
  DEMO_FORNECEDORES: 'cp_fornecedores_demo_fornecedores'
};

if (localStorage.getItem(STORAGE_KEYS.CONFIG_VER) !== CONFIG_VERSION) {
  localStorage.removeItem(STORAGE_KEYS.API_URL);
  localStorage.removeItem(STORAGE_KEYS.FORCE_DEMO);
  localStorage.setItem(STORAGE_KEYS.CONFIG_VER, CONFIG_VERSION);
}

export function getApiUrl() {
  if (localStorage.getItem(STORAGE_KEYS.FORCE_DEMO) === 'true') {
    return '';
  }
  const saved = (localStorage.getItem(STORAGE_KEYS.API_URL) || '').trim();
  return saved || DEFAULT_API_URL;
}

export function setApiUrl(url) {
  const clean = (url || '').trim();
  if (clean) {
    localStorage.removeItem(STORAGE_KEYS.FORCE_DEMO);
    localStorage.setItem(STORAGE_KEYS.API_URL, clean);
  } else {
    localStorage.setItem(STORAGE_KEYS.FORCE_DEMO, 'true');
    localStorage.removeItem(STORAGE_KEYS.API_URL);
  }
}

export function isLocalCsvServer() {
  if (getApiUrl()) return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

export function isOnlineMode() {
  return Boolean(getApiUrl()) || isLocalCsvServer();
}
