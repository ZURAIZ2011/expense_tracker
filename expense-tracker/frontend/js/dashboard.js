/**
 * dashboard.js — ES Module Controller for index.html (Phase 4: Full-Stack)
 *
 * Fetches financial summary, chart analytics, and recent transactions from
 * the Express + MongoDB backend via api.js.
 */

import {
  CATEGORY_META,
  getTransactions,
  getSummary,
  getAnalytics,
  formatPKR,
  formatDate,
  escapeHtml,
  showToast,
  initShell,
} from './api.js';
import { renderAllCharts } from './charts.js';

const RECENT_LIMIT = 6;

function updateKpiCards(summary) {
  const balanceEl = document.getElementById('kpi-balance');
  const incomeEl = document.getElementById('kpi-income');
  const expenseEl = document.getElementById('kpi-expense');
  const savingsEl = document.getElementById('kpi-savings');

  const balanceTrendEl = document.getElementById('kpi-balance-trend');
  const incomeCountEl = document.getElementById('kpi-income-count');
  const expenseCountEl = document.getElementById('kpi-expense-count');
  const savingsStatusEl = document.getElementById('kpi-savings-status');

  if (balanceEl) {
    balanceEl.textContent = formatPKR(summary.balance);
    balanceEl.classList.toggle('negative', summary.balance < 0);
  }
  if (incomeEl) incomeEl.textContent = formatPKR(summary.totalIncome);
  if (expenseEl) expenseEl.textContent = formatPKR(summary.totalExpense);
  if (savingsEl) {
    savingsEl.textContent = `${summary.savingsRate.toFixed(1)}%`;
    savingsEl.classList.toggle('negative', summary.savingsRate < 0);
  }

  if (balanceTrendEl) {
    if (summary.balance > 0) {
      balanceTrendEl.textContent = 'Surplus';
      balanceTrendEl.className = 'trend-pill positive';
    } else if (summary.balance < 0) {
      balanceTrendEl.textContent = 'Deficit';
      balanceTrendEl.className = 'trend-pill negative';
    } else {
      balanceTrendEl.textContent = 'Break-even';
      balanceTrendEl.className = 'trend-pill neutral';
    }
  }

  if (incomeCountEl) {
    incomeCountEl.textContent = `${summary.incomeCount} ${summary.incomeCount === 1 ? 'entry' : 'entries'}`;
  }
  if (expenseCountEl) {
    expenseCountEl.textContent = `${summary.expenseCount} ${summary.expenseCount === 1 ? 'entry' : 'entries'}`;
  }
  if (savingsStatusEl) {
    if (summary.totalIncome === 0) {
      savingsStatusEl.textContent = 'No income';
      savingsStatusEl.className = 'trend-pill neutral';
    } else if (summary.savingsRate >= 30) {
      savingsStatusEl.textContent = 'Healthy';
      savingsStatusEl.className = 'trend-pill positive';
    } else if (summary.savingsRate >= 0) {
      savingsStatusEl.textContent = 'Moderate';
      savingsStatusEl.className = 'trend-pill neutral';
    } else {
      savingsStatusEl.textContent = 'Overspending';
      savingsStatusEl.className = 'trend-pill negative';
    }
  }
}

function renderRecentTransactions(transactions) {
  const container = document.getElementById('recent-transactions-container');
  if (!container) return;

  const recent = transactions.slice(0, RECENT_LIMIT);

  if (!recent.length) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="5" width="18" height="14" rx="2"></rect>
            <path d="M3 10h18"></path>
          </svg>
        </div>
        <h3>No transactions yet</h3>
        <p>Add your first income or expense entry to store it in MongoDB and populate your dashboard.</p>
        <a href="add-transaction.html" class="btn btn-primary btn-sm">Add Transaction</a>
      </div>
    `;
    return;
  }

  const rowsHtml = recent
    .map((tx) => {
      const meta = CATEGORY_META[tx.category] || CATEGORY_META.Other;
      return `
        <tr>
          <td>
            <div class="tx-title-cell">
              <div class="tx-avatar" style="background:${escapeHtml(meta.bg)};color:${escapeHtml(meta.color)}">
                ${escapeHtml(meta.code)}
              </div>
              <div class="tx-title-meta">
                <div class="tx-title">${escapeHtml(tx.title)}</div>
                <div class="tx-desc">${escapeHtml(tx.description || tx.category)}</div>
              </div>
            </div>
          </td>
          <td>
            <span class="category-badge">
              <span class="category-dot" style="background:${escapeHtml(meta.color)}"></span>
              ${escapeHtml(tx.category)}
            </span>
          </td>
          <td class="tx-date">${escapeHtml(formatDate(tx.date))}</td>
          <td class="text-right">
            <span class="tx-amount ${escapeHtml(tx.type)}">
              ${escapeHtml(formatPKR(tx.amount, { showSign: true, type: tx.type }))}
            </span>
          </td>
        </tr>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="table-responsive">
      <table class="data-table compact">
        <thead>
          <tr>
            <th>Transaction</th>
            <th>Category</th>
            <th>Date</th>
            <th class="text-right">Amount</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function renderApiError(message) {
  const container = document.getElementById('recent-transactions-container');
  if (container) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon" style="color:var(--expense);background:var(--expense-soft);border-color:var(--expense-border);">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="9"></circle>
            <path d="M12 8v4M12 16h.01"></path>
          </svg>
        </div>
        <h3>Backend Connection Error</h3>
        <p>${escapeHtml(message)}</p>
        <button type="button" class="btn btn-secondary btn-sm" id="retry-dashboard-btn">Retry</button>
      </div>
    `;
    document.getElementById('retry-dashboard-btn')?.addEventListener('click', loadDashboard);
  }
}

async function loadDashboard() {
  try {
    const [transactions, summary, analytics] = await Promise.all([
      getTransactions(),
      getSummary(),
      getAnalytics(),
    ]);

    updateKpiCards(summary);
    renderRecentTransactions(transactions);
    renderAllCharts(analytics);
  } catch (err) {
    renderApiError(err.message);
    renderAllCharts({ monthly: [], categoryBreakdown: [] });
    showToast(err.message, 'error');
  }
}

initShell(loadDashboard);
loadDashboard();
