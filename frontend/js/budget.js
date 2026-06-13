/**
 * Budget page logic - Budget vs Actuals with edit mode.
 */
document.addEventListener("DOMContentLoaded", async () => {
  if (!(await Auth.requireAuth())) return;

  let currentDate = new Date();
  let yearMonth = currentDate.toISOString().slice(0, 7);
  let listMobile = isMobileView();

  updateMonthDisplay();
  setupEventListeners();
  await loadActuals();

  function setupEventListeners() {
    document.getElementById("prev-month").addEventListener("click", () => {
      currentDate.setMonth(currentDate.getMonth() - 1);
      yearMonth = currentDate.toISOString().slice(0, 7);
      updateMonthDisplay();
      loadActuals();
    });
    document.getElementById("next-month").addEventListener("click", () => {
      currentDate.setMonth(currentDate.getMonth() + 1);
      yearMonth = currentDate.toISOString().slice(0, 7);
      updateMonthDisplay();
      loadActuals();
    });
    document.getElementById("edit-budget-btn").addEventListener("click", openBudgetEditor);
    document.getElementById("budget-cancel").addEventListener("click", closeBudgetEditor);
    document.getElementById("budget-save").addEventListener("click", saveBudgets);
    document.getElementById("logout-btn").addEventListener("click", () => Auth.logout());
    setupUserMenu();
    window.addEventListener("resize", () => {
      const mobile = isMobileView();
      if (mobile !== listMobile) {
        listMobile = mobile;
        loadActuals();
      }
    });
  }

  function setupUserMenu() {
    const trigger = document.getElementById("user-menu-trigger");
    const dropdown = document.getElementById("user-menu-dropdown");
    trigger.addEventListener("click", () => { dropdown.hidden = !dropdown.hidden; });
    document.addEventListener("click", (e) => {
      if (!trigger.contains(e.target) && !dropdown.contains(e.target)) dropdown.hidden = true;
    });
    const token = Auth.getIdToken();
    if (token) {
      try {
        const payload = decodeJwtPayload(token);
        document.getElementById("user-display-name").textContent = payload.name || payload["cognito:username"] || payload.email || "ユーザー";
      } catch {}
    }
  }

  function updateMonthDisplay() {
    const [y, m] = yearMonth.split("-");
    document.getElementById("current-month").textContent = `${y}年${parseInt(m)}月`;
  }

  async function loadActuals() {
    const errorEl = document.getElementById("budget-error");
    errorEl.hidden = true;
    try {
      const [data, catData, walData] = await Promise.all([
        Api.get("/budgets/actuals", { yearMonth }),
        Api.get("/categories"),
        Api.get("/wallets"),
      ]);
      const categories = catData.categories || [];
      const wallets = walData.wallets || [];
      const summary = data.summary || { totalIncome: 0, totalExpense: 0, netBalance: 0 };
      renderSummary(summary);
      renderExpenseCategories(data.categoryActuals || [], categories);
      renderIncomeCategories(data.categoryIncome || [], categories);
      renderWalletActuals(data.walletActuals || [], wallets);
    } catch {
      errorEl.textContent = "データの取得に失敗しました。ページを再読み込みしてください。";
      errorEl.hidden = false;
    }
  }

  function renderSummary(summary) {
    document.getElementById("budget-summary").innerHTML = `
      <div class="summary-item">
        <div class="summary-label">収入</div>
        <div class="summary-value amount-income">¥${Number(summary.totalIncome).toLocaleString()}</div>
      </div>
      <div class="summary-item">
        <div class="summary-label">支出</div>
        <div class="summary-value amount-expense">¥${Number(summary.totalExpense).toLocaleString()}</div>
      </div>
      <div class="summary-item">
        <div class="summary-label">差額</div>
        <div class="summary-value">${summary.netBalance >= 0 ? "+" : ""}¥${Number(summary.netBalance).toLocaleString()}</div>
      </div>
    `;
  }

  function renderExpenseCategories(items, categories) {
    const tbody = document.getElementById("expense-category-tbody");
    if (!items.length) { tbody.innerHTML = '<tr><td colspan="5" class="empty-message">データなし</td></tr>'; return; }

    // Filter to expense categories only
    const expenseCatIds = new Set(categories.filter(c => (c.categoryType || "expense") === "expense").map(c => c.categoryId));
    const expenseItems = items.filter(item => expenseCatIds.has(item.categoryId));

    if (!expenseItems.length) { tbody.innerHTML = '<tr><td colspan="5" class="empty-message">データなし</td></tr>'; return; }

    // Sort by category sortOrder
    const sortMap = {};
    categories.forEach(c => { sortMap[c.categoryId] = c.sortOrder ?? 999; });
    expenseItems.sort((a, b) => (sortMap[a.categoryId] ?? 999) - (sortMap[b.categoryId] ?? 999));

    tbody.innerHTML = expenseItems.map(item => {
      const rowClass = item.difference < 0 ? "row-over-budget" : "";
      const cat = categories.find(c => c.categoryId === item.categoryId);
      const nameCell = renderIconCell(getCategoryIconHtml(cat), item.categoryName);
      let rateDisplay = "-";
      if (item.achievementRate != null) {
        if (item.difference >= 0) {
          rateDisplay = "OK";
        } else {
          const overRate = Math.round(item.achievementRate - 100);
          rateDisplay = `+${overRate}%超過`;
        }
      }
      return `<tr class="${rowClass}">
        <td class="table-col-icon">${nameCell}</td>
        <td>¥${Number(item.budgetAmount).toLocaleString()}</td>
        <td class="amount-expense">¥${Number(item.actualAmount).toLocaleString()}</td>
        <td>${item.difference >= 0 ? "+" : ""}¥${Number(item.difference).toLocaleString()}</td>
        <td>${rateDisplay}</td>
      </tr>`;
    }).join("");
  }

  function renderIncomeCategories(items, categories) {
    const tbody = document.getElementById("income-category-tbody");
    if (!items.length) { tbody.innerHTML = '<tr><td colspan="2" class="empty-message">データなし</td></tr>'; return; }

    // Sort by category sortOrder
    const sortMap = {};
    categories.forEach(c => { sortMap[c.categoryId] = c.sortOrder ?? 999; });
    items.sort((a, b) => (sortMap[a.categoryId] ?? 999) - (sortMap[b.categoryId] ?? 999));

    tbody.innerHTML = items.map(item => {
      const cat = categories.find(c => c.categoryId === item.categoryId);
      const nameCell = renderIconCell(getCategoryIconHtml(cat), item.categoryName);
      return `<tr>
        <td class="table-col-icon">${nameCell}</td>
        <td class="amount-income">¥${Number(item.actualAmount).toLocaleString()}</td>
      </tr>`;
    }).join("");
  }

  function renderWalletActuals(items, wallets) {
    const tbody = document.getElementById("wallet-tbody");
    if (!items.length) { tbody.innerHTML = '<tr><td colspan="5" class="empty-message">データなし</td></tr>'; return; }
    const sortedItems = sortByWalletOrder(items, wallets);
    tbody.innerHTML = sortedItems.map(item => {
      const rowClass = item.difference < 0 ? "row-over-budget" : "";
      const rate = item.achievementRate != null ? `${item.achievementRate}%` : "-";
      const wal = wallets.find(w => w.walletId === item.walletId);
      const nameCell = renderIconCell(getWalletIconHtml(wal, item.walletName), item.walletName);
      return `<tr class="${rowClass}">
        <td class="table-col-icon">${nameCell}</td>
        <td>¥${Number(item.budgetAmount).toLocaleString()}</td>
        <td class="amount-expense">¥${Number(item.actualAmount).toLocaleString()}</td>
        <td>${item.difference >= 0 ? "+" : ""}¥${Number(item.difference).toLocaleString()}</td>
        <td>${rate}</td>
      </tr>`;
    }).join("");
  }

  // --- Budget Editor ---
  function budgetEditRow(iconHtml, name, inputClass, id, dataName, value) {
    return `<div class="form-inline budget-edit-row">
      <label class="budget-edit-label">${iconHtml}<span>${name}</span></label>
      <input type="number" class="${inputClass} input-inline" data-id="${id}" data-name="${dataName}"
             value="${value}" min="0" max="999999999">
    </div>`;
  }

  async function openBudgetEditor() {
    try {
      const data = await Api.get("/budgets", { yearMonth });
      const categories = (await Api.get("/categories")).categories || [];
      const wallets = (await Api.get("/wallets")).wallets || [];

      const catBudgetMap = {};
      (data.categoryBudgets || []).forEach(b => { catBudgetMap[b.categoryId] = b.budgetAmount; });
      const walBudgetMap = {};
      (data.walletBudgets || []).forEach(b => { walBudgetMap[b.walletId] = b.budgetAmount; });

      let html = '<h4 style="margin:0.5rem 0">支出科目別予算</h4>';
      const expenseCategories = categories.filter(c => (c.categoryType || "expense") === "expense");
      expenseCategories.forEach(c => {
        html += budgetEditRow(
          getCategoryIconHtml(c),
          c.name,
          "cat-budget",
          c.categoryId,
          c.name,
          catBudgetMap[c.categoryId] || 0,
        );
      });

      html += '<h4 style="margin:0.75rem 0 0.5rem">財布別予算</h4>';
      wallets
        .filter(w => (w.name || "").trim())
        .forEach(w => {
          html += budgetEditRow(
            getWalletIcon(w),
            w.name,
            "wal-budget",
            w.walletId,
            w.name,
            walBudgetMap[w.walletId] || 0,
          );
        });

      document.getElementById("budget-edit-form").innerHTML = html;
      document.getElementById("budget-modal").hidden = false;
    } catch { alert("予算データの取得に失敗しました。"); }
  }

  function closeBudgetEditor() {
    document.getElementById("budget-modal").hidden = true;
  }

  async function saveBudgets() {
    const errorEl = document.getElementById("budget-edit-error");
    errorEl.hidden = true;

    const categoryBudgets = Array.from(document.querySelectorAll(".cat-budget")).map(el => ({
      categoryId: el.dataset.id,
      categoryName: el.dataset.name,
      budgetAmount: parseInt(el.value) || 0,
    }));
    const walletBudgets = Array.from(document.querySelectorAll(".wal-budget")).map(el => ({
      walletId: el.dataset.id,
      walletName: el.dataset.name,
      budgetAmount: parseInt(el.value) || 0,
    }));

    // Validate
    const allBudgets = [...categoryBudgets, ...walletBudgets];
    if (allBudgets.some(b => b.budgetAmount < 0 || b.budgetAmount > 999999999)) {
      errorEl.textContent = "予算額は0〜999,999,999の範囲で入力してください";
      errorEl.hidden = false;
      return;
    }

    const saveBtn = document.getElementById("budget-save");
    saveBtn.disabled = true;
    saveBtn.textContent = "保存中...";

    try {
      await Api.put("/budgets", { yearMonth, categoryBudgets, walletBudgets });
      closeBudgetEditor();
      showToast("予算を保存しました");
      await loadActuals();
    } catch {
      errorEl.textContent = "保存に失敗しました";
      errorEl.hidden = false;
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "保存";
    }
  }

  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2500);
  }
});
