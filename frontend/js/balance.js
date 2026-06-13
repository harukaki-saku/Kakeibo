/**
 * Balance page logic - Wallet balances + budget integration.
 */
document.addEventListener("DOMContentLoaded", async () => {
  if (!(await Auth.requireAuth())) return;

  function localYearMonth(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  }

  let currentDate = new Date();
  let yearMonth = localYearMonth(currentDate);
  let listMobile = isMobileView();
  let loadPromise = null;
  let cachedSummary = null;
  let cachedWallets = [];
  let cachedBalances = [];
  let cachedTotalBalance = 0;

  updateMonthDisplay();
  await loadBalances();
  setupEventListeners();

  function setupEventListeners() {
    document.getElementById("prev-month").addEventListener("click", () => {
      currentDate.setMonth(currentDate.getMonth() - 1);
      yearMonth = localYearMonth(currentDate);
      updateMonthDisplay();
      loadBalances();
    });
    document.getElementById("next-month").addEventListener("click", () => {
      currentDate.setMonth(currentDate.getMonth() + 1);
      yearMonth = localYearMonth(currentDate);
      updateMonthDisplay();
      loadBalances();
    });
    document.getElementById("logout-btn").addEventListener("click", () => Auth.logout());
    setupUserMenu();
    window.addEventListener("resize", () => {
      const mobile = isMobileView();
      if (mobile !== listMobile) {
        listMobile = mobile;
        if (cachedSummary) {
          renderSummary(cachedSummary);
          renderTable(cachedBalances, cachedTotalBalance, cachedWallets);
        }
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

  function loadBalances() {
    if (loadPromise) return loadPromise;
    loadPromise = fetchBalances().finally(() => { loadPromise = null; });
    return loadPromise;
  }

  async function fetchBalances() {
    const errorEl = document.getElementById("balance-error");
    errorEl.hidden = true;

    try {
      const [actualsData, walData] = await Promise.all([
        Api.get("/budgets/actuals", { yearMonth }),
        Api.get("/wallets"),
      ]);
      const summary = actualsData?.summary || { totalIncome: 0, totalExpense: 0, netBalance: 0 };
      const wallets = walData?.wallets || [];
      cachedSummary = summary;
      cachedWallets = wallets;
      renderSummary(summary);

      try {
        const balanceData = await Api.get("/wallets/balances", { yearMonth });
        cachedBalances = balanceData?.balances || [];
        cachedTotalBalance = balanceData?.totalBalance || 0;
        renderTable(cachedBalances, cachedTotalBalance, wallets);
      } catch (balanceErr) {
        console.error("balance load failed:", balanceErr);
        cachedBalances = [];
        cachedTotalBalance = 0;
        document.getElementById("balance-tbody").innerHTML = "";
        document.getElementById("balance-tfoot").innerHTML = "";
        errorEl.textContent = "残高の取得に失敗しました。ページを再読み込みしてください。";
        errorEl.hidden = false;
      }
    } catch (err) {
      console.error("loadBalances failed:", err);
      errorEl.textContent = "データの取得に失敗しました。ページを再読み込みしてください。";
      errorEl.hidden = false;
    }
  }

  function renderSummary(summary) {
    const container = document.getElementById("balance-summary");
    container.innerHTML = `
      <div class="summary-item">
        <div class="summary-label">収入合計</div>
        <div class="summary-value amount-income">¥${Number(summary.totalIncome).toLocaleString()}</div>
      </div>
      <div class="summary-item">
        <div class="summary-label">支出合計</div>
        <div class="summary-value amount-expense">¥${Number(summary.totalExpense).toLocaleString()}</div>
      </div>
      <div class="summary-item">
        <div class="summary-label">収支差額</div>
        <div class="summary-value">¥${Number(summary.netBalance).toLocaleString()}</div>
      </div>
    `;
  }

  function renderTable(balances, totalBalance, wallets) {
    const tbody = document.getElementById("balance-tbody");
    const tfoot = document.getElementById("balance-tfoot");
    const sortedBalances = sortByWalletOrder(balances, wallets);

    tbody.innerHTML = sortedBalances.map(b => {
      const isNegative = b.currentBalance < 0;
      const balanceClass = isNegative ? "balance-negative" : "";
      const budget = b.budgetAmount;
      const budgetDisplay = budget ? `¥${Number(budget).toLocaleString()}` : "-";
      const wal = wallets.find(w => w.walletId === b.walletId);
      const walletLabel = b.walletName || "（名称未設定）";
      const nameCell = renderIconCell(getWalletIconHtml(wal, walletLabel), walletLabel);

      let rateDisplay = "-";
      let rowClass = "";
      if (budget && budget > 0) {
        const spent = b.openingBalance - b.currentBalance;
        const rate = Math.round((spent / budget) * 100);
        rateDisplay = `${rate}%`;
        if (spent > budget) rowClass = "row-over-budget";
      }

      return `<tr class="${rowClass}">
        <td class="table-col-icon">${nameCell}</td>
        <td>¥${Number(b.openingBalance).toLocaleString()}</td>
        <td class="${balanceClass}">¥${Number(b.currentBalance).toLocaleString()}</td>
        <td>${budgetDisplay}</td>
        <td>${rateDisplay}</td>
      </tr>`;
    }).join("");

    tfoot.innerHTML = `<tr style="font-weight:700">
      <td>合計</td>
      <td>-</td>
      <td>¥${Number(totalBalance).toLocaleString()}</td>
      <td>-</td>
      <td>-</td>
    </tr>`;
  }
});
