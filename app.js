'use strict';

(() => {
  const STORAGE_KEY = 'mis_gastos_diarios_v1';

  const CATEGORIES = [
    { name: 'Comida', color: 'var(--cat-comida)' },
    { name: 'Transporte', color: 'var(--cat-transporte)' },
    { name: 'Antojos', color: 'var(--cat-antojos)' },
    { name: 'Suscripciones', color: 'var(--cat-suscripciones)' },
    { name: 'Escuela/Trabajo', color: 'var(--cat-escuela)' },
    { name: 'Otros', color: 'var(--cat-otros)' },
  ];

  const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.name, c]));

  const MONTH_NAMES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
  ];

  const SHORT_MONTHS = [
    'ene', 'feb', 'mar', 'abr', 'may', 'jun',
    'jul', 'ago', 'sep', 'oct', 'nov', 'dic',
  ];

  const numberFormatter = new Intl.NumberFormat('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  // Referencias al DOM
  const els = {
    prevMonthBtn: document.getElementById('prev-month-btn'),
    nextMonthBtn: document.getElementById('next-month-btn'),
    activeMonthLabel: document.getElementById('active-month-label'),

    availableLabel: document.getElementById('available-label'),
    availableAmount: document.getElementById('available-amount'),
    budgetStatusTag: document.getElementById('budget-status-tag'),
    dailyPaceHint: document.getElementById('daily-pace-hint'),
    todayTotal: document.getElementById('today-total'),
    monthTotal: document.getElementById('month-total'),

    budgetForm: document.getElementById('budget-form'),
    budgetInput: document.getElementById('budget-input'),
    budgetProgressbar: document.getElementById('budget-progressbar'),
    budgetProgressFill: document.getElementById('budget-progress-fill'),
    budgetCaptionLeft: document.getElementById('budget-caption-left'),
    budgetPercent: document.getElementById('budget-percent'),

    expenseForm: document.getElementById('expense-form'),
    expenseAmount: document.getElementById('expense-amount'),
    expenseDate: document.getElementById('expense-date'),
    expenseConcept: document.getElementById('expense-concept'),
    formError: document.getElementById('form-error'),

    breakdownCount: document.getElementById('breakdown-count'),
    categoryInsight: document.getElementById('category-insight'),
    categoryBreakdown: document.getElementById('category-breakdown'),

    historyCount: document.getElementById('history-count'),
    historyFilters: document.getElementById('history-filters'),
    expenseList: document.getElementById('expense-list'),

    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message'),
    toastUndoBtn: document.getElementById('toast-undo-btn'),
  };

  // Estado de la aplicación
  const now = new Date();
  let state = loadState();
  let activeYear = now.getFullYear();
  let activeMonth = now.getMonth(); // 0-11
  let activeFilter = 'Todos';
  let lastDeletedExpense = null;
  let toastTimer = null;

  // =========================================================================
  // Utilidades de fecha, moneda y almacenamiento
  // =========================================================================

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function getTodayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function getYesterdayISO() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function getMonthKey(year, monthIndex) {
    return `${year}-${pad2(monthIndex + 1)}`;
  }

  function formatMXN(value) {
    const safeVal = Number.isFinite(value) ? value : 0;
    const isNegative = safeVal < 0;
    const formatted = numberFormatter.format(Math.abs(safeVal));
    return `${isNegative ? '-' : ''}$${formatted}`;
  }

  function formatHumanDate(isoDate) {
    if (!isoDate || typeof isoDate !== 'string') return '';
    if (isoDate === getTodayISO()) return 'Hoy';
    if (isoDate === getYesterdayISO()) return 'Ayer';

    const parts = isoDate.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
    const [year, month, day] = parts;
    const currentYear = new Date().getFullYear();
    const base = `${day} ${SHORT_MONTHS[month - 1] || ''}`;
    return year === currentYear ? base : `${base} ${year}`;
  }

  function generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `g_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function loadState() {
    const fallback = { budget: 0, expenses: [] };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      const budget = Number(parsed?.budget);
      const expenses = Array.isArray(parsed?.expenses)
        ? parsed.expenses.filter(
            (item) =>
              item &&
              typeof item.id === 'string' &&
              typeof item.concept === 'string' &&
              typeof item.date === 'string' &&
              Number.isFinite(Number(item.amount)) &&
              Number(item.amount) > 0
          ).map((item) => ({
            id: item.id,
            amount: Math.round(Number(item.amount) * 100) / 100,
            concept: item.concept.trim(),
            category: CATEGORY_MAP.has(item.category) ? item.category : 'Otros',
            date: item.date,
            createdAt: Number(item.createdAt) || 0,
          }))
        : [];

      return {
        budget: Number.isFinite(budget) && budget >= 0 ? Math.round(budget * 100) / 100 : 0,
        expenses,
      };
    } catch {
      return fallback;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast('No se pudo guardar en el almacenamiento local.', false);
    }
  }

  // =========================================================================
  // Consultas de estado
  // =========================================================================

  function getExpensesForActiveMonth() {
    const prefix = getMonthKey(activeYear, activeMonth);
    return state.expenses
      .filter((expense) => expense.date.startsWith(prefix))
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.createdAt - a.createdAt;
      });
  }

  function isViewingCurrentMonth() {
    const today = new Date();
    return activeYear === today.getFullYear() && activeMonth === today.getMonth();
  }

  // =========================================================================
  // Renderizado
  // =========================================================================

  function render() {
    const monthExpenses = getExpensesForActiveMonth();
    const todayISO = getTodayISO();

    const todaySum = state.expenses
      .filter((e) => e.date === todayISO)
      .reduce((acc, e) => acc + e.amount, 0);

    const monthSum = monthExpenses.reduce((acc, e) => acc + e.amount, 0);

    renderHeader();
    renderSummaryAndBudget(todaySum, monthSum);
    renderCategoryBreakdown(monthExpenses, monthSum);
    renderHistory(monthExpenses);
  }

  function renderHeader() {
    els.activeMonthLabel.textContent = `${MONTH_NAMES[activeMonth]} ${activeYear}`;
    const today = new Date();
    const atOrAfterCurrent =
      activeYear > today.getFullYear() ||
      (activeYear === today.getFullYear() && activeMonth >= today.getMonth());
    els.nextMonthBtn.disabled = atOrAfterCurrent;
  }

  function renderSummaryAndBudget(todaySum, monthSum) {
    const budget = state.budget;
    const isCurrentMonth = isViewingCurrentMonth();

    els.todayTotal.textContent = formatMXN(todaySum);
    els.monthTotal.textContent = formatMXN(monthSum);
    els.availableLabel.textContent = isCurrentMonth
      ? 'Disponible este mes'
      : `Disponible en ${MONTH_NAMES[activeMonth].toLowerCase()}`;

    if (document.activeElement !== els.budgetInput) {
      els.budgetInput.value = budget > 0 ? String(budget) : '';
    }

    if (budget <= 0) {
      renderHeroAmount(0, false);
      els.budgetStatusTag.dataset.status = 'neutral';
      els.budgetStatusTag.textContent = 'Sin límite';
      els.dailyPaceHint.textContent =
        'Define tu presupuesto mensual abajo para ver tu saldo disponible y tu margen diario.';

      els.budgetProgressFill.style.width = '0%';
      els.budgetProgressFill.dataset.status = 'safe';
      els.budgetProgressbar.setAttribute('aria-valuenow', '0');
      els.budgetCaptionLeft.textContent = 'Sin presupuesto asignado';
      els.budgetPercent.textContent = '0%';
      return;
    }

    const available = budget - monthSum;
    const rawPercent = (monthSum / budget) * 100;
    const displayPercent = Math.round(rawPercent);
    const barWidth = Math.min(rawPercent, 100);

    let status = 'safe';
    let statusLabel = 'Bajo control';

    if (rawPercent >= 90) {
      status = 'danger';
      statusLabel = rawPercent > 100 ? 'Presupuesto excedido' : 'Límite crítico';
    } else if (rawPercent >= 70) {
      status = 'warn';
      statusLabel = 'Cerca del límite';
    }

    renderHeroAmount(available, available < 0);
    els.budgetStatusTag.dataset.status = status;
    els.budgetStatusTag.textContent = statusLabel;

    els.budgetProgressFill.style.width = `${barWidth.toFixed(1)}%`;
    els.budgetProgressFill.dataset.status = status;
    els.budgetProgressbar.setAttribute('aria-valuenow', String(Math.min(displayPercent, 100)));
    els.budgetCaptionLeft.textContent = `${formatMXN(monthSum)} de ${formatMXN(budget)} MXN`;
    els.budgetPercent.textContent = `${displayPercent}%`;

    // Consejo inteligente de ritmo diario
    if (available < 0) {
      els.dailyPaceHint.textContent = `Excediste tu presupuesto por ${formatMXN(Math.abs(available))} MXN.`;
    } else if (available === 0) {
      els.dailyPaceHint.textContent = 'Alcanzaste exactamente el 100% de tu presupuesto mensual.';
    } else if (isCurrentMonth) {
      const today = new Date();
      const daysInMonth = new Date(activeYear, activeMonth + 1, 0).getDate();
      const remainingDays = Math.max(1, daysInMonth - today.getDate() + 1);
      const perDay = available / remainingDays;
      const daysText =
        remainingDays === 1 ? 'para hoy' : `por los próximos ${remainingDays} días`;
      els.dailyPaceHint.textContent = `Margen diario sugerido: ${formatMXN(perDay)} MXN ${daysText}.`;
    } else {
      els.dailyPaceHint.textContent = `Terminaste este mes con ${formatMXN(available)} MXN sin gastar.`;
    }
  }

  function renderHeroAmount(value, isOver) {
    els.availableAmount.classList.toggle('is-over', isOver);
    els.availableAmount.replaceChildren();

    const numSpan = document.createElement('span');
    numSpan.textContent = formatMXN(value);

    const curSpan = document.createElement('span');
    curSpan.className = 'summary-hero__currency';
    curSpan.textContent = 'MXN';

    els.availableAmount.append(numSpan, curSpan);
  }

  function renderCategoryBreakdown(monthExpenses, monthSum) {
    els.categoryBreakdown.replaceChildren();

    if (monthExpenses.length === 0 || monthSum <= 0) {
      els.breakdownCount.textContent = '0 categorías';
      els.categoryInsight.hidden = true;
      els.categoryBreakdown.append(
        createEmptyState(
          'Sin gastos registrados este mes',
          'Agrega tu primer gasto para ver en qué categorías se concentra tu dinero.'
        )
      );
      return;
    }

    const totals = new Map();
    for (const expense of monthExpenses) {
      totals.set(expense.category, (totals.get(expense.category) || 0) + expense.amount);
    }

    const sorted = Array.from(totals.entries())
      .map(([name, total]) => ({
        name,
        total,
        percent: (total / monthSum) * 100,
        color: CATEGORY_MAP.get(name)?.color || 'var(--cat-otros)',
      }))
      .sort((a, b) => b.total - a.total);

    els.breakdownCount.textContent =
      sorted.length === 1 ? '1 categoría' : `${sorted.length} categorías`;

    const top = sorted[0];
    els.categoryInsight.hidden = false;
    els.categoryInsight.replaceChildren();
    els.categoryInsight.append(document.createTextNode('Mayor gasto: '));
    const strongName = document.createElement('strong');
    strongName.textContent = top.name;
    els.categoryInsight.append(
      strongName,
      document.createTextNode(
        ` (${formatMXN(top.total)} · ${formatPercent(top.percent)} del mes)`
      )
    );

    for (const item of sorted) {
      const rowWrap = document.createElement('div');
      rowWrap.className = 'breakdown-item';

      const row = document.createElement('div');
      row.className = 'breakdown-row';

      const nameWrap = document.createElement('span');
      nameWrap.className = 'breakdown-name';

      const dot = document.createElement('span');
      dot.className = 'cat-dot';
      dot.style.setProperty('--dot-color', item.color);

      const label = document.createElement('span');
      label.textContent = item.name;
      nameWrap.append(dot, label);

      const values = document.createElement('span');
      values.className = 'breakdown-values tabular';

      const amt = document.createElement('span');
      amt.className = 'breakdown-amount';
      amt.textContent = formatMXN(item.total);

      const pct = document.createElement('span');
      pct.className = 'breakdown-pct';
      pct.textContent = formatPercent(item.percent);

      values.append(amt, pct);
      row.append(nameWrap, values);

      const track = document.createElement('div');
      track.className = 'breakdown-bar-track';

      const fill = document.createElement('div');
      fill.className = 'breakdown-bar-fill';
      fill.style.width = `${Math.max(item.percent, 2).toFixed(1)}%`;
      fill.style.backgroundColor = item.color;

      track.append(fill);
      rowWrap.append(row, track);
      els.categoryBreakdown.append(rowWrap);
    }
  }

  function formatPercent(value) {
    if (value > 0 && value < 1) return '<1%';
    return `${Math.round(value)}%`;
  }

  function renderHistory(monthExpenses) {
    // Construir filtros dinámicos con las categorías presentes en el mes
    const usedCategories = new Set(monthExpenses.map((e) => e.category));
    if (activeFilter !== 'Todos' && !usedCategories.has(activeFilter)) {
      activeFilter = 'Todos';
    }

    els.historyFilters.replaceChildren();
    if (monthExpenses.length > 0) {
      const filterNames = [
        'Todos',
        ...CATEGORIES.map((c) => c.name).filter((name) => usedCategories.has(name)),
      ];

      for (const name of filterNames) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `filter-pill${activeFilter === name ? ' is-active' : ''}`;
        pill.setAttribute('role', 'tab');
        pill.setAttribute('aria-selected', String(activeFilter === name));
        pill.textContent = name;
        pill.addEventListener('click', () => {
          activeFilter = name;
          renderHistory(monthExpenses);
        });
        els.historyFilters.append(pill);
      }
      els.historyFilters.hidden = false;
    } else {
      els.historyFilters.hidden = true;
    }

    const filtered =
      activeFilter === 'Todos'
        ? monthExpenses
        : monthExpenses.filter((e) => e.category === activeFilter);

    els.historyCount.textContent =
      filtered.length === 1 ? '1 registro' : `${filtered.length} registros`;

    els.expenseList.replaceChildren();

    if (filtered.length === 0) {
      els.expenseList.append(
        createEmptyState(
          'Tu historial está vacío',
          'Los gastos que agregues aparecerán aquí y podrás eliminarlos si te equivocas.'
        )
      );
      return;
    }

    for (const expense of filtered) {
      const li = document.createElement('li');
      li.className = 'expense-item';

      const left = document.createElement('div');
      left.className = 'expense-item__left';

      const indicator = document.createElement('span');
      indicator.className = 'expense-item__indicator';
      indicator.style.backgroundColor =
        CATEGORY_MAP.get(expense.category)?.color || 'var(--cat-otros)';

      const info = document.createElement('div');
      info.className = 'expense-item__info';

      const concept = document.createElement('span');
      concept.className = 'expense-item__concept';
      concept.textContent = expense.concept;

      const meta = document.createElement('span');
      meta.className = 'expense-item__meta';
      meta.textContent = `${expense.category} · ${formatHumanDate(expense.date)}`;

      info.append(concept, meta);
      left.append(indicator, info);

      const right = document.createElement('div');
      right.className = 'expense-item__right';

      const amount = document.createElement('span');
      amount.className = 'expense-item__amount tabular';
      amount.textContent = `-${formatMXN(expense.amount)}`;

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn-delete';
      deleteBtn.setAttribute(
        'aria-label',
        `Eliminar gasto ${expense.concept} de ${formatMXN(expense.amount)}`
      );
      deleteBtn.title = 'Eliminar gasto';
      deleteBtn.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>';

      deleteBtn.addEventListener('click', () => handleDeleteExpense(expense.id));

      right.append(amount, deleteBtn);
      li.append(left, right);
      els.expenseList.append(li);
    }
  }

  function createEmptyState(title, description) {
    const wrap = document.createElement('div');
    wrap.className = 'empty-state';

    const titleEl = document.createElement('p');
    titleEl.className = 'empty-state__title';
    titleEl.textContent = title;

    const descEl = document.createElement('p');
    descEl.className = 'empty-state__desc';
    descEl.textContent = description;

    wrap.append(titleEl, descEl);
    return wrap;
  }

  // =========================================================================
  // Eventos e interacciones
  // =========================================================================

  function showFormError(message) {
    if (!message) {
      els.formError.textContent = '';
      els.formError.classList.remove('is-visible');
      return;
    }
    els.formError.textContent = message;
    els.formError.classList.add('is-visible');
  }

  function showToast(message, withUndo = false) {
    if (toastTimer) {
      clearTimeout(toastTimer);
    }
    els.toastMessage.textContent = message;
    els.toastUndoBtn.hidden = !withUndo;
    els.toast.classList.add('is-visible');

    toastTimer = setTimeout(() => {
      els.toast.classList.remove('is-visible');
      if (withUndo) {
        lastDeletedExpense = null;
      }
    }, withUndo ? 5000 : 2800);
  }

  function handleBudgetSubmit(event) {
    event.preventDefault();
    const rawValue = els.budgetInput.value.trim();

    if (rawValue === '') {
      state.budget = 0;
      saveState();
      render();
      showToast('Límite mensual eliminado.');
      return;
    }

    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed < 0) {
      showToast('Ingresa un presupuesto válido en pesos.');
      els.budgetInput.focus();
      return;
    }

    state.budget = Math.round(parsed * 100) / 100;
    saveState();
    els.budgetInput.blur();
    render();
    showToast(`Presupuesto actualizado a ${formatMXN(state.budget)} MXN.`);
  }

  function handleAddExpense(event) {
    event.preventDefault();

    const amount = Number(els.expenseAmount.value);
    const concept = els.expenseConcept.value.trim();
    const date = els.expenseDate.value || getTodayISO();
    const selectedCategoryInput = els.expenseForm.querySelector(
      'input[name="category"]:checked'
    );
    const category = selectedCategoryInput ? selectedCategoryInput.value : 'Otros';

    if (!Number.isFinite(amount) || amount <= 0) {
      showFormError('Ingresa un monto mayor a $0.00 MXN.');
      els.expenseAmount.focus();
      return;
    }

    if (!concept) {
      showFormError('Escribe un concepto breve para identificar este gasto.');
      els.expenseConcept.focus();
      return;
    }

    showFormError('');

    const newExpense = {
      id: generateId(),
      amount: Math.round(amount * 100) / 100,
      concept,
      category: CATEGORY_MAP.has(category) ? category : 'Otros',
      date,
      createdAt: Date.now(),
    };

    state.expenses.unshift(newExpense);
    saveState();

    // Asegurar que el mes visible coincida con la fecha registrada
    const [expYear, expMonth] = date.split('-').map(Number);
    if (Number.isInteger(expYear) && Number.isInteger(expMonth)) {
      activeYear = expYear;
      activeMonth = expMonth - 1;
    }

    activeFilter = 'Todos';

    // Reiniciar monto y concepto, conservando la fecha de hoy lista
    els.expenseAmount.value = '';
    els.expenseConcept.value = '';
    els.expenseDate.value = getTodayISO();

    render();
    showToast(`Gasto agregado: ${formatMXN(newExpense.amount)} MXN.`);
    els.expenseAmount.focus();
  }

  function handleDeleteExpense(id) {
    const index = state.expenses.findIndex((item) => item.id === id);
    if (index === -1) return;

    const [removed] = state.expenses.splice(index, 1);
    lastDeletedExpense = removed;
    saveState();
    render();
    showToast(`Eliminado: "${removed.concept}"`, true);
  }

  function handleUndoDelete() {
    if (!lastDeletedExpense) return;
    state.expenses.unshift(lastDeletedExpense);
    lastDeletedExpense = null;
    saveState();
    render();
    els.toast.classList.remove('is-visible');
  }

  function shiftMonth(delta) {
    const next = new Date(activeYear, activeMonth + delta, 1);
    const today = new Date();
    if (
      next.getFullYear() > today.getFullYear() ||
      (next.getFullYear() === today.getFullYear() && next.getMonth() > today.getMonth())
    ) {
      return;
    }
    activeYear = next.getFullYear();
    activeMonth = next.getMonth();
    activeFilter = 'Todos';
    render();
  }

  // =========================================================================
  // Inicialización
  // =========================================================================

  function init() {
    els.expenseDate.value = getTodayISO();

    els.budgetForm.addEventListener('submit', handleBudgetSubmit);
    els.expenseForm.addEventListener('submit', handleAddExpense);
    els.toastUndoBtn.addEventListener('click', handleUndoDelete);

    els.prevMonthBtn.addEventListener('click', () => shiftMonth(-1));
    els.nextMonthBtn.addEventListener('click', () => shiftMonth(1));

    els.expenseAmount.addEventListener('input', () => showFormError(''));
    els.expenseConcept.addEventListener('input', () => showFormError(''));

    render();
  }

  init();
})();
