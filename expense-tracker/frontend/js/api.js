/**
 * api.js — ES Module REST API Client & Shared Helpers (Phase 4: Full-Stack)
 *
 * Connects the frontend directly to the Express + MongoDB backend using
 * the native Fetch API. All CRUD, summary, analytics, search, and filter
 * operations now flow through the REST API endpoints.
 */

export const API_BASE_URL = globalThis.__API_BASE_URL__ || 'http://localhost:5000/api';

/**
 * Exact predefined categories from plan.txt
 */
export const CATEGORIES = [
  'Food',
  'Shopping',
  'Transport',
  'Education',
  'Entertainment',
  'Healthcare',
  'Bills',
  'Salary',
  'Freelancing',
  'Business',
  'Other',
];

/**
 * Category visual metadata (colors & initials for badges/charts)
 */
export const CATEGORY_META = {
  Food: { color: '#f97316', bg: '#fff7ed', code: 'FD' },
  Shopping: { color: '#ec4899', bg: '#fdf2f8', code: 'SH' },
  Transport: { color: '#3b82f6', bg: '#eff6ff', code: 'TR' },
  Education: { color: '#8b5cf6', bg: '#f5f3ff', code: 'ED' },
  Entertainment: { color: '#a855f7', bg: '#faf5ff', code: 'EN' },
  Healthcare: { color: '#ef4444', bg: '#fef2f2', code: 'HC' },
  Bills: { color: '#eab308', bg: '#fefce8', code: 'BL' },
  Salary: { color: '#10b981', bg: '#ecfdf5', code: 'SL' },
  Freelancing: { color: '#0d9488', bg: '#f0fdfa', code: 'FL' },
  Business: { color: '#059669', bg: '#ecfdf5', code: 'BS' },
  Other: { color: '#64748b', bg: '#f1f5f9', code: 'OT' },
};

export const EXPENSE_PRIORITY_CATEGORIES = [
  'Food',
  'Bills',
  'Transport',
  'Shopping',
  'Healthcare',
  'Education',
  'Entertainment',
  'Other',
  'Business',
  'Freelancing',
  'Salary',
];

export const INCOME_PRIORITY_CATEGORIES = [
  'Salary',
  'Freelancing',
  'Business',
  'Other',
  'Education',
  'Food',
  'Shopping',
  'Transport',
  'Entertainment',
  'Healthcare',
  'Bills',
];

/* ==========================================================================
   Core Fetch Helper
   ========================================================================== */

async function apiRequest(endpoint, { method = 'GET', body = undefined } = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const options = {
    method,
    headers: {
      Accept: 'application/json',
    },
  };

  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(url, options);
  } catch (networkErr) {
    const err = new Error(
      `Cannot reach the backend API at ${API_BASE_URL}. Make sure the Express server and MongoDB are running.`
    );
    err.isNetworkError = true;
    err.cause = networkErr;
    throw err;
  }

  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  } else {
    const text = await response.text();
    payload = { success: response.ok, message: text || response.statusText };
  }

  if (!response.ok || payload?.success === false) {
    const err = new Error(payload?.message || `Request failed with status ${response.status}.`);
    err.status = response.status;
    if (payload?.errors && typeof payload.errors === 'object') {
      err.fields = payload.errors;
    }
    throw err;
  }

  return payload;
}

/* ==========================================================================
   Client-Side Validation Helper (Mirrors Mongoose Rules for Fast Feedback)
   ========================================================================== */

export function validateTransactionInput(payload = {}) {
  const errors = {};
  const title = String(payload.title ?? '').trim();
  const amount = Number(payload.amount);
  const type = String(payload.type ?? '').trim().toLowerCase();
  const category = String(payload.category ?? '').trim();
  const description = String(payload.description ?? '').trim();
  const date = String(payload.date ?? '').trim();

  if (!title) {
    errors.title = 'Title is required.';
  } else if (title.length > 80) {
    errors.title = 'Title must be 80 characters or fewer.';
  }

  if (payload.amount === '' || payload.amount === null || payload.amount === undefined || Number.isNaN(amount)) {
    errors.amount = 'Enter a valid amount in PKR.';
  } else if (amount <= 0) {
    errors.amount = 'Amount must be greater than zero.';
  } else if (amount > 999999999) {
    errors.amount = 'Amount exceeds the supported maximum.';
  }

  if (type !== 'income' && type !== 'expense') {
    errors.type = 'Transaction type must be income or expense.';
  }

  if (!CATEGORIES.includes(category)) {
    errors.category = 'Please choose a valid category.';
  }

  if (!date || Number.isNaN(Date.parse(date))) {
    errors.date = 'Please provide a valid date.';
  }

  if (description.length > 240) {
    errors.description = 'Description must be 240 characters or fewer.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data: {
      title,
      amount: Math.round(amount * 100) / 100,
      type,
      category,
      description,
      date,
    },
  };
}

function computeSummaryFromList(list) {
  let totalIncome = 0;
  let totalExpense = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const tx of list) {
    const amount = Number(tx.amount) || 0;
    if (tx.type === 'income') {
      totalIncome += amount;
      incomeCount += 1;
    } else if (tx.type === 'expense') {
      totalExpense += amount;
      expenseCount += 1;
    }
  }

  const balance = Math.round((totalIncome - totalExpense) * 100) / 100;
  const savingsRate = totalIncome > 0 ? Math.round((balance / totalIncome) * 1000) / 10 : 0;

  return {
    currency: 'PKR',
    totalIncome,
    totalExpense,
    balance,
    savingsRate,
    incomeCount,
    expenseCount,
    totalCount: list.length,
  };
}

/* ==========================================================================
   Public Async REST API Functions
   ========================================================================== */

/** GET /api/health */
export async function checkHealth() {
  return apiRequest('/health');
}

/** GET /api/transactions?type=&category=&search= */
export async function getTransactions(filters = {}) {
  const params = new URLSearchParams();

  if (filters.type && filters.type !== 'all') {
    params.set('type', filters.type);
  }
  if (filters.category && filters.category !== 'all') {
    params.set('category', filters.category);
  }
  if (filters.search && filters.search.trim()) {
    params.set('search', filters.search.trim());
  }

  const query = params.toString();
  const payload = await apiRequest(query ? `/transactions?${query}` : '/transactions');
  return Array.isArray(payload.data) ? payload.data : [];
}

/** GET /api/transactions/:id */
export async function getTransactionById(id) {
  const payload = await apiRequest(`/transactions/${encodeURIComponent(id)}`);
  return payload.data || null;
}

/** POST /api/transactions */
export async function createTransaction(input) {
  const validation = validateTransactionInput(input);
  if (!validation.isValid) {
    const error = new Error('Validation failed.');
    error.fields = validation.errors;
    throw error;
  }

  const payload = await apiRequest('/transactions', {
    method: 'POST',
    body: validation.data,
  });
  return payload.data;
}

/** PUT /api/transactions/:id */
export async function updateTransaction(id, input) {
  const validation = validateTransactionInput(input);
  if (!validation.isValid) {
    const error = new Error('Validation failed.');
    error.fields = validation.errors;
    throw error;
  }

  const payload = await apiRequest(`/transactions/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: validation.data,
  });
  return payload.data;
}

/** DELETE /api/transactions/:id */
export async function deleteTransaction(id) {
  const payload = await apiRequest(`/transactions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return payload.data;
}

/**
 * GET /api/transactions/summary
 * If a filtered list override is passed (for the transactions page summary strip),
 * calculates totals locally from that already-fetched database subset.
 */
export async function getSummary(transactionsOverride = null) {
  if (Array.isArray(transactionsOverride)) {
    return computeSummaryFromList(transactionsOverride);
  }

  const payload = await apiRequest('/transactions/summary');
  return payload.data;
}

/** GET /api/transactions/analytics */
export async function getAnalytics() {
  const payload = await apiRequest('/transactions/analytics');
  return payload.data || { monthly: [], categoryBreakdown: [] };
}

/* ==========================================================================
   Shared Formatting & UI Helpers
   ========================================================================== */

const pkrFormatter = new Intl.NumberFormat('en-PK', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatPKR(amount, { showSign = false, type = null } = {}) {
  const numeric = Number(amount) || 0;
  const formatted = `PKR ${pkrFormatter.format(Math.abs(numeric))}`;
  if (showSign) {
    if (type === 'income') return `+ ${formatted}`;
    if (type === 'expense') return `- ${formatted}`;
    if (numeric > 0) return `+ ${formatted}`;
    if (numeric < 0) return `- ${formatted}`;
  } else if (numeric < 0) {
    return `-${formatted}`;
  }
  return formatted;
}

export function formatShortPKR(amount) {
  const n = Number(amount) || 0;
  const abs = Math.abs(n);
  if (abs >= 1000000) return `PKR ${(n / 1000000).toFixed(1)}M`;
  if (abs >= 1000) return `PKR ${(n / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}k`;
  return `PKR ${n}`;
}

export function formatDate(isoDate) {
  if (!isoDate) return '—';
  const [y, m, d] = String(isoDate).split('T')[0].split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function showToast(message, variant = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    container.setAttribute('aria-live', 'polite');
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${variant}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('fade-out');
    setTimeout(() => toast.remove(), 220);
  }, 3200);
}

/**
 * Update the live backend connection badge in the topbar
 */
export async function updateApiStatusPill() {
  const pill = document.getElementById('api-status-pill');
  const label = document.getElementById('api-status-label');
  if (!pill || !label) return;

  try {
    const health = await checkHealth();
    if (health?.success && health?.database === 'connected') {
      pill.className = 'data-mode-pill connected';
      pill.title = `Connected to ${API_BASE_URL} (MongoDB)`;
      label.textContent = 'Live API';
    } else {
      pill.className = 'data-mode-pill offline';
      pill.title = health?.message || 'Database disconnected';
      label.textContent = 'DB Offline';
    }
  } catch (err) {
    pill.className = 'data-mode-pill offline';
    pill.title = err.message;
    label.textContent = 'API Offline';
  }
}

/**
 * Shared layout interactions: mobile sidebar drawer, current date chip,
 * API health status badge, and manual refresh button.
 */
export function initShell(onRefresh = null) {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const openBtn = document.getElementById('menu-toggle');
  const closeBtn = document.getElementById('sidebar-close');
  const dateChip = document.getElementById('current-date-label');
  const refreshBtn = document.getElementById('refresh-data-btn');

  if (dateChip) {
    dateChip.textContent = new Date().toLocaleDateString('en-PK', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }

  const openSidebar = () => {
    sidebar?.classList.add('open');
    backdrop?.classList.add('visible');
    document.body.style.overflow = 'hidden';
  };

  const closeSidebar = () => {
    sidebar?.classList.remove('open');
    backdrop?.classList.remove('visible');
    document.body.style.overflow = '';
  };

  openBtn?.addEventListener('click', openSidebar);
  closeBtn?.addEventListener('click', closeSidebar);
  backdrop?.addEventListener('click', closeSidebar);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar?.classList.contains('open')) {
      closeSidebar();
    }
  });

  refreshBtn?.addEventListener('click', async () => {
    await updateApiStatusPill();
    if (typeof onRefresh === 'function') {
      await onRefresh();
    }
    showToast('Data refreshed from database.', 'info');
  });

  updateApiStatusPill();
}
