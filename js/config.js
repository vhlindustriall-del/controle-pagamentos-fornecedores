export const DEFAULT_API_URL =
  'https://script.google.com/macros/s/AKfycbz2cvaTHTuo1QuV_ZrfCRyRcd0pccO9U0zgj1H8thX6dQ5SnhYLZa59tugoqQQr-Whp/exec';

export const STORAGE_KEYS = {
  API_URL: 'cp_fornecedores_api_url',
  THEME: 'cp_fornecedores_theme',
  VIEW_MODE: 'cp_fornecedores_view_mode',
  DEMO_DIVIDAS: 'cp_fornecedores_demo_dividas',
  DEMO_PAGAMENTOS: 'cp_fornecedores_demo_pagamentos'
};

export function getApiUrl() {
  const saved = localStorage.getItem(STORAGE_KEYS.API_URL);
  if (saved !== null) return saved.trim();
  return DEFAULT_API_URL;
}

export function setApiUrl(url) {
  const clean = (url || '').trim();
  localStorage.setItem(STORAGE_KEYS.API_URL, clean);
}

export function isLocalCsvServer() {
  if (getApiUrl()) return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

export function isOnlineMode() {
  return Boolean(getApiUrl()) || isLocalCsvServer();
}
