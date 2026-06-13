/**
 * Custom Select Component with icon support.
 * Desktop: dropdown list. Mobile: bottom sheet grid.
 */
const CustomSelect = (() => {
  const isMobile = () => window.matchMedia("(max-width: 640px)").matches;

  /**
   * Initialize a custom select on a container element.
   * @param {HTMLElement} container - Element with data-custom-select attribute
   * @param {Object} options - { items: [{value, label, icon, iconColor}], placeholder, onSelect, onAdd, addLabel }
   */
  function resolveItems(options, container) {
    if (typeof options.getItems === "function") return options.getItems();
    return options.items || container._items || [];
  }

  function create(container, options) {
    const { items = [], placeholder = "選択してください", onSelect, onAdd, addLabel } = options;

    container.innerHTML = "";
    container.className = "custom-select";

    // Store state
    container._items = items;
    container._value = "";
    container._options = options;

    // Trigger button
    const trigger = document.createElement("div");
    trigger.className = "custom-select-trigger";
    trigger.innerHTML = `<span class="placeholder">${placeholder}</span>`;
    trigger.tabIndex = 0;
    trigger.setAttribute("role", "button");
    container.appendChild(trigger);

    const openPicker = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const currentOptions = { ...options, items: resolveItems(options, container) };
      if (isMobile() || options.alwaysSheet) {
        requestAnimationFrame(() => showBottomSheet(container, currentOptions));
      } else {
        showDropdown(container, currentOptions);
      }
    };

    trigger.addEventListener("pointerup", openPicker);

    // Hidden input for form value
    const hiddenInput = document.createElement("input");
    hiddenInput.type = "hidden";
    hiddenInput.name = container.dataset.name || "";
    container.appendChild(hiddenInput);

    return container;
  }

  function setValue(container, value, label, iconHtml) {
    const trigger = container.querySelector(".custom-select-trigger");
    const hidden = container.querySelector("input[type=hidden]");
    container._value = value;
    if (hidden) hidden.value = value;

    if (value && label) {
      trigger.innerHTML = `${iconHtml || ""}${label}`;
      // Re-add the arrow
      const arrow = document.createElement("span");
      arrow.style.cssText = "margin-left:auto; color:var(--color-text-muted); font-size:0.75rem;";
      arrow.textContent = "▾";
      trigger.appendChild(arrow);
    } else {
      trigger.innerHTML = `<span class="placeholder">${container._options?.placeholder || "選択してください"}</span>`;
    }
  }

  function getValue(container) {
    return container?._value || "";
  }

  function showDropdown(container, options) {
    closeAll();
    const { onSelect, onAdd, addLabel } = options;
    const items = resolveItems(options, container);
    const trigger = container.querySelector(".custom-select-trigger");
    const useFixedDropdown = options.dropdownFixed || !!container.closest("#batch-table");

    const dropdown = document.createElement("div");
    dropdown.className = "custom-select-dropdown";
    if (useFixedDropdown) dropdown.classList.add("custom-select-dropdown-fixed");

    items.forEach(item => {
      const opt = document.createElement("div");
      opt.className = "custom-select-option";
      const iconHtml = item.isWallet
        ? getWalletIcon(item)
        : `<span class="icon-inline" style="color:${item.iconColor || '#64748b'}">${getIconSvg(item.icon || 'tag')}</span>`;
      opt.innerHTML = `${iconHtml}<span>${item.label}</span>`;
      opt.addEventListener("click", () => {
        if (!options.compact) {
          setValue(container, item.value, item.label, iconHtml);
        }
        closeAll();
        if (onSelect) onSelect(item);
      });
      dropdown.appendChild(opt);
    });

    if (onAdd && addLabel) {
      const addOpt = document.createElement("div");
      addOpt.className = "custom-select-option add-option";
      addOpt.innerHTML = `<span>＋ ${addLabel}</span>`;
      addOpt.addEventListener("click", () => {
        closeAll();
        if (onAdd) onAdd();
      });
      dropdown.appendChild(addOpt);
    }

    if (useFixedDropdown && trigger) {
      document.body.appendChild(dropdown);
      const rect = trigger.getBoundingClientRect();
      dropdown.style.top = `${rect.bottom + 2}px`;
      dropdown.style.left = `${rect.left}px`;
      dropdown.style.minWidth = `${Math.max(rect.width, 160)}px`;
    } else {
      container.appendChild(dropdown);
    }

    // Close on outside click
    setTimeout(() => {
      document.addEventListener("click", _outsideClickHandler);
    }, 0);
  }

  function showBottomSheet(container, options) {
    const { onSelect, onAdd, addLabel, placeholder, title } = options;
    const items = resolveItems(options, container);
    showGridPicker({
      title: title || placeholder || "選択",
      items,
      onAdd,
      addLabel,
      onSelect: (item) => {
        if (!options.compact) {
          const displayIcon = item.isWallet
            ? getWalletIcon(item)
            : `<span class="icon-inline" style="color:${item.iconColor || '#64748b'}">${getIconSvg(item.icon || 'tag')}</span>`;
          setValue(container, item.value, item.label, displayIcon);
        }
        if (onSelect) onSelect(item);
      },
    });
  }

  function showGridPicker({ title = "選択", items, onSelect, onAdd, addLabel }) {
    closeAll();

    const overlay = document.createElement("div");
    overlay.className = "bottom-sheet-overlay";
    overlay.id = "bottom-sheet-overlay";

    const sheet = document.createElement("div");
    sheet.className = "bottom-sheet";

    const titleEl = document.createElement("div");
    titleEl.className = "bottom-sheet-title";
    titleEl.textContent = title;
    sheet.appendChild(titleEl);

    const grid = document.createElement("div");
    grid.className = "bottom-sheet-grid";

    items.forEach(item => {
      const el = document.createElement("div");
      el.className = "bottom-sheet-item";
      const iconHtml = item.isWallet
        ? `<span class="text-icon" style="background:${item.iconColor || '#64748b'}; width:36px; height:36px; font-size:0.75rem;">${ICONS[item.icon] || ICONS['wallet']}<span class="text-icon-label">${(item.iconText || item.label?.slice(0,1) || '?')}</span></span>`
        : `<span class="icon-large" style="color:${item.iconColor || '#64748b'}">${getIconSvg(item.icon || 'tag')}</span>`;
      el.innerHTML = `<div class="icon-large">${iconHtml}</div><span class="icon-label">${item.label}</span>`;
      const activate = (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeAll();
        if (onSelect) onSelect(item);
      };
      el.addEventListener("pointerup", activate);
      grid.appendChild(el);
    });

    if (onAdd && addLabel) {
      const addEl = document.createElement("div");
      addEl.className = "bottom-sheet-item add-option";
      addEl.innerHTML = `<div class="icon-large">＋</div><span class="icon-label">${addLabel}</span>`;
      addEl.addEventListener("pointerup", (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeAll();
        if (onAdd) onAdd();
      });
      grid.appendChild(addEl);
    }

    sheet.appendChild(grid);
    overlay.appendChild(sheet);
    document.body.appendChild(overlay);

    const openedAt = Date.now();

    overlay.addEventListener("click", (e) => {
      if (e.target !== overlay) return;
      if (Date.now() - openedAt < 450) return;
      closeAll();
    });
  }

  function closeAll() {
    document.querySelectorAll(".custom-select-dropdown").forEach(d => d.remove());
    document.querySelectorAll(".batch-picker").forEach(p => p.remove());
    const overlay = document.getElementById("bottom-sheet-overlay");
    if (overlay) overlay.remove();
    document.removeEventListener("click", _outsideClickHandler);
  }

  function _outsideClickHandler(e) {
    if (e.target.closest(".custom-select") || e.target.closest(".custom-select-dropdown")) {
      return;
    }
    closeAll();
  }

  return { create, setValue, getValue, closeAll, showGridPicker, isMobile };
})();
