/**
 * SVG Icon Set for Categories and Wallets.
 * Each icon is a 24x24 SVG path string.
 */
const ICONS = {
  // 支出科目
  "fork-knife": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 2v7c0 1.1.9 2 2 2h2a2 2 0 002-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/></svg>`,

  "bottle": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 2h4"/><path d="M10 2v3a1 1 0 01-.2.6L8 8v12a2 2 0 002 2h4a2 2 0 002-2V8l-1.8-2.4A1 1 0 0114 5V2"/></svg>`,

  "train": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="3" width="16" height="16" rx="2"/><path d="M4 11h16"/><path d="M12 3v8"/><path d="M8 19l-2 3"/><path d="M16 19l2 3"/><circle cx="9" cy="15" r="1"/><circle cx="15" cy="15" r="1"/></svg>`,

  "house": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 12l9-9 9 9"/><path d="M5 10v10a1 1 0 001 1h3v-6h6v6h3a1 1 0 001-1V10"/></svg>`,

  "lightbulb": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 00-4 12.7V17h8v-2.3A7 7 0 0012 2z"/></svg>`,

  "smartphone": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg>`,

  "pill": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10.5 1.5l-8 8a4.95 4.95 0 107 7l8-8a4.95 4.95 0 10-7-7z"/><path d="M8.5 8.5l7 7"/></svg>`,

  "clipboard": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="18" rx="2"/><path d="M9 2h6v2a1 1 0 01-1 1h-4a1 1 0 01-1-1V2z"/><path d="M8 10h8"/><path d="M8 14h6"/></svg>`,

  "pencil": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M17 3a2.85 2.85 0 114 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>`,

  "music": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,

  "shirt": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20.38 3.46L16 2H8L3.62 3.46a2 2 0 00-1.34 2.23l.58 3.47a1 1 0 001 .84H6v10h12V10h2.14a1 1 0 001-.84l.58-3.47a2 2 0 00-1.34-2.23z"/><path d="M8 2l4 4 4-4"/></svg>`,

  "paperclip": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/></svg>`,

  // 収入科目
  "money-bag": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2L9 6h6l-3-4z"/><path d="M12 22c5 0 8-3.5 8-8S17 6 12 6 4 10.5 4 14s3 8 8 8z"/><path d="M12 11v6"/><path d="M9.5 13.5h5"/></svg>`,

  "gift": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M3 12v7a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M7.5 8a2.5 2.5 0 010-5C9 3 12 8 12 8"/><path d="M16.5 8a2.5 2.5 0 000-5C15 3 12 8 12 8"/></svg>`,

  // 財布
  "wallet": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M16 12h.01"/><path d="M2 10h20"/></svg>`,

  // 追加汎用アイコン
  "cart": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6"/></svg>`,

  "car": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 17h14v-5l-2-5H7L5 12v5z"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/><path d="M5 12h14"/></svg>`,

  "coffee": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 8h1a4 4 0 010 8h-1"/><path d="M2 8h16v9a4 4 0 01-4 4H6a4 4 0 01-4-4V8z"/><path d="M6 1v3"/><path d="M10 1v3"/><path d="M14 1v3"/></svg>`,

  "heart": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>`,

  "star": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"/></svg>`,

  "tag": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><circle cx="7" cy="7" r="1"/></svg>`,

  "creditcard": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="1" y="4" width="22" height="16" rx="2"/><path d="M1 10h22"/></svg>`,

  "bank": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 22h18"/><path d="M3 10h18"/><path d="M12 2l9 8H3l9-8z"/><path d="M5 10v12"/><path d="M19 10v12"/><path d="M9 10v12"/><path d="M15 10v12"/></svg>`,

  // 追加アイコン（拡張）
  "plane": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.3c.4-.2.6-.6.5-1.1z"/></svg>`,

  "baby": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 00-16 0"/><path d="M9.5 7h.01"/><path d="M14.5 7h.01"/><path d="M9.5 10c.5 1 1.5 1.5 2.5 1.5s2-.5 2.5-1.5"/></svg>`,

  "pet": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="4" r="2"/><circle cx="4.5" cy="9" r="2"/><circle cx="17.5" cy="9" r="2"/><circle cx="7" cy="15" r="2"/><circle cx="15" cy="15" r="2"/><path d="M12 17c1.5 1.5 3 2.5 3 4-1 1-3 .5-3-.5 0 1-2 1.5-3 .5 0-1.5 1.5-2.5 3-4z"/></svg>`,

  "tools": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z"/></svg>`,

  "globe": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/></svg>`,

  "camera": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg>`,

  "gamepad": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 12h4"/><path d="M8 10v4"/><circle cx="17" cy="10" r="1"/><circle cx="15" cy="14" r="1"/></svg>`,

  "umbrella": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M23 12a11.05 11.05 0 00-22 0zm-5 7a3 3 0 01-6 0v-7"/></svg>`,

  "bicycle": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6a1 1 0 100-2 1 1 0 000 2z"/><path d="M12 17.5V14l-3-3 4-3 2 3h3"/></svg>`,

  "flower": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 7.5a4.5 4.5 0 114.5 4.5M12 7.5A4.5 4.5 0 107.5 12M12 7.5V9m-4.5 3a4.5 4.5 0 104.5 4.5M7.5 12H9m7.5 0a4.5 4.5 0 11-4.5 4.5m4.5-4.5H15m-3 4.5V15"/><circle cx="12" cy="12" r="3"/><path d="M12 22v-7.5"/></svg>`,

  "coin": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M12 6v12"/><path d="M15 9.5c-.5-1-1.5-1.5-3-1.5s-3 .5-3 2 1 2 3 2.5 3 1 3 2.5-.5 2-3 2-2.5-.5-3-1.5"/></svg>`,

  "receipt": `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1-2-1z"/><path d="M8 10h8"/><path d="M8 14h4"/></svg>`,
};

/**
 * Default icon assignments for initial categories/wallets.
 */
const DEFAULT_ICONS = {
  "食費": "fork-knife",
  "日用品": "bottle",
  "交通費": "train",
  "住居費": "house",
  "水道光熱費": "lightbulb",
  "通信費": "smartphone",
  "医療費": "pill",
  "保険料": "clipboard",
  "教育費": "pencil",
  "娯楽費": "music",
  "衣服費": "shirt",
  "その他": "paperclip",
  "給与": "money-bag",
  "その他収入": "gift",
  "現金": "wallet",
};

/**
 * Icon color palette (24 distinct colors).
 */
const ICON_COLORS = [
  "#ef4444", // red
  "#f97316", // orange
  "#f59e0b", // amber
  "#eab308", // yellow
  "#84cc16", // lime
  "#22c55e", // green
  "#10b981", // emerald
  "#14b8a6", // teal
  "#06b6d4", // cyan
  "#0ea5e9", // sky
  "#3b82f6", // blue
  "#6366f1", // indigo
  "#8b5cf6", // violet
  "#a855f7", // purple
  "#d946ef", // fuchsia
  "#ec4899", // pink
  "#f43f5e", // rose
  "#78716c", // stone
  "#64748b", // slate
  "#475569", // slate-dark
  "#1e293b", // slate-900
  "#b91c1c", // red-dark
  "#1d4ed8", // blue-dark
  "#047857", // emerald-dark
];

/**
 * Default color assignments for initial categories/wallets (non-repeating).
 */
const DEFAULT_ICON_COLORS = {
  "食費": "#ef4444",
  "日用品": "#f97316",
  "交通費": "#3b82f6",
  "住居費": "#84cc16",
  "水道光熱費": "#f59e0b",
  "通信費": "#06b6d4",
  "医療費": "#22c55e",
  "保険料": "#6366f1",
  "教育費": "#8b5cf6",
  "娯楽費": "#ec4899",
  "衣服費": "#a855f7",
  "その他": "#78716c",
  "給与": "#14b8a6",
  "その他収入": "#d946ef",
  "現金": "#64748b",
};

/**
 * Get SVG HTML for a given icon key.
 */
function getIconSvg(iconKey) {
  return ICONS[iconKey] || ICONS["tag"];
}

/**
 * Get all available icon keys.
 */
function getAllIconKeys() {
  return Object.keys(ICONS);
}

/**
 * Get a text-based icon (colored circle with SVG background + text overlay).
 * Used for wallets.
 */
function getTextIcon(text, color, iconKey) {
  const display = (text || "?").slice(0, 2);
  const bg = color || "#64748b";
  const svg = ICONS[iconKey] || ICONS["wallet"];
  return `<span class="text-icon" style="background:${bg}">${svg}<span class="text-icon-label">${display}</span></span>`;
}

/**
 * Get wallet display icon - SVG background with text overlay.
 */
function getWalletIcon(wallet) {
  const text = wallet.iconText || wallet.name?.slice(0, 1) || "?";
  const color = wallet.iconColor || DEFAULT_ICON_COLORS[wallet.name] || "#64748b";
  const iconKey = wallet.icon || "wallet";
  return getTextIcon(text, color, iconKey);
}

function escapeAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function isMobileView() {
  return window.matchMedia("(max-width: 640px)").matches;
}

function getCategoryIconHtml(category) {
  if (!category) {
    return `<span class="icon-inline" style="color:#64748b">${getIconSvg("tag")}</span>`;
  }
  const color = category.iconColor || DEFAULT_ICON_COLORS[category.name] || "#64748b";
  const icon = category.icon || DEFAULT_ICONS[category.name] || "tag";
  return `<span class="icon-inline" style="color:${color}">${getIconSvg(icon)}</span>`;
}

function getWalletIconHtml(wallet, fallbackName) {
  if (wallet) return getWalletIcon(wallet);
  const label = fallbackName || "?";
  return getWalletIcon({
    name: label,
    icon: "wallet",
    iconColor: "#64748b",
    iconText: label.slice(0, 1),
  });
}

function renderIconCell(iconHtml, label, title) {
  const tip = escapeAttr(title || label);
  if (isMobileView()) {
    return `<span class="icon-cell-inner icon-cell-inner--icon-only" title="${tip}"><span class="icon-cell-icon">${iconHtml}</span></span>`;
  }
  return `<span class="icon-cell-inner" title="${tip}"><span class="icon-cell-icon">${iconHtml}</span><span class="icon-cell-label">${label}</span></span>`;
}

function sortByWalletOrder(items, wallets, idKey = "walletId") {
  const sortMap = {};
  wallets.forEach(w => { sortMap[w.walletId] = w.sortOrder ?? 999; });
  return [...items].sort((a, b) => (sortMap[a[idKey]] ?? 999) - (sortMap[b[idKey]] ?? 999));
}
