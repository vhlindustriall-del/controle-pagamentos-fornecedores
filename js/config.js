export const DEFAULT_API_URL =
  'https://script.google.com/macros/s/AKfycbxpXeOMBCm9zAu6WaD59Q3sUUxDK4BS6Yn5QIKLmpV4zZO7kUJ79HRuyampLNZvkMFX/exec';

export const STORAGE_KEYS = {
  API_URL: 'cp_fornecedores_api_url',
  FORCE_DEMO: 'cp_fornecedores_force_demo',
  THEME: 'cp_fornecedores_theme',
  VIEW_MODE: 'cp_fornecedores_view_mode',
  SESSION: 'cp_fornecedores_session',
  DEMO_DIVIDAS: 'cp_fornecedores_demo_dividas',
  DEMO_PAGAMENTOS: 'cp_fornecedores_demo_pagamentos',
  DEMO_USERS: 'cp_fornecedores_demo_users'
};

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
