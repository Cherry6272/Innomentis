/**
 * INNOMENTIS ROBOTICS STORE — SUPABASE AUTHENTICATION & SESSION ENGINE
 * Handles Admin & Customer authentication via Supabase Auth REST API with automatic token refresh.
 */

(function () {
  const SUPABASE_URL = window.SUPABASE_URL || "https://uvkusgoihklwfnlsycoc.supabase.co";
  const SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || "sb_publishable_CYE5g64NUrC8tDSh_N5d0A_7DztoAht";

  const CUSTOMER_SESSION_KEY = "innomentis_customer_session_v1";
  const ADMIN_SESSION_KEY = "innomentis_admin_session_v1";

  window.SUPABASE_URL = SUPABASE_URL;
  window.SUPABASE_ANON_KEY = SUPABASE_ANON_KEY;

  class StoreAuth {
    constructor() {
      this.url = SUPABASE_URL;
      this.anonKey = SUPABASE_ANON_KEY;
    }

    _readSession(storageKey, storage = localStorage) {
      try {
        const raw = storage.getItem(storageKey);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    }

    _writeSession(storageKey, sessionData, storage = localStorage) {
      if (!sessionData) {
        storage.removeItem(storageKey);
        return;
      }
      const expiresIn = Number(sessionData.expires_in) || 3600;
      const normalized = {
        access_token: sessionData.access_token,
        refresh_token: sessionData.refresh_token,
        expires_at: sessionData.expires_at || Math.floor(Date.now() / 1000) + expiresIn,
        user: sessionData.user || null
      };
      storage.setItem(storageKey, JSON.stringify(normalized));
    }

    _isExpiringSoon(session) {
      if (!session || !session.access_token) return true;
      const nowSec = Math.floor(Date.now() / 1000);
      return !session.expires_at || session.expires_at - nowSec < 60;
    }

    async _authRequest(path, { method = "POST", body = null, token = null } = {}) {
      const headers = {
        "apikey": this.anonKey,
        "Content-Type": "application/json"
      };
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      let res;
      try {
        res = await fetch(`${this.url}/auth/v1${path}`, {
          method,
          headers,
          body: body ? JSON.stringify(body) : undefined
        });
      } catch (networkErr) {
        throw new Error(
          `Cannot reach Supabase (${this.url}). Verify your Project URL in js/store-auth.js and js/store-db.js, or check your network.`
        );
      }

      let data = {};
      try {
        data = await res.json();
      } catch (e) {}

      if (!res.ok) {
        let msg = data.error_description || data.msg || data.message || data.error || `Authentication failed (${res.status})`;
        if (String(msg).toLowerCase().includes("rate limit")) {
          msg = "Email rate limit reached temporarily. Please try again in a few minutes, or configure Custom SMTP in Supabase.";
        }
        throw new Error(msg);
      }

      return data;
    }

    async _refreshSession(storageKey, storage) {
      const session = this._readSession(storageKey, storage);
      if (!session || !session.refresh_token) return null;

      try {
        const refreshed = await this._authRequest("/token?grant_type=refresh_token", {
          body: { refresh_token: session.refresh_token }
        });
        this._writeSession(storageKey, refreshed, storage);
        return this._readSession(storageKey, storage);
      } catch (e) {
        storage.removeItem(storageKey);
        return null;
      }
    }

    async _getValidSession(storageKey, storage) {
      const session = this._readSession(storageKey, storage);
      if (!session) return null;

      if (this._isExpiringSoon(session)) {
        return await this._refreshSession(storageKey, storage);
      }
      return session;
    }

    /* ========================================================================
       ADMIN AUTHENTICATION
       ======================================================================== */
    isAdminUser(user) {
      if (!user) return false;
      const appRole = user.app_metadata?.role;
      const userRole = user.user_metadata?.role;
      if (appRole === "admin" || userRole === "admin") return true;

      // Fallback: if Supabase project has no custom role claim yet, allow designated official admin emails
      const email = (user.email || "").toLowerCase();
      const allowedAdmins = ["contact@innomentis.in", "admin@innomentis.in"];
      if (allowedAdmins.includes(email)) return true;

      // Also support explicit window override if configured
      if (Array.isArray(window.INNOMENTIS_ADMIN_EMAILS)) {
        return window.INNOMENTIS_ADMIN_EMAILS.map((e) => e.toLowerCase()).includes(email);
      }

      return false;
    }

    async signInAdmin(email, password) {
      const cleanEmail = (email || "").trim().toLowerCase();
      if (!cleanEmail || !password) {
        throw new Error("Please enter both admin email and password.");
      }

      const data = await this._authRequest("/token?grant_type=password", {
        body: { email: cleanEmail, password }
      });

      const user = data.user || (await this._authRequest("/user", { method: "GET", token: data.access_token }));
      if (!this.isAdminUser(user)) {
        throw new Error("Access denied. This account does not have administrator privileges.");
      }

      this._writeSession(ADMIN_SESSION_KEY, { ...data, user }, sessionStorage);
      return user;
    }

    async getAdminSession() {
      const session = await this._getValidSession(ADMIN_SESSION_KEY, sessionStorage);
      if (!session || !this.isAdminUser(session.user)) {
        sessionStorage.removeItem(ADMIN_SESSION_KEY);
        return null;
      }
      return session;
    }

    async getAdminAccessToken() {
      const session = await this.getAdminSession();
      return session ? session.access_token : null;
    }

    async signOutAdmin() {
      const session = this._readSession(ADMIN_SESSION_KEY, sessionStorage);
      if (session?.access_token) {
        try {
          await this._authRequest("/logout", { token: session.access_token });
        } catch (e) {}
      }
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    }

    /* ========================================================================
       CUSTOMER AUTHENTICATION
       ======================================================================== */
    async signInCustomer(email, password) {
      const cleanEmail = (email || "").trim().toLowerCase();
      if (!cleanEmail || !password) {
        throw new Error("Please enter both email and password.");
      }

      const data = await this._authRequest("/token?grant_type=password", {
        body: { email: cleanEmail, password }
      });
      const user = data.user || (await this._authRequest("/user", { method: "GET", token: data.access_token }));
      this._writeSession(CUSTOMER_SESSION_KEY, { ...data, user }, localStorage);
      window.dispatchEvent(new CustomEvent("innomentis:auth-changed", { detail: { user } }));
      return user;
    }

    async signUpCustomer(email, password, profile = {}) {
      const cleanEmail = (email || "").trim().toLowerCase();
      if (!cleanEmail || !password) {
        throw new Error("Please provide an email address and password.");
      }
      if (password.length < 6) {
        throw new Error("Password must be at least 6 characters long.");
      }

      const data = await this._authRequest("/signup", {
        body: {
          email: cleanEmail,
          password,
          data: {
            full_name: profile.customer_name || "",
            guardian_name: profile.guardian_name || "",
            phone: profile.phone || "",
            school: profile.school || "",
            address: profile.address || "",
            city: profile.city || "",
            state: profile.state || "",
            pincode: profile.pincode || ""
          }
        }
      });

      // If Supabase email confirmation is disabled, access_token is returned immediately
      if (data.access_token) {
        this._writeSession(CUSTOMER_SESSION_KEY, data, localStorage);
        window.dispatchEvent(new CustomEvent("innomentis:auth-changed", { detail: { user: data.user } }));
      }
      return data;
    }

    async updateCustomerProfile(profile = {}) {
      const session = await this.getCustomerSession();
      if (!session?.access_token) return null;

      try {
        const updated = await this._authRequest("/user", {
          method: "PUT",
          token: session.access_token,
          body: { data: profile }
        });
        const user = updated.user || updated;
        this._writeSession(CUSTOMER_SESSION_KEY, { ...session, user }, localStorage);
        window.dispatchEvent(new CustomEvent("innomentis:auth-changed", { detail: { user } }));
        return user;
      } catch (e) {
        console.warn("Profile sync notice:", e);
        return null;
      }
    }

    async sendPasswordReset(email, redirectPath = "/store.html") {
      const cleanEmail = (email || "").trim().toLowerCase();
      if (!cleanEmail) throw new Error("Please enter your registered email address.");
      const baseOrigin =
        window.location.origin && window.location.origin !== "null"
          ? window.location.origin
          : "https://innomentis.in";
      const redirectTo = `${baseOrigin}${redirectPath}`;
      return await this._authRequest(`/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
        body: { email: cleanEmail }
      });
    }

    /**
     * Parse Supabase Auth redirect hash (#access_token=...&type=recovery|signup|magiclink)
     */
    consumeAuthHashFromUrl() {
      const hash = window.location.hash || "";
      if (!hash.includes("access_token=")) return null;

      const params = new URLSearchParams(hash.replace(/^#/, ""));
      const access_token = params.get("access_token");
      const refresh_token = params.get("refresh_token");
      const expires_in = Number(params.get("expires_in")) || 3600;
      const type = params.get("type") || "";

      if (!access_token) return null;

      // Clear sensitive tokens from URL bar
      try {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      } catch (e) {}

      return { access_token, refresh_token, expires_in, type };
    }

    async completePasswordRecovery(accessToken, newPassword, isAdmin = false) {
      if (!accessToken) throw new Error("Recovery session expired. Please request a new password reset link.");
      if (!newPassword || newPassword.length < 6) {
        throw new Error("New password must be at least 6 characters long.");
      }

      const data = await this._authRequest("/user", {
        method: "PUT",
        token: accessToken,
        body: { password: newPassword }
      });
      const user = data.user || data;

      if (isAdmin && this.isAdminUser(user)) {
        this._writeSession(ADMIN_SESSION_KEY, { access_token: accessToken, refresh_token: "", expires_in: 3600, user }, sessionStorage);
      } else {
        this._writeSession(CUSTOMER_SESSION_KEY, { access_token: accessToken, refresh_token: "", expires_in: 3600, user }, localStorage);
        window.dispatchEvent(new CustomEvent("innomentis:auth-changed", { detail: { user } }));
      }
      return user;
    }

    async restoreSessionFromHashToken(hashData) {
      if (!hashData?.access_token) return null;
      const user = await this._authRequest("/user", { method: "GET", token: hashData.access_token });
      this._writeSession(
        CUSTOMER_SESSION_KEY,
        {
          access_token: hashData.access_token,
          refresh_token: hashData.refresh_token || "",
          expires_in: hashData.expires_in,
          user
        },
        localStorage
      );
      window.dispatchEvent(new CustomEvent("innomentis:auth-changed", { detail: { user } }));
      return user;
    }

    async getCustomerSession() {
      return await this._getValidSession(CUSTOMER_SESSION_KEY, localStorage);
    }

    getCustomerSessionSync() {
      return this._readSession(CUSTOMER_SESSION_KEY, localStorage);
    }

    async getCustomerAccessToken() {
      const session = await this.getCustomerSession();
      return session ? session.access_token : null;
    }

    async signOutCustomer() {
      const session = this._readSession(CUSTOMER_SESSION_KEY, localStorage);
      if (session?.access_token) {
        try {
          await this._authRequest("/logout", { token: session.access_token });
        } catch (e) {}
      }
      localStorage.removeItem(CUSTOMER_SESSION_KEY);
      window.dispatchEvent(new CustomEvent("innomentis:auth-changed", { detail: { user: null } }));
    }

    /**
     * Build Supabase REST headers using the best available JWT (admin, customer, or anon JWT).
     * Note: sb_publishable_ keys must be sent in apikey only, not as a Bearer JWT.
     */
    async getRestHeaders({ preferAdmin = false } = {}) {
      let token = null;
      if (preferAdmin) {
        token = await this.getAdminAccessToken();
      }
      if (!token) {
        token = await this.getCustomerAccessToken();
      }

      const headers = {
        "Content-Type": "application/json",
        "apikey": this.anonKey
      };

      const bearerToken = token || (this.anonKey && this.anonKey.split(".").length === 3 ? this.anonKey : null);
      if (bearerToken) {
        headers["Authorization"] = `Bearer ${bearerToken}`;
      }

      return headers;
    }
  }

  window.StoreAuth = new StoreAuth();
})();

