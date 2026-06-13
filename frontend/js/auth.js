/**
 * Cognito Authentication Module
 * Handles login (username/password + Google), token management, logout.
 */

const Auth = (() => {
  const STORAGE_KEYS = {
    ID_TOKEN: "kakeibo_id_token",
    ACCESS_TOKEN: "kakeibo_access_token",
    REFRESH_TOKEN: "kakeibo_refresh_token",
  };

  /**
   * Check if user is authenticated (valid ID token exists).
   * Attempts refresh if token is expired.
   */
  async function isAuthenticated() {
    const idToken = localStorage.getItem(STORAGE_KEYS.ID_TOKEN);
    if (!idToken) return false;

    // Decode and check expiration
    const payload = _decodeToken(idToken);
    if (!payload) return false;

    const now = Math.floor(Date.now() / 1000);
    if (payload.exp > now) return true;

    // Token expired - try refresh
    return await refreshTokens();
  }

  /**
   * Login with username and password via Cognito InitiateAuth.
   */
  async function loginWithPassword(username, password) {
    const params = {
      AuthFlow: "USER_PASSWORD_AUTH",
      ClientId: CONFIG.COGNITO_CLIENT_ID,
      AuthParameters: {
        USERNAME: username,
        PASSWORD: password,
      },
    };

    const url = `https://cognito-idp.${CONFIG.COGNITO_REGION}.amazonaws.com/`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-amz-json-1.1",
        "X-Amz-Target": "AWSCognitoIdentityProviderService.InitiateAuth",
      },
      body: JSON.stringify(params),
    });

    const data = await response.json();

    if (!response.ok) {
      const errorType = data.__type || "";
      if (errorType.includes("NotAuthorizedException")) {
        throw new Error("ユーザー名またはパスワードが正しくありません");
      }
      if (errorType.includes("UserNotFoundException")) {
        throw new Error("ユーザー名またはパスワードが正しくありません");
      }
      if (errorType.includes("TooManyRequestsException") || errorType.includes("LimitExceededException")) {
        throw new Error("アカウントが一時的にロックされています。しばらく経ってからお試しください");
      }
      throw new Error(data.message || "認証に失敗しました");
    }

    const result = data.AuthenticationResult;
    _saveTokens(result.IdToken, result.AccessToken, result.RefreshToken);
    return true;
  }

  /**
   * Redirect to Google login via Cognito Hosted UI.
   */
  function loginWithGoogle() {
    const params = new URLSearchParams({
      identity_provider: "Google",
      redirect_uri: `${CONFIG.APP_URL}/callback.html`,
      response_type: "code",
      client_id: CONFIG.COGNITO_CLIENT_ID,
      scope: "openid email profile",
    });
    window.location.href = `${CONFIG.COGNITO_DOMAIN}/oauth2/authorize?${params}`;
  }

  /**
   * Exchange authorization code for tokens (used by callback.html).
   */
  async function exchangeCodeForTokens(code) {
    const params = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: CONFIG.COGNITO_CLIENT_ID,
      code: code,
      redirect_uri: `${CONFIG.APP_URL}/callback.html`,
    });

    const response = await fetch(`${CONFIG.COGNITO_DOMAIN}/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
    });

    if (!response.ok) {
      throw new Error("トークンの取得に失敗しました");
    }

    const data = await response.json();
    _saveTokens(data.id_token, data.access_token, data.refresh_token);
    return true;
  }

  /**
   * Refresh tokens using the refresh token.
   */
  async function refreshTokens() {
    const refreshToken = localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
    if (!refreshToken) return false;

    const params = {
      AuthFlow: "REFRESH_TOKEN_AUTH",
      ClientId: CONFIG.COGNITO_CLIENT_ID,
      AuthParameters: {
        REFRESH_TOKEN: refreshToken,
      },
    };

    try {
      const url = `https://cognito-idp.${CONFIG.COGNITO_REGION}.amazonaws.com/`;
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-amz-json-1.1",
          "X-Amz-Target": "AWSCognitoIdentityProviderService.InitiateAuth",
        },
        body: JSON.stringify(params),
      });

      if (!response.ok) {
        clearTokens();
        return false;
      }

      const data = await response.json();
      const result = data.AuthenticationResult;
      // Refresh token is not returned on refresh - keep existing
      _saveTokens(result.IdToken, result.AccessToken, refreshToken);
      return true;
    } catch {
      clearTokens();
      return false;
    }
  }

  /**
   * Get current ID token for API requests.
   */
  function getIdToken() {
    return localStorage.getItem(STORAGE_KEYS.ID_TOKEN);
  }

  /**
   * Logout - clear tokens and redirect to Cognito logout endpoint.
   */
  function logout() {
    clearTokens();

    // Call Cognito logout to end Google session too
    const params = new URLSearchParams({
      client_id: CONFIG.COGNITO_CLIENT_ID,
      logout_uri: `${CONFIG.APP_URL}/login.html`,
    });
    window.location.href = `${CONFIG.COGNITO_DOMAIN}/logout?${params}`;
  }

  /**
   * Clear all tokens from localStorage.
   */
  function clearTokens() {
    localStorage.removeItem(STORAGE_KEYS.ID_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
  }

  /**
   * Require authentication - redirect to login if not authenticated.
   */
  async function requireAuth() {
    const authenticated = await isAuthenticated();
    if (!authenticated) {
      window.location.href = "/login.html";
      return false;
    }
    return true;
  }

  // --- Private ---

  function _saveTokens(idToken, accessToken, refreshToken) {
    localStorage.setItem(STORAGE_KEYS.ID_TOKEN, idToken);
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
    if (refreshToken) {
      localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
    }
  }

  function _decodeToken(token) {
    try {
      const parts = token.split(".");
      if (parts.length !== 3) return null;
      const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const binary = atob(base64);
      const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
      const payload = JSON.parse(new TextDecoder().decode(bytes));
      return payload;
    } catch {
      return null;
    }
  }

  return {
    isAuthenticated,
    loginWithPassword,
    loginWithGoogle,
    exchangeCodeForTokens,
    refreshTokens,
    getIdToken,
    logout,
    clearTokens,
    requireAuth,
  };
})();
