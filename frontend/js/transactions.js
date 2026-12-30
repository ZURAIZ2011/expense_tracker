/**
 * transactions.js — ES Module Controller for (Phase 4: Full-Stack):
 *  - transactions.html (DB history table, server search/filter, edit/delete modals)
 *  - add-transaction.html (dedicated income & expense forms saving to MongoDB)
 */

import {
  CATEGORIES,
  CATEGORY_META,
  EXPENSE_PRIORITY_CATEGORIES,
  INCOME_PRIORITY_CATEGORIES,
  getTransactions,
  getTransactionById,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  getSummary,
  formatPKR,
  formatDate,
  getTodayISO,
  escapeHtml,
  showToast,
  initShell,
} from './api.js';

/* ==========================================================================
   Shared Helpers
   ========================================================================== */

function populateCategorySelect(selectEl, categories, { includeAll = false, selectedValue = '' } = {}) {
  if (!selectEl) return;
  const options = [];
  if (includeAll) {
    options.push('<option value="all">All Categories</option>');
  }
  for (const cat of categories) {
    const selected = cat === selectedValue ? ' selected' : '';
    options.push(`<option value="${escapeHtml(cat)}"${selected}>${escapeHtml(cat)}</option>`);
  }
  selectEl.innerHTML = options.join('');
}

function clearFormErrors(form) {
  if (!form) return;
  form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
  form.querySelectorAll('.form-error').forEach((el) => {
    el.textContent = '';
  });
}

function displayFormErrors(form, fieldErrors = {}) {
  if (!form) return;
  Object.entries(fieldErrors).forEach(([field, message]) => {
    const input = form.querySelector(`[name="${field}"]`);
    const errorEl = form.querySelector(`[data-error-for="${field}"]`);
    if (input) input.classList.add('is-invalid');
    if (errorEl) errorEl.textContent = message;
  });
}

function wireLiveErrorClear(form) {
  if (!form) return;
  form.querySelectorAll('input, select, textarea').forEach((field) => {
    const clear = () => {
      field.classList.remove('is-invalid');
      const errorEl = form.querySelector(`[data-error-for="${field.name}"]`);
      if (errorEl) errorEl.textContent = '';
    };
    field.addEventListener('input', clear);
    field.addEventListener('change', clear);
  });
}

function setSubmitting(form, isBusy) {
  const submitBtn = form?.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = isBusy;
}

function debounce(fn, delayMs = 220) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delayMs);
  };
}

/* ==========================================================================
   Page 1: transactions.html Controller
   ========================================================================== */

function initTransactionsListPage() {
  const tableContainer = document.getElementById('transactions-table-container');
  const searchInput = document.getElementById('search-input');
  const typeFilter = document.getElementById('type-filter');
  const categoryFilter = document.getElementById('category-filter');
  const sortSelect = document.getElementById('sort-select');
  const clearFiltersBtn = document.getElementById('clear-filters-btn');
  const countBadge = document.getElementById('results-count-label');

  // Mini summary stats
  const statCount = document.getElementById('stat-count');
  const statIncome = document.getElementById('stat-income');
  const statExpense = document.getElementById('stat-expense');
  const statNet = document.getElementById('stat-net');

  // Edit modal elements
  const editOverlay = document.getElementById('edit-modal-overlay');
  const editForm = document.getElementById('edit-transaction-form');
  const editCloseBtn = document.getElementById('edit-modal-close');
  const editCancelBtn = document.getElementById('edit-modal-cancel');
  const editCategorySelect = document.getElementById('edit-category');

  // Delete modal elements
  const deleteOverlay = document.getElementById('delete-modal-overlay');
  const deleteTargetEl = document.getElementById('delete-target-preview');
  const deleteCloseBtn = document.getElementById('delete-modal-close');
  const deleteCancelBtn = document.getElementById('delete-modal-cancel');
  const deleteConfirmBtn = document.getElementById('delete-modal-confirm');

  let editingId = null;
  let deletingId = null;

  populateCategorySelect(categoryFilter, CATEGORIES, { includeAll: true });
  populateCategorySelect(editCategorySelect, CATEGORIES);
  wireLiveErrorClear(editForm);

  function applySort(list, mode) {
    const copy = [...list];
    switch (mode) {
      case 'oldest':
        return copy.sort((a, b) => new Date(a.date) - new Date(b.date));
      case 'highest':
        return copy.sort((a, b) => Number(b.amount) - Number(a.amount));
      case 'lowest':
        return copy.sort((a, b) => Number(a.amount) - Number(b.amount));
      case 'newest':
      default:
        return copy.sort((a, b) => new Date(b.date) - new Date(a.date));
    }
  }

  function updateFilteredStats(summary) {
    if (statCount) statCount.textContent = String(summary.totalCount);
    if (statIncome) statIncome.textContent = formatPKR(summary.totalIncome);
    if (statExpense) statExpense.textContent = formatPKR(summary.totalExpense);
    if (statNet) {
      statNet.textContent = formatPKR(summary.balance);
      statNet.classList.toggle('expense', summary.balance < 0);
      statNet.classList.toggle('income', summary.balance > 0);
    }
    if (countBadge) {
      countBadge.textContent = `${summary.totalCount} ${summary.totalCount === 1 ? 'record' : 'records'}`;
    }
  }

  function renderErrorState(message) {
    if (!tableContainer) return;
    tableContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon" style="color:var(--expense);background:var(--expense-soft);border-color:var(--expense-border);">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="9"></circle>
            <path d="M12 8v4M12 16h.01"></path>
          </svg>
        </div>
        <h3>Could Not Load Transactions</h3>
        <p>${escapeHtml(message)}</p>
        <button type="button" class="btn btn-secondary btn-sm" id="retry-list-btn">Retry</button>
      </div>
    `;
    document.getElementById('retry-list-btn')?.addEventListener('click', refreshList);
  }

  function renderTable(list) {
    if (!tableContainer) return;

    if (!list.length) {
      const hasFilters =
        Boolean(searchInput?.value.trim()) ||
        (typeFilter && typeFilter.value !== 'all') ||
        (categoryFilter && categoryFilter.value !== 'all');

      tableContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="7"></circle>
              <path d="M21 21l-4.35-4.35"></path>
            </svg>
          </div>
          <h3>${hasFilters ? 'No matching transactions' : 'No transactions recorded'}</h3>
          <p>${
            hasFilters
              ? 'Try clearing your search term or adjusting the category and type filters.'
              : 'Get started by adding an income or expense transaction.'
          }</p>
          ${
            hasFilters
              ? '<button type="button" class="btn btn-secondary btn-sm" id="empty-clear-btn">Clear Filters</button>'
              : '<a href="add-transaction.html" class="btn btn-primary btn-sm">Add Transaction</a>'
          }
        </div>
      `;

      document.getElementById('empty-clear-btn')?.addEventListener('click', resetFilters);
      return;
    }

    const rowsHtml = list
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
                  <div class="tx-desc">${escapeHtml(tx.description || 'No description')}</div>
                </div>
              </div>
            </td>
            <td>
              <span class="category-badge">
                <span class="category-dot" style="background:${escapeHtml(meta.color)}"></span>
                ${escapeHtml(tx.category)}
              </span>
            </td>
            <td>
              <span class="type-badge ${escapeHtml(tx.type)}">${escapeHtml(tx.type)}</span>
            </td>
            <td class="tx-date">${escapeHtml(formatDate(tx.date))}</td>
            <td class="text-right">
              <span class="tx-amount ${escapeHtml(tx.type)}">
                ${escapeHtml(formatPKR(tx.amount, { showSign: true, type: tx.type }))}
              </span>
            </td>
            <td class="text-right">
              <div class="actions-group">
                <button
                  type="button"
                  class="icon-btn edit"
                  data-action="edit"
                  data-id="${escapeHtml(tx._id)}"
                  title="Edit transaction"
                  aria-label="Edit ${escapeHtml(tx.title)}"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 20h9"></path>
                    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
                  </svg>
                </button>
                <button
                  type="button"
                  class="icon-btn delete"
                  data-action="delete"
                  data-id="${escapeHtml(tx._id)}"
                  title="Delete transaction"
                  aria-label="Delete ${escapeHtml(tx.title)}"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3 6h18"></path>
                    <path d="M8 6V4h8v2"></path>
                    <path d="M19 6l-1 14H6L5 6"></path>
                    <path d="M10 11v6M14 11v6"></path>
                  </svg>
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    tableContainer.innerHTML = `
      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th>Title &amp; Description</th>
              <th>Category</th>
              <th>Type</th>
              <th>Date</th>
              <th class="text-right">Amount</th>
              <th class="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  async function refreshList() {
    try {
      const filtered = await getTransactions({
        search: searchInput?.value || '',
        type: typeFilter?.value || 'all',
        category: categoryFilter?.value || 'all',
      });

      const sorted = applySort(filtered, sortSelect?.value || 'newest');
      const summary = await getSummary(sorted);
      updateFilteredStats(summary);
      renderTable(sorted);
    } catch (err) {
      renderErrorState(err.message);
      showToast(err.message, 'error');
    }
  }

  function resetFilters() {
    if (searchInput) searchInput.value = '';
    if (typeFilter) typeFilter.value = 'all';
    if (categoryFilter) categoryFilter.value = 'all';
    if (sortSelect) sortSelect.value = 'newest';
    refreshList();
  }

  async function openEditModal(id) {
    try {
      const tx = await getTransactionById(id);
      if (!tx || !editForm || !editOverlay) return;

      editingId = tx._id;
      clearFormErrors(editForm);
      editForm.querySelector('[name="title"]').value = tx.title;
      editForm.querySelector('[name="amount"]').value = tx.amount;
      editForm.querySelector('[name="type"]').value = tx.type;
      editForm.querySelector('[name="category"]').value = tx.category;
      editForm.querySelector('[name="date"]').value = String(tx.date).split('T')[0];
      editForm.querySelector('[name="description"]').value = tx.description || '';

      editOverlay.classList.add('open');
      editOverlay.setAttribute('aria-hidden', 'false');
      editForm.querySelector('[name="title"]').focus();
    } catch (err) {
      showToast(err.message || 'Could not load transaction details.', 'error');
    }
  }

  function closeEditModal() {
    editingId = null;
    editOverlay?.classList.remove('open');
    editOverlay?.setAttribute('aria-hidden', 'true');
  }

  async function openDeleteModal(id) {
    try {
      const tx = await getTransactionById(id);
      if (!tx || !deleteOverlay) return;

      deletingId = tx._id;
      if (deleteTargetEl) {
        deleteTargetEl.innerHTML = `
          <strong>${escapeHtml(tx.title)}</strong>
          <span>${escapeHtml(formatPKR(tx.amount, { showSign: true, type: tx.type }))}</span>
        `;
      }
      deleteOverlay.classList.add('open');
      deleteOverlay.setAttribute('aria-hidden', 'false');
    } catch (err) {
      showToast(err.message || 'Could not load transaction.', 'error');
    }
  }

  function closeDeleteModal() {
    deletingId = null;
    deleteOverlay?.classList.remove('open');
    deleteOverlay?.setAttribute('aria-hidden', 'true');
  }

  // Event bindings (debounced search calls Express/MongoDB)
  searchInput?.addEventListener('input', debounce(refreshList, 250));
  typeFilter?.addEventListener('change', refreshList);
  categoryFilter?.addEventListener('change', refreshList);
  sortSelect?.addEventListener('change', refreshList);
  clearFiltersBtn?.addEventListener('click', resetFilters);

  tableContainer?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (action === 'edit') openEditModal(id);
    if (action === 'delete') openDeleteModal(id);
  });

  editForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!editingId) return;
    clearFormErrors(editForm);
    setSubmitting(editForm, true);

    const payload = {
      title: editForm.querySelector('[name="title"]').value,
      amount: editForm.querySelector('[name="amount"]').value,
      type: editForm.querySelector('[name="type"]').value,
      category: editForm.querySelector('[name="category"]').value,
      date: editForm.querySelector('[name="date"]').value,
      description: editForm.querySelector('[name="description"]').value,
    };

    try {
      await updateTransaction(editingId, payload);
      closeEditModal();
      showToast('Transaction updated in database.');
      await refreshList();
    } catch (err) {
      if (err.fields) {
        displayFormErrors(editForm, err.fields);
      } else {
        showToast(err.message || 'Could not update transaction.', 'error');
      }
    } finally {
      setSubmitting(editForm, false);
    }
  });

  deleteConfirmBtn?.addEventListener('click', async () => {
    if (!deletingId) return;
    deleteConfirmBtn.disabled = true;
    try {
      await deleteTransaction(deletingId);
      closeDeleteModal();
      showToast('Transaction deleted from database.', 'info');
      await refreshList();
    } catch (err) {
      showToast(err.message || 'Could not delete transaction.', 'error');
    } finally {
      deleteConfirmBtn.disabled = false;
    }
  });

  editCloseBtn?.addEventListener('click', closeEditModal);
  editCancelBtn?.addEventListener('click', closeEditModal);
  editOverlay?.addEventListener('click', (e) => {
    if (e.target === editOverlay) closeEditModal();
  });

  deleteCloseBtn?.addEventListener('click', closeDeleteModal);
  deleteCancelBtn?.addEventListener('click', closeDeleteModal);
  deleteOverlay?.addEventListener('click', (e) => {
    if (e.target === deleteOverlay) closeDeleteModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (editOverlay?.classList.contains('open')) closeEditModal();
      if (deleteOverlay?.classList.contains('open')) closeDeleteModal();
    }
  });

  initShell(refreshList);
  refreshList();
}

/* ==========================================================================
   Page 2: add-transaction.html Controller
   ========================================================================== */

function initAddTransactionPage() {
  const expenseForm = document.getElementById('expense-form');
  const incomeForm = document.getElementById('income-form');
  const tabs = document.querySelectorAll('.type-tab[data-tab]');
  const snapshotBalance = document.getElementById('snapshot-balance');
  const snapshotIncome = document.getElementById('snapshot-income');
  const snapshotExpense = document.getElementById('snapshot-expense');
  const recentListEl = document.getElementById('add-page-recent-list');

  populateCategorySelect(
    document.getElementById('expense-category'),
    EXPENSE_PRIORITY_CATEGORIES,
    { selectedValue: 'Food' }
  );
  populateCategorySelect(
    document.getElementById('income-category'),
    INCOME_PRIORITY_CATEGORIES,
    { selectedValue: 'Salary' }
  );

  const today = getTodayISO();
  const expenseDateInput = document.getElementById('expense-date');
  const incomeDateInput = document.getElementById('income-date');
  if (expenseDateInput) expenseDateInput.value = today;
  if (incomeDateInput) incomeDateInput.value = today;

  wireLiveErrorClear(expenseForm);
  wireLiveErrorClear(incomeForm);

  function setActiveTab(type) {
    const active = type === 'income' ? 'income' : 'expense';
    tabs.forEach((tab) => {
      const isMatch = tab.dataset.tab === active;
      tab.classList.toggle('active', isMatch);
      tab.setAttribute('aria-selected', String(isMatch));
    });
    if (expenseForm) expenseForm.hidden = active !== 'expense';
    if (incomeForm) incomeForm.hidden = active !== 'income';
  }

  const params = new URLSearchParams(window.location.search);
  setActiveTab(params.get('type') === 'income' ? 'income' : 'expense');

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => setActiveTab(tab.dataset.tab));
  });

  async function refreshSidebarSummary() {
    try {
      const [summary, transactions] = await Promise.all([getSummary(), getTransactions()]);
      if (snapshotBalance) {
        snapshotBalance.textContent = formatPKR(summary.balance);
        snapshotBalance.style.color = summary.balance < 0 ? 'var(--expense)' : 'var(--text-primary)';
      }
      if (snapshotIncome) snapshotIncome.textContent = formatPKR(summary.totalIncome);
      if (snapshotExpense) snapshotExpense.textContent = formatPKR(summary.totalExpense);

      if (recentListEl) {
        const recent = transactions.slice(0, 5);
        if (!recent.length) {
          recentListEl.innerHTML = `<div style="padding:20px;text-align:center;color:var(--text-muted);font-size:0.85rem;">No transactions in database yet.</div>`;
          return;
        }

        recentListEl.innerHTML = recent
          .map((tx) => {
            const meta = CATEGORY_META[tx.category] || CATEGORY_META.Other;
            return `
              <div class="recent-item">
                <div class="recent-item-left">
                  <div class="tx-avatar" style="background:${escapeHtml(meta.bg)};color:${escapeHtml(meta.color)};width:34px;height:34px;font-size:0.78rem;">
                    ${escapeHtml(meta.code)}
                  </div>
                  <div class="recent-item-info">
                    <div class="recent-item-title">${escapeHtml(tx.title)}</div>
                    <div class="recent-item-sub">${escapeHtml(tx.category)} · ${escapeHtml(formatDate(tx.date))}</div>
                  </div>
                </div>
                <span class="tx-amount ${escapeHtml(tx.type)}" style="font-size:0.84rem;">
                  ${escapeHtml(formatPKR(tx.amount, { showSign: true, type: tx.type }))}
                </span>
              </div>
            `;
          })
          .join('');
      }
    } catch (err) {
      if (recentListEl) {
        recentListEl.innerHTML = `<div style="padding:18px;text-align:center;color:var(--expense);font-size:0.82rem;">${escapeHtml(err.message)}</div>`;
      }
    }
  }

  function handleFormSubmit(form, type, defaultCategory) {
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearFormErrors(form);
      setSubmitting(form, true);

      const payload = {
        title: form.querySelector('[name="title"]').value,
        amount: form.querySelector('[name="amount"]').value,
        type,
        category: form.querySelector('[name="category"]').value,
        date: form.querySelector('[name="date"]').value,
        description: form.querySelector('[name="description"]').value,
      };

      try {
        await createTransaction(payload);
        form.reset();
        form.querySelector('[name="date"]').value = getTodayISO();
        form.querySelector('[name="category"]').value = defaultCategory;
        showToast(
          type === 'income' ? 'Income saved to database.' : 'Expense saved to database.'
        );
        await refreshSidebarSummary();
      } catch (err) {
        if (err.fields) {
          displayFormErrors(form, err.fields);
        } else {
          showToast(err.message || 'Could not save transaction.', 'error');
        }
      } finally {
        setSubmitting(form, false);
      }
    });
  }

  handleFormSubmit(expenseForm, 'expense', 'Food');
  handleFormSubmit(incomeForm, 'income', 'Salary');

  initShell(refreshSidebarSummary);
  refreshSidebarSummary();
}

/* ==========================================================================
   Bootstrap Based on Active Page DOM
   ========================================================================== */

if (document.getElementById('transactions-table-container')) {
  initTransactionsListPage();
} else if (document.getElementById('expense-form') || document.getElementById('income-form')) {
  initAddTransactionPage();
}
