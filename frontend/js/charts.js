/**
 * charts.js — ES Module Chart.js Visualizations
 *
 * Renders the three core dashboard charts defined in plan.txt:
 *  1. Income vs Expense Chart (Grouped Bar)
 *  2. Monthly Expenses Chart (Smooth Area Line)
 *  3. Category-wise Expense Pie/Doughnut Chart (with custom legend)
 */

import { formatPKR, formatShortPKR, escapeHtml } from './api.js';

const chartInstances = {
  incomeVsExpense: null,
  monthlyExpenses: null,
  categoryBreakdown: null,
};

const FONT_FAMILY = "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif";

function destroyChart(key) {
  if (chartInstances[key]) {
    chartInstances[key].destroy();
    chartInstances[key] = null;
  }
}

function getChartConstructor() {
  return globalThis.Chart || null;
}

/**
 * 1. Income vs Expense grouped bar chart
 */
export function renderIncomeVsExpenseChart(canvasId, monthly = []) {
  const Chart = getChartConstructor();
  const canvas = document.getElementById(canvasId);
  if (!Chart || !canvas) return;

  destroyChart('incomeVsExpense');

  const labels = monthly.length ? monthly.map((m) => m.label) : ['No Data'];
  const incomeData = monthly.length ? monthly.map((m) => m.income) : [0];
  const expenseData = monthly.length ? monthly.map((m) => m.expense) : [0];

  chartInstances.incomeVsExpense = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Income',
          data: incomeData,
          backgroundColor: '#016936',
          hoverBackgroundColor: '#01411c',
          borderRadius: 7,
          borderSkipped: false,
          maxBarThickness: 28,
        },
        {
          label: 'Expenses',
          data: expenseData,
          backgroundColor: '#c81e1e',
          hoverBackgroundColor: '#991b1b',
          borderRadius: 7,
          borderSkipped: false,
          maxBarThickness: 28,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false,
      },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: {
            usePointStyle: true,
            pointStyle: 'circle',
            boxWidth: 8,
            boxHeight: 8,
            padding: 16,
            color: '#2e4d3b',
            font: { family: FONT_FAMILY, size: 12, weight: '600' },
          },
        },
        tooltip: {
          backgroundColor: '#013216',
          padding: 12,
          cornerRadius: 10,
          titleFont: { family: FONT_FAMILY, size: 12, weight: '700' },
          bodyFont: { family: FONT_FAMILY, size: 12 },
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${formatPKR(ctx.parsed.y)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: '#557060',
            font: { family: FONT_FAMILY, size: 11.5, weight: '500' },
          },
        },
        y: {
          beginAtZero: true,
          grid: { color: '#e6f0ea' },
          border: { display: false },
          ticks: {
            color: '#557060',
            font: { family: FONT_FAMILY, size: 11 },
            callback: (val) => formatShortPKR(val),
          },
        },
      },
    },
  });
}

/**
 * 2. Monthly Expenses trend line/area chart
 */
export function renderMonthlyExpensesChart(canvasId, monthly = []) {
  const Chart = getChartConstructor();
  const canvas = document.getElementById(canvasId);
  if (!Chart || !canvas) return;

  destroyChart('monthlyExpenses');

  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 260);
  gradient.addColorStop(0, 'rgba(185, 28, 28, 0.24)');
  gradient.addColorStop(1, 'rgba(185, 28, 28, 0.01)');

  const labels = monthly.length ? monthly.map((m) => m.label) : ['No Data'];
  const expenseData = monthly.length ? monthly.map((m) => m.expense) : [0];

  chartInstances.monthlyExpenses = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Monthly Expenses',
          data: expenseData,
          borderColor: '#b91c1c',
          backgroundColor: gradient,
          borderWidth: 2.5,
          fill: true,
          tension: 0.36,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: '#fef08a',
          pointBorderColor: '#b91c1c',
          pointBorderWidth: 2.5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false,
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#013216',
          padding: 12,
          cornerRadius: 10,
          titleFont: { family: FONT_FAMILY, size: 12, weight: '700' },
          bodyFont: { family: FONT_FAMILY, size: 12 },
          callbacks: {
            label: (c) => ` Expenses: ${formatPKR(c.parsed.y)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: '#557060',
            font: { family: FONT_FAMILY, size: 11 },
          },
        },
        y: {
          beginAtZero: true,
          grid: { color: '#e6f0ea' },
          border: { display: false },
          ticks: {
            color: '#557060',
            font: { family: FONT_FAMILY, size: 11 },
            callback: (val) => formatShortPKR(val),
          },
        },
      },
    },
  });
}

/**
 * 3. Category-wise Expense Doughnut/Pie chart with interactive summary legend
 */
export function renderCategoryExpenseChart(canvasId, legendId, breakdown = []) {
  const Chart = getChartConstructor();
  const canvas = document.getElementById(canvasId);
  const legendEl = document.getElementById(legendId);
  if (!Chart || !canvas) return;

  destroyChart('categoryBreakdown');

  const totalExpense = breakdown.reduce((sum, item) => sum + item.amount, 0);
  const hasData = breakdown.length > 0 && totalExpense > 0;

  chartInstances.categoryBreakdown = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: hasData ? breakdown.map((b) => b.category) : ['No Expenses'],
      datasets: [
        {
          data: hasData ? breakdown.map((b) => b.amount) : [1],
          backgroundColor: hasData ? breakdown.map((b) => b.color) : ['#d2e3d8'],
          borderWidth: 2,
          borderColor: '#ffffff',
          hoverOffset: hasData ? 7 : 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '64%',
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: hasData,
          backgroundColor: '#013216',
          padding: 12,
          cornerRadius: 10,
          bodyFont: { family: FONT_FAMILY, size: 12 },
          callbacks: {
            label: (c) => {
              const pct = totalExpense > 0 ? ((c.parsed / totalExpense) * 100).toFixed(1) : '0.0';
              return ` ${c.label}: ${formatPKR(c.parsed)} (${pct}%)`;
            },
          },
        },
      },
    },
  });

  if (legendEl) {
    if (!hasData) {
      legendEl.innerHTML = `<p style="text-align:center;color:#557060;font-size:0.84rem;">No expense records yet.</p>`;
      return;
    }

    legendEl.innerHTML = breakdown
      .map((item) => {
        const pct = ((item.amount / totalExpense) * 100).toFixed(1);
        return `
          <div class="legend-row">
            <div class="legend-left">
              <span class="legend-dot" style="background:${escapeHtml(item.color)}"></span>
              <span class="legend-name">${escapeHtml(item.category)}</span>
            </div>
            <div class="legend-right">
              <span class="legend-amount tabular">${escapeHtml(formatPKR(item.amount))}</span>
              <span class="legend-percent tabular">${pct}%</span>
            </div>
          </div>
        `;
      })
      .join('');
  }
}

/**
 * Convenience helper to render all three dashboard charts together
 */
export function renderAllCharts(analytics) {
  renderIncomeVsExpenseChart('income-expense-chart', analytics.monthly);
  renderMonthlyExpensesChart('monthly-expense-chart', analytics.monthly);
  renderCategoryExpenseChart('category-expense-chart', 'category-legend', analytics.categoryBreakdown);
}
