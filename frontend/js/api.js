/**
 * API Client Module
 * Handles all HTTP requests to the backend with automatic token management.
 */

const Api = (() => {
  let activeRequests = 0;

  function showApiLoading() {
    activeRequests++;
    let bar = document.getElementById("api-loading-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "api-loading-bar";
      bar.className = "api-loading-bar";
      document.body.appendChild(bar);
    }
    bar.style.display = "block";
    bar.style.animation = "none";
    bar.offsetHeight; // reflow
    bar.style.animation = "apiLoading 2s ease-in-out infinite";
  }

  function hideApiLoading() {
    activeRequests--;
    if (activeRequests <= 0) {
      activeRequests = 0;
      const bar = document.getElementById("api-loading-bar");
      if (bar) {
        bar.style.animation = "apiLoadingDone 0.3s ease forwards";
        setTimeout(() => { bar.style.display = "none"; }, 300);
      }
    }
  }

  const REQUEST_TIMEOUT_MS = 25000;

  function fetchWithTimeout(url, options, timeoutMs = REQUEST_TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
  }

  /**
   * Make an authenticated API request.
   * Automatically retries once on 401 (token refresh).
   */
  async function request(method, path, body = null, queryParams = null) {
    let url = `${CONFIG.API_BASE_URL}${path}`;

    if (queryParams) {
      const params = new URLSearchParams(queryParams);
      url += `?${params}`;
    }

    const idToken = Auth.getIdToken();
    if (!idToken) {
      window.location.href = "/login.html";
      throw new ApiError(401, "UNAUTHORIZED", "認証が必要です");
    }

    showApiLoading();

    const options = {
      method,
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
    };

    if (body && (method === "POST" || method === "PUT")) {
      options.body = JSON.stringify(body);
    }

    try {
      let response = await fetchWithTimeout(url, options);

      // On 401, try refreshing token and retry once
      if (response.status === 401) {
        const refreshed = await Auth.refreshTokens();
        if (!refreshed) {
          window.location.href = "/login.html";
          throw new ApiError(401, "UNAUTHORIZED", "認証が必要です");
        }

        options.headers.Authorization = `Bearer ${Auth.getIdToken()}`;
        response = await fetchWithTimeout(url, options);
      }

      if (response.status === 204) {
        return { success: true };
      }

      const data = await response.json();

      if (!response.ok) {
        throw new ApiError(response.status, data.error || "ERROR", data.message || "エラーが発生しました");
      }

      return data;
    } catch (err) {
      if (err.name === "AbortError") {
        throw new ApiError(408, "TIMEOUT", "通信がタイムアウトしました。再度お試しください。");
      }
      throw err;
    } finally {
      hideApiLoading();
    }
  }
  function get(path, queryParams) { return request("GET", path, null, queryParams); }
  function post(path, body) { return request("POST", path, body); }
  function put(path, body) { return request("PUT", path, body); }
  function del(path) { return request("DELETE", path); }

  return { request, get, post, put, del };
})();

/**
 * Custom API Error class.
 */
class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * Decode JWT payload with proper UTF-8 support.
 */
function decodeJwtPayload(token) {
  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

/**
 * Page navigation loading indicator.
 * Shows a loading bar when navigating between pages.
 */
(function() {
  document.addEventListener("click", (e) => {
    const link = e.target.closest("a[href]");
    if (!link) return;
    const href = link.getAttribute("href");
    if (!href || href.startsWith("#") || href.startsWith("javascript") || link.target === "_blank") return;
    if (link.classList.contains("active")) { e.preventDefault(); return; }

    // Show loading bar immediately
    let bar = document.getElementById("page-loading-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "page-loading-bar";
      bar.className = "page-loading-bar";
      document.body.appendChild(bar);
    }
    bar.style.display = "block";
  });

  function hidePageLoadingBar() {
    const bar = document.getElementById("page-loading-bar");
    if (bar) bar.style.display = "none";
  }

  window.addEventListener("pageshow", hidePageLoadingBar);
  document.addEventListener("DOMContentLoaded", hidePageLoadingBar);

  // Theme selector handler + version display
  document.addEventListener("DOMContentLoaded", () => {
    const selector = document.getElementById("theme-selector");
    if (selector) {
      selector.value = Theme.get();
      selector.addEventListener("change", (e) => {
        Theme.apply(e.target.value);
      });
    }
    // Display version
    const versionEl = document.getElementById("app-version");
    if (versionEl && typeof APP_VERSION !== "undefined") {
      versionEl.textContent = `v${APP_VERSION}`;
    }
  });
})();
