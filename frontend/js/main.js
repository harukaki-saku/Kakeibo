/**
 * Main page logic - Entry form + list with filter/sort.
 */
document.addEventListener("DOMContentLoaded", async () => {
  if (!(await Auth.requireAuth())) return;

  // State
  let categories = [];
  let wallets = [];
  let entries = [];
  let historyEntries = [];
  let editingEntry = null;
  let sortField = "date";
  let sortAsc = false;
  let sortedLocations = [];
  let transportRouteAmounts = {};
  let routeSuggestInitialized = false;

  // --- Init ---
  const today = new Date().toISOString().slice(0, 10);
  const currentYearMonth = today.slice(0, 7);
  document.getElementById("entry-date").value = today;
  document.getElementById("list-title").textContent = `${currentYearMonth.replace("-", "年")}月の記録`;

  await loadData();
  setupEventListeners();
  setupBatchMode();

  // --- Load Data ---
  function getPrevYearMonth(yearMonth) {
    const [year, month] = yearMonth.split("-").map(Number);
    if (month === 1) return `${year - 1}-12`;
    return `${year}-${String(month - 1).padStart(2, "0")}`;
  }

  async function loadData() {
    const errorEl = document.getElementById("list-error");
    errorEl.hidden = true;

    try {
      const [catData, walData, entData] = await Promise.all([
        Api.get("/categories"),
        Api.get("/wallets"),
        Api.get("/entries", { yearMonth: currentYearMonth }),
      ]);
      categories = catData?.categories || [];
      wallets = walData?.wallets || [];
      entries = entData?.entries || [];
    } catch (err) {
      console.error("loadData API failed:", err);
      errorEl.textContent = "データの取得に失敗しました。ページを再読み込みしてください。";
      errorEl.hidden = false;
      return;
    }

    try {
      const prevYearMonth = getPrevYearMonth(currentYearMonth);
      try {
        const prevEntData = await Api.get("/entries", { yearMonth: prevYearMonth });
        historyEntries = [...entries, ...(prevEntData?.entries || [])];
      } catch {
        historyEntries = [...entries];
      }

      populateDropdowns();
      renderEntries();
      rebuildRouteHistory();
    } catch (err) {
      console.error("loadData render failed:", err);
      errorEl.textContent = "データの表示に失敗しました。ページを再読み込みしてください。";
      errorEl.hidden = false;
    }
  }

  // --- Dropdowns ---
  function populateDropdowns() {
    populateCategoryDropdown();
    populateWalletDropdowns();
    populateFilterDropdowns();
  }

  function populateFilterDropdowns() {
    const filterTypeEl = document.getElementById("filter-type");
    const filterCatEl = document.getElementById("filter-category");
    const filterWalEl = document.getElementById("filter-wallet");
    if (!filterTypeEl || !filterCatEl || !filterWalEl) return;
    const prevType = filterTypeEl._value || "";
    const prevCat = filterCatEl._value || "";
    const prevWal = filterWalEl._value || "";

    const typeItems = [
      { value: "", label: "すべての区分", icon: "clipboard", iconColor: "#64748b" },
      { value: "income", label: "収入", icon: "money-bag", iconColor: "#28a745" },
      { value: "expense", label: "支出", icon: "cart", iconColor: "#dc3545" },
      { value: "transfer_out", label: "移動", icon: "wallet", iconColor: "#6c757d" },
    ];

    CustomSelect.create(filterTypeEl, {
      items: typeItems,
      placeholder: "すべての区分",
      onSelect: () => renderEntries(),
    });

    const catItems = [
      { value: "", label: "すべての科目", icon: "tag", iconColor: "#64748b" },
      ...categories.map(c => ({
        value: c.categoryId,
        label: c.name,
        icon: c.icon || DEFAULT_ICONS[c.name] || "tag",
        iconColor: c.iconColor || DEFAULT_ICON_COLORS[c.name] || "#64748b",
      })),
    ];

    CustomSelect.create(filterCatEl, {
      items: catItems,
      placeholder: "すべての科目",
      onSelect: () => renderEntries(),
    });

    const walItems = [
      { value: "", label: "すべての財布", icon: "wallet", iconColor: "#64748b", isWallet: true, iconText: "全" },
      ...wallets
        .filter(w => (w.name || "").trim())
        .map(w => ({
          value: w.walletId,
          label: w.name,
          icon: w.icon || "wallet",
          iconColor: w.iconColor || "#64748b",
          iconText: w.iconText || w.name?.slice(0, 1),
          isWallet: true,
        })),
    ];

    CustomSelect.create(filterWalEl, {
      items: walItems,
      placeholder: "すべての財布",
      onSelect: () => renderEntries(),
    });

    if (prevType) {
      const typeItem = typeItems.find(i => i.value === prevType);
      if (typeItem) {
        const iconHtml = `<span class="icon-inline" style="color:${typeItem.iconColor}">${getIconSvg(typeItem.icon)}</span>`;
        CustomSelect.setValue(filterTypeEl, typeItem.value, typeItem.label, iconHtml);
      }
    }

    if (prevCat) {
      const cat = categories.find(c => c.categoryId === prevCat);
      if (cat) {
        const iconHtml = `<span class="icon-inline" style="color:${cat.iconColor || DEFAULT_ICON_COLORS[cat.name] || "#64748b"}">${getIconSvg(cat.icon || DEFAULT_ICONS[cat.name] || "tag")}</span>`;
        CustomSelect.setValue(filterCatEl, cat.categoryId, cat.name, iconHtml);
      }
    }

    if (prevWal) {
      const wal = wallets.find(w => w.walletId === prevWal);
      if (wal) {
        CustomSelect.setValue(filterWalEl, wal.walletId, wal.name, getWalletIcon(wal));
      }
    }
  }

  function populateCategoryDropdown() {
    const entryType = document.querySelector('input[name="entryType"]:checked')?.value || "expense";
    const catType = entryType === "income" ? "income" : "expense";
    const filtered = categories.filter(c => (c.categoryType || "expense") === catType);

    const items = filtered.map(c => ({
      value: c.categoryId,
      label: c.name,
      icon: c.icon || DEFAULT_ICONS[c.name] || "tag",
      iconColor: c.iconColor || DEFAULT_ICON_COLORS[c.name] || "#64748b",
    }));

    const container = document.getElementById("entry-category");
    CustomSelect.create(container, {
      items,
      placeholder: "科目を選択",
      addLabel: `新しい${catType === "income" ? "収入" : "支出"}科目を追加`,
      onSelect: (item) => {
        const isTransport = item.label === "交通費";
        document.getElementById("item-name-group").hidden = isTransport;
        document.getElementById("transport-route-group").hidden = !isTransport;
        applyDefaultWalletForCategory(item.value);
        if (isTransport) applyTransportAmountDefault();
      },
      onAdd: () => {
        const name = prompt("新しい科目名を入力してください:");
        if (name && name.trim()) {
          addCategory(name.trim(), catType);
        }
      },
    });
  }

  function populateWalletDropdowns() {
    const walletItems = wallets
      .filter(w => (w.name || "").trim())
      .map(w => ({
      value: w.walletId,
      label: w.name,
      icon: w.icon || "wallet",
      iconColor: w.iconColor || "#64748b",
      iconText: w.iconText || w.name?.slice(0, 1),
      isWallet: true,
    }));

    const walletOpts = {
      items: walletItems,
      placeholder: "財布を選択",
      addLabel: "新しい財布を追加",
      onSelect: () => {},
      onAdd: () => {
        const name = prompt("新しい財布名を入力してください:");
        if (name && name.trim()) addWallet(name.trim());
      },
    };

    CustomSelect.create(document.getElementById("entry-wallet"), walletOpts);
    CustomSelect.create(document.getElementById("from-wallet"), { ...walletOpts, placeholder: "移動元を選択" });
    CustomSelect.create(document.getElementById("to-wallet"), { ...walletOpts, placeholder: "移動先を選択" });
  }

  // --- Render Entries ---
  function getEntryTypeDisplay(type) {
    if (type === "income") return { label: "収入", icon: "money-bag", iconColor: "#28a745" };
    if (type === "expense") return { label: "支出", icon: "cart", iconColor: "#dc3545" };
    return { label: "移動", icon: "wallet", iconColor: "#6c757d" };
  }

  function getEntryCategoryDisplay(entry) {
    if (entry.entryType === "transfer_out") {
      const label = `${entry.walletName} → ${entry.toWalletName}`;
      return { label, icon: "wallet", iconColor: "#6c757d", title: label };
    }
    const label = entry.categoryName || "-";
    const cat = categories.find(c => c.categoryId === entry.categoryId);
    if (!cat) return { label, icon: "tag", iconColor: "#64748b" };
    return {
      label,
      icon: cat.icon || DEFAULT_ICONS[cat.name] || "tag",
      iconColor: cat.iconColor || DEFAULT_ICON_COLORS[cat.name] || "#64748b",
    };
  }

  function getEntryWalletDisplay(entry) {
    const label = entry.walletName || "-";
    const wal = wallets.find(w => w.walletId === entry.walletId);
    if (wal) return { label, iconHtml: getWalletIcon(wal) };
    return {
      label,
      iconHtml: getWalletIcon({
        name: label,
        icon: "wallet",
        iconColor: "#64748b",
        iconText: label.slice(0, 1) || "?",
      }),
    };
  }

  function renderEntryIconCell(iconHtml, label, title) {
    return renderIconCell(iconHtml, label, title);
  }

  function renderEntries() {
    const tbody = document.getElementById("entries-tbody");
    const emptyMsg = document.getElementById("empty-message");

    // Apply filters
    let filtered = [...entries];
    const filterType = CustomSelect.getValue(document.getElementById("filter-type"));
    const filterCat = CustomSelect.getValue(document.getElementById("filter-category"));
    const filterWal = CustomSelect.getValue(document.getElementById("filter-wallet"));

    if (filterType) {
      filtered = filtered.filter(e =>
        e.entryType === filterType ||
        (filterType === "transfer_out" && (e.entryType || "").startsWith("transfer"))
      );
    }
    if (filterCat) filtered = filtered.filter(e => e.categoryId === filterCat);
    if (filterWal) filtered = filtered.filter(e => e.walletId === filterWal);

    // Sort
    filtered.sort((a, b) => {
      let va = a[sortField] || "";
      let vb = b[sortField] || "";
      if (sortField === "amount") { va = Number(va); vb = Number(vb); }
      if (va < vb) return sortAsc ? -1 : 1;
      if (va > vb) return sortAsc ? 1 : -1;
      return 0;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = "";
      emptyMsg.hidden = false;
      return;
    }

    emptyMsg.hidden = true;
    tbody.innerHTML = filtered.map(entry => {
      const type = entry.entryType;
      if (type === "transfer_in") return ""; // Skip transfer_in (show only transfer_out)

      const typeInfo = getEntryTypeDisplay(type);
      const catInfo = getEntryCategoryDisplay(entry);
      const walInfo = getEntryWalletDisplay(entry);
      const typeIconHtml = `<span class="icon-inline" style="color:${typeInfo.iconColor}">${getIconSvg(typeInfo.icon)}</span>`;
      const catIconHtml = `<span class="icon-inline" style="color:${catInfo.iconColor}">${getIconSvg(catInfo.icon)}</span>`;

      const amountClass = type === "income" ? "amount-income" : type === "expense" ? "amount-expense" : "amount-transfer";
      const amount = Number(entry.amount).toLocaleString("ja-JP");

      const dateStr = entry.date || "";
      const dateParts = dateStr.split("-");
      const dateDisplay = dateParts.length >= 3
        ? (isMobileView()
          ? `${parseInt(dateParts[2], 10)}`
          : `${parseInt(dateParts[1], 10)}/${parseInt(dateParts[2], 10)}`)
        : "-";

      return `<tr>
        <td class="entry-col-date">${dateDisplay}</td>
        <td class="entry-col-type table-col-icon">${renderEntryIconCell(typeIconHtml, typeInfo.label)}</td>
        <td class="entry-col-category table-col-icon">${renderEntryIconCell(catIconHtml, catInfo.label, catInfo.title)}</td>
        <td class="entry-col-item">${entry.itemName || "-"}</td>
        <td class="entry-col-amount ${amountClass}">¥${amount}</td>
        <td class="entry-col-wallet table-col-icon">${renderEntryIconCell(walInfo.iconHtml, walInfo.label)}</td>
        <td class="entry-col-memo">${entry.memo || "-"}</td>
        <td class="entry-col-action">
          <div class="row-action">
            <button class="row-action-btn" onclick="toggleRowMenu(this)">✎</button>
            <div class="row-action-menu" hidden>
              <button onclick="editEntry('${entry.createdAt}')">編集</button>
              <button class="delete-item" onclick="deleteEntry('${entry.createdAt}')">削除</button>
            </div>
          </div>
        </td>
      </tr>`;
    }).join("");
  }

  // --- Event Listeners ---
  function setupEventListeners() {
    // Entry type toggle
    document.querySelectorAll('input[name="entryType"]').forEach(radio => {
      radio.addEventListener("change", () => {
        const type = radio.value;
        document.getElementById("category-group").hidden = (type === "transfer");
        document.getElementById("wallet-group").hidden = (type === "transfer");
        document.getElementById("transfer-group").hidden = (type !== "transfer");
        // Re-populate category dropdown based on entry type
        if (type !== "transfer") {
          populateCategoryDropdown();
        }
      });
    });

    // Unit price checkbox
    document.getElementById("use-unit-price").addEventListener("change", (e) => {
      const show = e.target.checked;
      document.getElementById("unit-price-group").hidden = !show;
      document.getElementById("entry-amount").readOnly = show;
    });

    // Auto-calculate amount
    ["entry-unit-price", "entry-quantity"].forEach(id => {
      document.getElementById(id).addEventListener("input", () => {
        const up = parseFloat(document.getElementById("entry-unit-price").value) || 0;
        const qty = parseInt(document.getElementById("entry-quantity").value) || 0;
        document.getElementById("entry-amount").value = Math.floor(up * qty);
      });
    });

    // Form submit
    document.getElementById("entry-form").addEventListener("submit", handleSubmit);

    // Cancel edit
    document.getElementById("cancel-edit-btn").addEventListener("click", resetForm);

    initRouteSuggest();

    // Filters (type/category/wallet use CustomSelect onSelect)

    // Sort
    document.querySelectorAll("th[data-sort]").forEach(th => {
      th.addEventListener("click", () => {
        const field = th.dataset.sort;
        if (sortField === field) sortAsc = !sortAsc;
        else { sortField = field; sortAsc = true; }
        renderEntries();
      });
    });

    let entriesListMobile = isMobileView();
    window.addEventListener("resize", () => {
      const mobile = isMobileView();
      if (mobile !== entriesListMobile) {
        entriesListMobile = mobile;
        renderEntries();
      }
    });

    // Category add (handled by CustomSelect onAdd callback)

    // Wallet add (for batch mode dropdowns only)
    ["entry-wallet", "from-wallet", "to-wallet"].forEach(id => {
      const el = document.getElementById(id);
      if (el && el.tagName === "SELECT") {
        el.addEventListener("change", (e) => {
          if (e.target.value === "__add__") {
            const name = prompt("新しい財布名を入力してください:");
            if (name && name.trim()) addWallet(name.trim());
            else e.target.value = "";
          }
        });
      }
    });

    // Logout
    document.getElementById("logout-btn").addEventListener("click", () => Auth.logout());

    // User menu toggle
    const menuTrigger = document.getElementById("user-menu-trigger");
    const menuDropdown = document.getElementById("user-menu-dropdown");
    menuTrigger.addEventListener("click", () => {
      menuDropdown.hidden = !menuDropdown.hidden;
    });
    document.addEventListener("click", (e) => {
      if (!menuTrigger.contains(e.target) && !menuDropdown.contains(e.target)) {
        menuDropdown.hidden = true;
      }
    });

    // Display user name from token
    const token = Auth.getIdToken();
    if (token) {
      try {
        const payload = decodeJwtPayload(token);
        const name = payload.name || payload["cognito:username"] || payload.email || "ユーザー";
        document.getElementById("user-display-name").textContent = name;
      } catch {}
    }
  }

  // --- Submit ---
  async function handleSubmit(e) {
    e.preventDefault();
    const errorEl = document.getElementById("form-error");
    errorEl.hidden = true;
    document.querySelectorAll(".error").forEach(el => el.classList.remove("error"));

    const entryType = document.querySelector('input[name="entryType"]:checked').value;
    const date = document.getElementById("entry-date").value;
    const amount = parseFloat(document.getElementById("entry-amount").value);

    // Build body
    const body = { date, entryType, amount };

    if (entryType === "transfer") {
      body.walletId = CustomSelect.getValue(document.getElementById("from-wallet"));
      const fromItem = wallets.find(w => w.walletId === body.walletId);
      body.walletName = fromItem?.name || "";
      body.toWalletId = CustomSelect.getValue(document.getElementById("to-wallet"));
      const toItem = wallets.find(w => w.walletId === body.toWalletId);
      body.toWalletName = toItem?.name || "";
    } else {
      body.categoryId = CustomSelect.getValue(document.getElementById("entry-category"));
      const catItem = categories.find(c => c.categoryId === body.categoryId);
      body.categoryName = catItem?.name || "";
      body.walletId = CustomSelect.getValue(document.getElementById("entry-wallet"));
      const walItem = wallets.find(w => w.walletId === body.walletId);
      body.walletName = walItem?.name || "";
    }

    body.itemName = document.getElementById("entry-item-name").value;
    // If transport route is visible, combine from→to as itemName
    if (!document.getElementById("transport-route-group").hidden) {
      const from = document.getElementById("route-from").value.trim();
      const to = document.getElementById("route-to").value.trim();
      if (from || to) {
        body.itemName = `${from}→${to}`;
      }
    }
    body.memo = document.getElementById("entry-memo").value;

    if (document.getElementById("use-unit-price").checked) {
      body.unitPrice = parseFloat(document.getElementById("entry-unit-price").value);
      body.quantity = parseInt(document.getElementById("entry-quantity").value);
    }

    // Validation
    const errors = validate(body);
    if (errors.length > 0) {
      errorEl.textContent = errors.join(", ");
      errorEl.hidden = false;
      return;
    }

    // Show loading state
    const submitBtn = document.getElementById("submit-btn");
    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.classList.add("btn-loading");
    submitBtn.textContent = editingEntry ? "更新中" : "登録中";

    try {
      if (editingEntry) {
        await Api.put(`/entries/${encodeURIComponent(editingEntry)}`, body);
      } else {
        await Api.post("/entries", body);
      }

      // Success feedback
      submitBtn.classList.remove("btn-loading");
      submitBtn.classList.add("success-flash");
      submitBtn.textContent = "✓ 完了";
      showToast(editingEntry ? "記録を更新しました" : "記録を登録しました");

      setTimeout(() => {
        submitBtn.classList.remove("success-flash");
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
      }, 1500);

      resetForm();
      await loadData();
    } catch (err) {
      submitBtn.classList.remove("btn-loading");
      submitBtn.textContent = originalText;
      submitBtn.disabled = false;
      errorEl.textContent = "登録に失敗しました。しばらく経ってから再試行してください。";
      errorEl.hidden = false;
    }
  }

  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2500);
  }

  function validate(body) {
    const errors = [];
    if (!body.date) errors.push("日付");
    if (!body.amount || body.amount < 0.01) errors.push("金額");
    if (!body.walletId) errors.push("財布");
    if (body.entryType !== "transfer" && !body.categoryId) errors.push("科目");
    if (body.entryType === "transfer" && !body.toWalletId) errors.push("移動先財布");
    if (body.entryType === "transfer" && body.walletId === body.toWalletId) {
      errors.push("移動元と移動先に同じ財布は選択できません");
    }
    return errors;
  }

  function setCategorySelect(categoryId) {
    const cat = categories.find(c => c.categoryId === categoryId);
    if (!cat) return;
    const container = document.getElementById("entry-category");
    const iconHtml = `<span class="icon-inline" style="color:${cat.iconColor || DEFAULT_ICON_COLORS[cat.name] || "#64748b"}">${getIconSvg(cat.icon || DEFAULT_ICONS[cat.name] || "tag")}</span>`;
    CustomSelect.setValue(container, cat.categoryId, cat.name, iconHtml);

    const isTransport = cat.name === "交通費";
    document.getElementById("item-name-group").hidden = isTransport;
    document.getElementById("transport-route-group").hidden = !isTransport;
  }

  function setWalletSelect(elementId, walletId) {
    const wallet = wallets.find(w => w.walletId === walletId);
    if (!wallet) return;
    CustomSelect.setValue(
      document.getElementById(elementId),
      wallet.walletId,
      wallet.name,
      getWalletIcon(wallet),
    );
  }

  function getMostUsedWalletId(categoryId) {
    const cat = categories.find(c => c.categoryId === categoryId);
    const categoryName = cat?.name;
    const walletStats = {};
    for (const entry of historyEntries) {
      const matchesCategory = entry.categoryId === categoryId ||
        (categoryName && entry.categoryName === categoryName);
      if (!matchesCategory) continue;
      if (entry.entryType === "transfer_in" || entry.entryType === "transfer_out") continue;
      if (!entry.walletId) continue;
      if (!walletStats[entry.walletId]) {
        walletStats[entry.walletId] = { count: 0, latestDate: "", latestCreatedAt: "" };
      }
      const stat = walletStats[entry.walletId];
      stat.count += 1;
      const date = entry.date || "";
      const createdAt = entry.createdAt || "";
      if (date > stat.latestDate || (date === stat.latestDate && createdAt > stat.latestCreatedAt)) {
        stat.latestDate = date;
        stat.latestCreatedAt = createdAt;
      }
    }

    let bestWalletId = null;
    let bestCount = 0;
    let bestDate = "";
    let bestCreatedAt = "";
    for (const [walletId, stat] of Object.entries(walletStats)) {
      if (
        stat.count > bestCount ||
        (stat.count === bestCount && (
          stat.latestDate > bestDate ||
          (stat.latestDate === bestDate && stat.latestCreatedAt > bestCreatedAt)
        ))
      ) {
        bestWalletId = walletId;
        bestCount = stat.count;
        bestDate = stat.latestDate;
        bestCreatedAt = stat.latestCreatedAt;
      }
    }
    return bestWalletId;
  }

  function applyDefaultWalletForCategory(categoryId) {
    if (editingEntry) return;
    const walletId = getMostUsedWalletId(categoryId);
    if (walletId && wallets.some(w => w.walletId === walletId)) {
      setWalletSelect("entry-wallet", walletId);
    }
  }

  function applyTransportAmountDefault() {
    if (editingEntry) return;
    if (document.getElementById("use-unit-price").checked) return;
    const from = document.getElementById("route-from").value.trim();
    const to = document.getElementById("route-to").value.trim();
    if (!from || !to) return;
    const hist = transportRouteAmounts[`${from}→${to}`];
    if (hist?.amount != null) {
      document.getElementById("entry-amount").value = hist.amount;
    }
  }

  function switchToSingleMode() {
    document.getElementById("single-form-container").hidden = false;
    document.getElementById("batch-form-container").hidden = true;
    document.getElementById("mode-single").style.borderBottomColor = "var(--color-primary)";
    document.getElementById("mode-single").style.color = "var(--color-primary)";
    document.getElementById("mode-batch").style.borderBottomColor = "transparent";
    document.getElementById("mode-batch").style.color = "var(--color-text-muted)";
  }

  window.toggleRowMenu = function(btn) {
    // Close all other menus
    document.querySelectorAll(".row-action-menu").forEach(m => { m.hidden = true; });
    const menu = btn.nextElementSibling;
    menu.hidden = !menu.hidden;
  };

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".row-action")) {
      document.querySelectorAll(".row-action-menu").forEach(m => { m.hidden = true; });
    }
  });

  // --- Edit / Delete ---
  window.editEntry = function(createdAt) {
    const entry = entries.find(e => e.createdAt === createdAt);
    if (!entry) return;

    switchToSingleMode();
    document.querySelectorAll(".row-action-menu").forEach(m => { m.hidden = true; });

    editingEntry = createdAt;
    document.getElementById("form-title").textContent = "記録を編集";
    document.getElementById("submit-btn").textContent = "更新";
    document.getElementById("cancel-edit-btn").hidden = false;

    const formEntryType = entry.entryType === "transfer_out" || entry.entryType === "transfer_in"
      ? "transfer"
      : entry.entryType;
    document.querySelector(`input[name="entryType"][value="${formEntryType}"]`).checked = true;
    document.querySelector('input[name="entryType"]:checked').dispatchEvent(new Event("change"));

    document.getElementById("entry-date").value = entry.date;
    document.getElementById("entry-amount").value = entry.amount;
    document.getElementById("entry-memo").value = entry.memo || "";

    if (entry.unitPrice && entry.quantity) {
      document.getElementById("use-unit-price").checked = true;
      document.getElementById("unit-price-group").hidden = false;
      document.getElementById("entry-amount").readOnly = true;
      document.getElementById("entry-unit-price").value = entry.unitPrice;
      document.getElementById("entry-quantity").value = entry.quantity;
    } else {
      document.getElementById("use-unit-price").checked = false;
      document.getElementById("unit-price-group").hidden = true;
      document.getElementById("entry-amount").readOnly = false;
      document.getElementById("entry-unit-price").value = "";
      document.getElementById("entry-quantity").value = "";
    }

    if (formEntryType === "transfer") {
      setWalletSelect("from-wallet", entry.walletId);
      setWalletSelect("to-wallet", entry.toWalletId);
    } else {
      setCategorySelect(entry.categoryId);
      setWalletSelect("entry-wallet", entry.walletId);

      if (entry.categoryName === "交通費" && entry.itemName?.includes("→")) {
        const [from, to] = entry.itemName.split("→").map(s => s.trim());
        document.getElementById("route-from").value = from || "";
        document.getElementById("route-to").value = to || "";
        document.getElementById("entry-item-name").value = "";
      } else {
        document.getElementById("entry-item-name").value = entry.itemName || "";
        document.getElementById("route-from").value = "";
        document.getElementById("route-to").value = "";
      }
    }

    document.getElementById("single-form-container").scrollIntoView({ behavior: "smooth", block: "start" });
  };

  window.deleteEntry = async function(createdAt) {
    if (!confirm("この記録を削除しますか？")) return;
    try {
      await Api.del(`/entries/${encodeURIComponent(createdAt)}`);
      await loadData();
    } catch {
      alert("削除に失敗しました。");
    }
  };

  // --- Helpers ---
  function resetForm() {
    editingEntry = null;
    document.getElementById("form-title").textContent = "記録する";
    document.getElementById("submit-btn").textContent = "登録";
    document.getElementById("cancel-edit-btn").hidden = true;
    document.getElementById("entry-form").reset();
    document.getElementById("entry-date").value = today;
    document.getElementById("use-unit-price").checked = false;
    document.getElementById("unit-price-group").hidden = true;
    document.getElementById("entry-amount").readOnly = false;
    document.getElementById("item-name-group").hidden = false;
    document.getElementById("transport-route-group").hidden = true;
    document.getElementById("route-from").value = "";
    document.getElementById("route-to").value = "";
    document.querySelector('input[name="entryType"][value="expense"]').checked = true;
    document.querySelector('input[name="entryType"][value="expense"]').dispatchEvent(new Event("change"));
  }

  async function addCategory(name, categoryType) {
    try {
      await Api.post("/categories", { name, categoryType });
      await loadData();
    } catch { alert("科目の追加に失敗しました。"); }
  }

  async function addWallet(name) {
    try {
      await Api.post("/wallets", { name, initialBalance: 0 });
      await loadData();
    } catch { alert("財布の追加に失敗しました。"); }
  }

  // --- Transport Route Suggest ---
  function rebuildRouteHistory() {
    const locationCounts = {};
    transportRouteAmounts = {};

    historyEntries.forEach(entry => {
      if (entry.categoryName !== "交通費" || !entry.itemName?.includes("→")) return;
      const [from, to] = entry.itemName.split("→").map(s => s.trim());
      if (!from || !to) return;

      locationCounts[from] = (locationCounts[from] || 0) + 1;
      locationCounts[to] = (locationCounts[to] || 0) + 1;

      const routeKey = `${from}→${to}`;
      const date = entry.date || "";
      const createdAt = entry.createdAt || "";
      const existing = transportRouteAmounts[routeKey];
      if (!existing || date > existing.date || (date === existing.date && createdAt > existing.createdAt)) {
        transportRouteAmounts[routeKey] = { amount: entry.amount, date, createdAt };
      }
    });

    sortedLocations = Object.entries(locationCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));
  }

  function initRouteSuggest() {
    if (routeSuggestInitialized) return;
    routeSuggestInitialized = true;

    setupSuggestInput("route-from", "route-from-suggest");
    setupSuggestInput("route-to", "route-to-suggest");

    ["route-from", "route-to"].forEach(id => {
      const input = document.getElementById(id);
      input.addEventListener("input", applyTransportAmountDefault);
      input.addEventListener("change", applyTransportAmountDefault);
    });
  }

  function setupSuggestInput(inputId, suggestId) {
    const input = document.getElementById(inputId);
    const suggest = document.getElementById(suggestId);

    input.addEventListener("focus", () => showSuggest(input, suggest, sortedLocations, ""));
    input.addEventListener("input", () => showSuggest(input, suggest, sortedLocations, input.value));

    document.addEventListener("click", (e) => {
      if (!input.contains(e.target) && !suggest.contains(e.target)) {
        suggest.hidden = true;
      }
    });
  }

  function showSuggest(input, suggest, locations, query) {
    const q = query.toLowerCase().trim();
    const filtered = q
      ? locations.filter(l => l.name.toLowerCase().includes(q))
      : locations;

    if (filtered.length === 0) {
      suggest.hidden = true;
      return;
    }

    suggest.innerHTML = filtered.slice(0, 8).map(l =>
      `<div class="suggest-item" data-value="${l.name}">${l.name}<span class="suggest-item-count">${l.count}回</span></div>`
    ).join("");
    suggest.hidden = false;

    suggest.querySelectorAll(".suggest-item").forEach(item => {
      item.addEventListener("mousedown", (e) => {
        e.preventDefault();
        input.value = item.dataset.value;
        suggest.hidden = true;
        applyTransportAmountDefault();
      });
    });
  }

  // --- Batch Mode ---
  function setupBatchMode() {
    const batchDate = document.getElementById("batch-date");
    batchDate.value = today;

    // Mode toggle
    document.getElementById("mode-single").addEventListener("click", () => {
      switchToSingleMode();
    });

    document.getElementById("mode-batch").addEventListener("click", () => {
      document.getElementById("single-form-container").hidden = true;
      document.getElementById("batch-form-container").hidden = false;
      document.getElementById("mode-batch").style.borderBottomColor = "var(--color-primary)";
      document.getElementById("mode-batch").style.color = "var(--color-primary)";
      document.getElementById("mode-single").style.borderBottomColor = "transparent";
      document.getElementById("mode-single").style.color = "var(--color-text-muted)";
      initBatchRows();
    });

    document.getElementById("batch-add-row").addEventListener("click", () => addBatchRow());
    document.getElementById("batch-submit").addEventListener("click", submitBatch);
  }

  let batchInitialized = false;

  function initBatchRows() {
    if (batchInitialized) return;
    batchInitialized = true;
    const tbody = document.getElementById("batch-tbody");
    tbody.innerHTML = "";
    for (let i = 0; i < 10; i++) addBatchRow();
  }

  const BATCH_TYPE_ITEMS = [
    { value: "expense", label: "支出", icon: "cart", iconColor: "#dc3545" },
    { value: "income", label: "収入", icon: "money-bag", iconColor: "#28a745" },
  ];

  function setBatchSelectDisplay(container, item) {
    const trigger = container.querySelector(".custom-select-trigger");
    const hidden = container.querySelector("input[type=hidden]");
    container._value = item.value;
    if (hidden) hidden.value = item.value;
    const iconHtml = item.isWallet
      ? getWalletIcon(item)
      : `<span class="icon-inline" style="color:${item.iconColor || "#64748b"}">${getIconSvg(item.icon || "tag")}</span>`;
    const label = escapeAttr(item.label);
    trigger.innerHTML = `<span class="batch-select-inner"><span class="batch-select-icon">${iconHtml}</span><span class="batch-select-label">${label}</span></span>`;
    trigger.title = item.label;
  }

  function resetBatchSelect(container, placeholder) {
    const trigger = container.querySelector(".custom-select-trigger");
    const hidden = container.querySelector("input[type=hidden]");
    container._value = "";
    if (hidden) hidden.value = "";
    trigger.innerHTML = `<span class="batch-select-placeholder">${placeholder}</span>`;
    trigger.removeAttribute("title");
  }

  function styleBatchSelectPlaceholder(container) {
    const trigger = container.querySelector(".custom-select-trigger .placeholder");
    if (trigger) trigger.className = "batch-select-placeholder";
  }

  function addBatchRow() {
    const tbody = document.getElementById("batch-tbody");
    const expenseCategories = categories.filter(c => (c.categoryType || "expense") === "expense");
    const incomeCategories = categories.filter(c => c.categoryType === "income");

    const row = document.createElement("tr");
    row.innerHTML = `
      <td class="batch-picker-cell batch-col-type"><div class="batch-type-select"></div></td>
      <td class="batch-picker-cell batch-col-category"><div class="batch-cat-select"></div></td>
      <td class="batch-col-item"><input type="text" class="batch-item" maxlength="100" placeholder="品目名"></td>
      <td class="batch-col-amount"><input type="number" class="batch-amount" min="0.01" max="999999999" step="1" placeholder="金額"></td>
      <td class="batch-picker-cell batch-col-wallet"><div class="batch-wal-select"></div></td>
    `;

    const typeContainer = row.querySelector(".batch-type-select");
    const catContainer = row.querySelector(".batch-cat-select");
    const walContainer = row.querySelector(".batch-wal-select");

    CustomSelect.create(typeContainer, {
      items: BATCH_TYPE_ITEMS,
      placeholder: "区分",
      title: "区分を選択",
      compact: true,
      onSelect: (item) => {
        const prevType = typeContainer._value || "expense";
        setBatchSelectDisplay(typeContainer, item);
        if (prevType !== item.value) {
          resetBatchSelect(catContainer, "科目");
        }
      },
    });
    setBatchSelectDisplay(typeContainer, BATCH_TYPE_ITEMS[0]);

    const getCategoryItems = () => {
      const type = typeContainer._value || "expense";
      const cats = type === "income" ? incomeCategories : expenseCategories;
      return cats.map(c => ({
        value: c.categoryId,
        label: c.name,
        icon: c.icon || DEFAULT_ICONS[c.name] || "tag",
        iconColor: c.iconColor || DEFAULT_ICON_COLORS[c.name] || "#64748b",
      }));
    };

    CustomSelect.create(catContainer, {
      items: getCategoryItems(),
      getItems: getCategoryItems,
      placeholder: "科目",
      title: "科目を選択",
      compact: true,
      onSelect: (item) => setBatchSelectDisplay(catContainer, item),
    });
    styleBatchSelectPlaceholder(catContainer);

    CustomSelect.create(walContainer, {
      items: wallets
        .filter(w => (w.name || "").trim())
        .map(w => ({
          value: w.walletId,
          label: w.name,
          icon: w.icon || "wallet",
          iconColor: w.iconColor || "#64748b",
          iconText: w.iconText || w.name?.slice(0, 1),
          isWallet: true,
        })),
      getItems: () => wallets
        .filter(w => (w.name || "").trim())
        .map(w => ({
          value: w.walletId,
          label: w.name,
          icon: w.icon || "wallet",
          iconColor: w.iconColor || "#64748b",
          iconText: w.iconText || w.name?.slice(0, 1),
          isWallet: true,
        })),
      placeholder: "財布",
      title: "財布を選択",
      compact: true,
      onSelect: (item) => setBatchSelectDisplay(walContainer, item),
    });
    styleBatchSelectPlaceholder(walContainer);

    tbody.appendChild(row);
  }

  async function submitBatch() {
    const errorEl = document.getElementById("batch-error");
    errorEl.hidden = true;

    const date = document.getElementById("batch-date").value;
    if (!date) { errorEl.textContent = "日付を入力してください"; errorEl.hidden = false; return; }

    const commonMemo = document.getElementById("batch-memo-common").value.trim();
    const rows = document.querySelectorAll("#batch-tbody tr");
    const entries = [];

    rows.forEach(row => {
      const typeContainer = row.querySelector(".batch-type-select");
      const catContainer = row.querySelector(".batch-cat-select");
      const walContainer = row.querySelector(".batch-wal-select");
      const type = typeContainer?._value || "expense";
      const catValue = catContainer?._value || "";
      const catLabel = catContainer?.querySelector(".custom-select-trigger")?.title || "";
      const amount = parseFloat(row.querySelector(".batch-amount").value);
      const walValue = walContainer?._value || "";
      const walLabel = walContainer?.querySelector(".custom-select-trigger")?.title || "";
      const itemName = row.querySelector(".batch-item").value;

      if (!amount || !walValue) return; // Skip empty rows

      const entry = {
        date,
        entryType: type,
        amount,
        walletId: walValue,
        walletName: walLabel,
        itemName,
        memo: commonMemo,
      };

      if (catValue) {
        entry.categoryId = catValue;
        entry.categoryName = catLabel;
      }

      entries.push(entry);
    });

    if (entries.length === 0) {
      errorEl.textContent = "登録するデータがありません（金額と財布は必須）";
      errorEl.hidden = false;
      return;
    }

    const submitBtn = document.getElementById("batch-submit");
    submitBtn.disabled = true;
    submitBtn.textContent = `登録中（0/${entries.length}）`;

    let successCount = 0;
    let failCount = 0;

    for (const entry of entries) {
      try {
        await Api.post("/entries", entry);
        successCount++;
      } catch {
        failCount++;
      }
      submitBtn.textContent = `登録中（${successCount + failCount}/${entries.length}）`;
    }

    submitBtn.disabled = false;
    submitBtn.textContent = "一括登録";

    if (failCount === 0) {
      showToast(`${successCount}件を登録しました`);
      // Clear rows
      batchInitialized = false;
      initBatchRows();
    } else {
      errorEl.textContent = `${successCount}件成功、${failCount}件失敗`;
      errorEl.hidden = false;
    }

    await loadData();
  }
});
