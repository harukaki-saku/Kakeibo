/**
 * Settings page logic - Category/Wallet CRUD with sort order.
 */
document.addEventListener("DOMContentLoaded", async () => {
  if (!(await Auth.requireAuth())) return;

  let categories = [];
  let wallets = [];
  let modalCallback = null;

  await loadData();
  setupEventListeners();

  async function loadData() {
    try {
      const [catData, walData] = await Promise.all([
        Api.get("/categories"),
        Api.get("/wallets"),
      ]);
      categories = catData.categories || [];
      wallets = walData.wallets || [];
      renderCategories();
      renderWallets();
    } catch { alert("データの取得に失敗しました。"); }
  }

  function renderCategories() {
    const container = document.getElementById("categories-list");
    if (categories.length === 0) {
      container.innerHTML = '<p class="empty-message">科目が登録されていません</p>';
      return;
    }

    const expenseCategories = categories.filter(c => (c.categoryType || "expense") === "expense");
    const incomeCategories = categories.filter(c => c.categoryType === "income");

    let html = '<h4 style="margin:0.5rem 0; font-size:0.875rem; color:var(--color-expense);">▼ 支出科目</h4>';
    if (expenseCategories.length === 0) {
      html += '<p style="font-size:0.8125rem; color:var(--color-text-muted); padding:0.25rem 0;">なし</p>';
    } else {
      html += expenseCategories.map((c, i) => _categoryRow(c, i, expenseCategories.length)).join("");
    }

    html += '<h4 style="margin:1rem 0 0.5rem; font-size:0.875rem; color:var(--color-income);">▼ 収入科目</h4>';
    if (incomeCategories.length === 0) {
      html += '<p style="font-size:0.8125rem; color:var(--color-text-muted); padding:0.25rem 0;">なし</p>';
    } else {
      html += incomeCategories.map((c, i) => _categoryRow(c, i, incomeCategories.length)).join("");
    }

    container.innerHTML = html;
  }

  function _categoryRow(c, i, total) {
    const color = c.iconColor || DEFAULT_ICON_COLORS[c.name] || "#64748b";
    const iconHtml = `<span class="icon-inline" style="color:${color}">${getIconSvg(c.icon || DEFAULT_ICONS[c.name] || "tag")}</span>`;
    return `<div style="display:flex; align-items:center; gap:0.5rem; padding:0.5rem 0; border-bottom:1px solid var(--color-border);">
      <span style="flex:1">${iconHtml}${c.name}</span>
      <button class="btn btn-sm btn-secondary" onclick="moveCategory('${c.categoryId}', -1)" ${i === 0 ? "disabled" : ""}>↑</button>
      <button class="btn btn-sm btn-secondary" onclick="moveCategory('${c.categoryId}', 1)" ${i === total - 1 ? "disabled" : ""}>↓</button>
      <button class="btn btn-sm btn-secondary" onclick="editCategory('${c.categoryId}')">編集</button>
      <button class="btn btn-sm btn-danger" onclick="deleteCategory('${c.categoryId}', '${c.name}')">削除</button>
    </div>`;
  }

  function renderWallets() {
    const container = document.getElementById("wallets-list");
    if (wallets.length === 0) {
      container.innerHTML = '<p class="empty-message">財布が登録されていません</p>';
      return;
    }
    container.innerHTML = wallets.map((w, i) => {
      const iconHtml = getWalletIcon(w);
      return `<div style="display:flex; align-items:center; gap:0.5rem; padding:0.5rem 0; border-bottom:1px solid var(--color-border);">
        <span style="flex:1">${iconHtml}${w.name || "（名称未設定）"} <small style="color:var(--color-text-muted)">(初期残高: ¥${Number(w.initialBalance || 0).toLocaleString()})</small></span>
        <button class="btn btn-sm btn-secondary" onclick="moveWallet(${i}, -1)" ${i === 0 ? "disabled" : ""}>↑</button>
        <button class="btn btn-sm btn-secondary" onclick="moveWallet(${i}, 1)" ${i === wallets.length - 1 ? "disabled" : ""}>↓</button>
        <button class="btn btn-sm btn-secondary" onclick="editWallet('${w.walletId}')">編集</button>
        <button class="btn btn-sm btn-danger" onclick="deleteWallet('${w.walletId}', '${w.name}')">削除</button>
      </div>`;
    }).join("");
  }

  function setupEventListeners() {
    document.getElementById("add-category-btn").addEventListener("click", () => {
      showCategoryModal("新しい科目を追加", "", "expense", async (name, _, categoryType, icon, iconColor) => {
        await Api.post("/categories", { name, categoryType, icon, iconColor });
        await loadData();
      }, "tag", "#64748b");
    });

    document.getElementById("add-wallet-btn").addEventListener("click", () => {
      showModal("新しい財布を追加", "", true, async (name, balance, _, icon, iconColor, iconText) => {
        await Api.post("/wallets", { name, initialBalance: balance, icon, iconColor, iconText: iconText || name.slice(0, 1) });
        await loadData();
      }, "wallet", "#64748b", "");
    });

    document.getElementById("modal-cancel").addEventListener("click", hideModal);
    document.getElementById("modal-save").addEventListener("click", async () => {
      const name = document.getElementById("modal-name").value.trim();
      if (!name || name.length > 100) {
        document.getElementById("modal-error").textContent = "名前は1〜100文字で入力してください";
        document.getElementById("modal-error").hidden = false;
        return;
      }
      const balance = parseInt(document.getElementById("modal-balance").value) || 0;
      const categoryType = document.getElementById("modal-category-type").value;
      const icon = document.getElementById("modal-icon-value").value || "tag";
      const iconColor = document.getElementById("modal-icon-color-value").value || "#64748b";
      const iconTextEl = document.getElementById("wallet-icon-text-input");
      const iconText = iconTextEl ? iconTextEl.value.slice(0, 2) : "";

      const saveBtn = document.getElementById("modal-save");
      saveBtn.disabled = true;
      saveBtn.textContent = "保存中...";

      try {
        if (modalCallback) await modalCallback(name, balance, categoryType, icon, iconColor, iconText);
        hideModal();
        showToast("保存しました");
      } catch {
        document.getElementById("modal-error").textContent = "保存に失敗しました";
        document.getElementById("modal-error").hidden = false;
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = "保存";
      }
    });

    document.getElementById("logout-btn").addEventListener("click", () => Auth.logout());

    // User menu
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

  // --- Modal ---
  function showModal(title, defaultName, showBalance, callback, defaultIcon, defaultColor, defaultIconText) {
    document.getElementById("modal-title").textContent = title;
    document.getElementById("modal-name").value = defaultName;
    document.getElementById("modal-balance").value = "0";
    document.getElementById("modal-balance-group").hidden = !showBalance;
    document.getElementById("modal-category-type-group").hidden = true;
    document.getElementById("modal-icon-group").hidden = false;
    document.getElementById("modal-error").hidden = true;
    document.getElementById("modal-overlay").hidden = false;
    // For wallets: show text icon input instead of SVG picker
    renderWalletIconPicker(defaultIconText || defaultName?.slice(0, 1) || "?", defaultColor || "#64748b");
    modalCallback = callback;
  }

  function showCategoryModal(title, defaultName, defaultType, callback, defaultIcon, defaultColor) {
    document.getElementById("modal-title").textContent = title;
    document.getElementById("modal-name").value = defaultName;
    document.getElementById("modal-category-type").value = defaultType;
    document.getElementById("modal-category-type-group").hidden = false;
    document.getElementById("modal-balance-group").hidden = true;
    document.getElementById("modal-icon-group").hidden = false;
    document.getElementById("modal-error").hidden = true;
    document.getElementById("modal-overlay").hidden = false;
    renderIconPicker(defaultIcon || "tag", defaultColor || "#64748b");
    modalCallback = callback;
  }

  function hideModal() {
    document.getElementById("modal-overlay").hidden = true;
    modalCallback = null;
  }

  function renderIconPicker(selectedIcon, selectedColor) {
    const container = document.getElementById("modal-icon-picker");
    const keys = getAllIconKeys();
    container.innerHTML = keys.map(key => {
      const selected = key === selectedIcon ? "selected" : "";
      return `<div class="icon-picker-item ${selected}" data-icon="${key}">${getIconSvg(key)}</div>`;
    }).join("");
    document.getElementById("modal-icon-value").value = selectedIcon;

    container.querySelectorAll(".icon-picker-item").forEach(item => {
      item.addEventListener("click", () => {
        container.querySelectorAll(".icon-picker-item").forEach(i => i.classList.remove("selected"));
        item.classList.add("selected");
        document.getElementById("modal-icon-value").value = item.dataset.icon;
      });
    });

    // Color picker
    const colorContainer = document.getElementById("modal-color-picker");
    const currentColor = selectedColor || "#64748b";
    colorContainer.innerHTML = ICON_COLORS.map(color => {
      const selected = color === currentColor ? "selected" : "";
      return `<div class="icon-picker-item ${selected}" data-color="${color}" style="background:${color}; border-color:${color === currentColor ? 'var(--color-text)' : color};"></div>`;
    }).join("");
    document.getElementById("modal-icon-color-value").value = currentColor;

    colorContainer.querySelectorAll(".icon-picker-item").forEach(item => {
      item.addEventListener("click", () => {
        colorContainer.querySelectorAll(".icon-picker-item").forEach(i => { i.classList.remove("selected"); i.style.borderColor = i.dataset.color; });
        item.classList.add("selected");
        item.style.borderColor = "var(--color-text)";
        document.getElementById("modal-icon-color-value").value = item.dataset.color;
      });
    });
  }

  function renderWalletIconPicker(defaultText, defaultColor) {
    const container = document.getElementById("modal-icon-picker");
    container.innerHTML = `
      <div style="display:flex; align-items:center; gap:0.75rem;">
        <div id="wallet-icon-preview" class="text-icon" style="background:${defaultColor}; width:36px; height:36px; font-size:0.875rem;">${defaultText}</div>
        <input type="text" id="wallet-icon-text-input" class="input-inline" maxlength="2" value="${defaultText}" 
               style="width:60px; text-align:center;"
               placeholder="1-2字">
      </div>
    `;
    document.getElementById("modal-icon-value").value = "__text__";

    const textInput = document.getElementById("wallet-icon-text-input");
    textInput.addEventListener("input", () => {
      const preview = document.getElementById("wallet-icon-preview");
      preview.textContent = textInput.value.slice(0, 2) || "?";
    });

    // Color picker
    const colorContainer = document.getElementById("modal-color-picker");
    colorContainer.innerHTML = ICON_COLORS.map(color => {
      const selected = color === defaultColor ? "selected" : "";
      return `<div class="icon-picker-item ${selected}" data-color="${color}" style="background:${color}; border-color:${color === defaultColor ? 'var(--color-text)' : color};"></div>`;
    }).join("");
    document.getElementById("modal-icon-color-value").value = defaultColor;

    colorContainer.querySelectorAll(".icon-picker-item").forEach(item => {
      item.addEventListener("click", () => {
        colorContainer.querySelectorAll(".icon-picker-item").forEach(i => { i.classList.remove("selected"); i.style.borderColor = i.dataset.color; });
        item.classList.add("selected");
        item.style.borderColor = "var(--color-text)";
        document.getElementById("modal-icon-color-value").value = item.dataset.color;
        document.getElementById("wallet-icon-preview").style.background = item.dataset.color;
      });
    });
  }

  // --- Global functions ---
  window.editCategory = function(id) {
    const cat = categories.find(c => c.categoryId === id);
    if (!cat) return;
    showCategoryModal("科目を編集", cat.name, cat.categoryType || "expense", async (name, _, categoryType, icon, iconColor) => {
      await Api.put(`/categories/${id}`, { name, categoryType, icon, iconColor });
      await loadData();
    }, cat.icon || "tag", cat.iconColor || "#64748b");
  };

  window.deleteCategory = async function(id, name) {
    if (!confirm(`「${name}」を削除しますか？この操作は取り消せません。`)) return;
    try { await Api.del(`/categories/${id}`); await loadData(); showToast("削除しました"); }
    catch { alert("削除に失敗しました。"); }
  };

  window.editWallet = function(id) {
    const wal = wallets.find(w => w.walletId === id);
    if (!wal) return;
    document.getElementById("modal-balance").value = wal.initialBalance || 0;
    showModal("財布を編集", wal.name, true, async (name, balance, _, icon, iconColor, iconText) => {
      await Api.put(`/wallets/${id}`, { name, initialBalance: balance, icon, iconColor, iconText: iconText || name.slice(0, 1) });
      await loadData();
    }, wal.icon || "wallet", wal.iconColor || "#64748b", wal.iconText || wal.name?.slice(0, 1) || "");
  };

  window.deleteWallet = async function(id, name) {
    if (!confirm(`「${name}」を削除しますか？この操作は取り消せません。`)) return;
    try { await Api.del(`/wallets/${id}`); await loadData(); showToast("削除しました"); }
    catch { alert("削除に失敗しました。"); }
  };

  window.moveCategory = async function(categoryId, direction) {
    const cat = categories.find(c => c.categoryId === categoryId);
    if (!cat) return;
    const sameType = categories.filter(c => (c.categoryType || "expense") === (cat.categoryType || "expense"));
    const index = sameType.findIndex(c => c.categoryId === categoryId);
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= sameType.length) return;

    // Swap locally
    const temp = sameType[index].sortOrder;
    sameType[index].sortOrder = sameType[newIndex].sortOrder;
    sameType[newIndex].sortOrder = temp;

    // Re-sort categories array
    categories.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    renderCategories();
    showSaveOrderButton();
  };

  window.moveWallet = async function(index, direction) {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= wallets.length) return;

    // Swap locally
    const temp = wallets[index].sortOrder;
    wallets[index].sortOrder = wallets[newIndex].sortOrder;
    wallets[newIndex].sortOrder = temp;

    // Re-sort
    wallets.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    renderWallets();
    showSaveOrderButton();
  };

  let saveOrderTimer = null;

  function showSaveOrderButton() {
    // Show saving indicator
    let btn = document.getElementById("save-order-btn");
    if (!btn) {
      btn = document.createElement("div");
      btn.id = "save-order-btn";
      btn.style.cssText = "position:fixed; bottom:1.5rem; right:1.5rem; z-index:100; background:var(--color-primary); color:#fff; padding:0.5rem 1rem; border-radius:var(--radius); font-size:0.8125rem; box-shadow:0 4px 12px rgba(0,0,0,0.2); transition:opacity 0.3s;";
      document.body.appendChild(btn);
    }
    btn.textContent = "順序を保存中...";
    btn.style.opacity = "1";
    btn.hidden = false;

    // Debounce: wait 2 seconds after last move, then save
    if (saveOrderTimer) clearTimeout(saveOrderTimer);
    saveOrderTimer = setTimeout(() => {
      saveOrder();
    }, 2000);
  }

  async function saveOrder() {
    const btn = document.getElementById("save-order-btn");
    if (btn) btn.textContent = "保存中...";

    try {
      const catPromises = categories.map((c, i) =>
        Api.put(`/categories/${c.categoryId}`, {
          name: c.name,
          categoryType: c.categoryType || "expense",
          icon: c.icon,
          iconColor: c.iconColor,
          sortOrder: i,
        })
      );
      const walPromises = wallets
        .filter(w => (w.name || "").trim())
        .map((w, i) =>
        Api.put(`/wallets/${w.walletId}`, {
          name: w.name,
          initialBalance: w.initialBalance || 0,
          icon: w.icon || "wallet",
          iconColor: w.iconColor || "#64748b",
          iconText: w.iconText || w.name.slice(0, 1),
          sortOrder: i,
        })
      );

      await Promise.all([...catPromises, ...walPromises]);

      if (btn) {
        btn.textContent = "✓ 保存しました";
        setTimeout(() => { btn.style.opacity = "0"; setTimeout(() => { btn.hidden = true; }, 300); }, 1000);
      }
    } catch {
      if (btn) { btn.textContent = "保存失敗"; btn.style.background = "var(--color-expense)"; }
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
