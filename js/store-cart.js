/**
 * INNOMENTIS ROBOTICS STORE — SHOPPING CART, CUSTOMER AUTH & ORDER TRACKING UI
 * Manages cart state, live catalog price/stock sync, slide-over drawer, and customer sign-in / order tracking modals.
 */

(function () {
  const CART_STORAGE_KEY = "innomentis_cart_v1";
  const MAX_QTY_PER_ITEM = 20;

  const escapeHtml = (str) =>
    String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  class StoreCart {
    constructor() {
      this.items = this.loadCart();
      this.syncWithCatalog();
      this.initCartDrawer();
      this.initAccountAndTrackModals();
      this.updateCartBadges();
      this.updateAccountButtons();
      this.handleAuthRedirectHash();

      window.addEventListener("innomentis:auth-changed", () => this.updateAccountButtons());
    }

    async handleAuthRedirectHash() {
      if (!window.StoreAuth) return;
      const hashData = window.StoreAuth.consumeAuthHashFromUrl();
      if (!hashData) return;

      if (hashData.type === "recovery") {
        this.openRecoveryModal(hashData.access_token);
      } else {
        try {
          await window.StoreAuth.restoreSessionFromHashToken(hashData);
        } catch (e) {
          console.warn("Session restore notice:", e);
        }
      }
    }

    openRecoveryModal(accessToken) {
      const modal = document.getElementById("customer-account-modal");
      const body = document.getElementById("customer-account-body");
      if (!modal || !body) return;

      body.innerHTML = `
        <div class="modal-header-text">
          <div class="eyebrow">Account Recovery</div>
          <h3 id="account-modal-title">Set a New Password</h3>
          <p>Enter a new password for your Innomentis Store account.</p>
        </div>
        <form id="cust-recovery-form" class="lead-form">
          <label>
            <span>New Password (min 6 chars) *</span>
            <input type="password" id="cust-new-password" minlength="6" placeholder="Enter new password" required />
          </label>
          <label>
            <span>Confirm New Password *</span>
            <input type="password" id="cust-confirm-password" minlength="6" placeholder="Re-enter new password" required />
          </label>
          <div id="cust-recovery-msg" style="display:none; font-size:0.85rem;"></div>
          <button type="submit" class="btn primary" style="width:100%;">Update Password &amp; Sign In →</button>
        </form>
      `;

      modal.classList.add("is-visible");
      modal.setAttribute("aria-hidden", "false");
      document.body.classList.add("modal-open");

      document.getElementById("cust-recovery-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const p1 = document.getElementById("cust-new-password")?.value || "";
        const p2 = document.getElementById("cust-confirm-password")?.value || "";
        const msgEl = document.getElementById("cust-recovery-msg");
        const btn = e.target.querySelector("button[type='submit']");

        if (p1 !== p2) {
          msgEl.style.display = "block";
          msgEl.style.color = "#b91c1c";
          msgEl.textContent = "Passwords do not match.";
          return;
        }

        if (btn) {
          btn.disabled = true;
          btn.textContent = "Updating Password...";
        }

        try {
          await window.StoreAuth.completePasswordRecovery(accessToken, p1, false);
          this.renderAccountModal("account");
        } catch (err) {
          msgEl.style.display = "block";
          msgEl.style.color = "#b91c1c";
          msgEl.textContent = err.message;
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Update Password & Sign In →";
          }
        }
      });
    }

    loadCart() {
      try {
        const raw = localStorage.getItem(CART_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        return [];
      }
    }

    syncWithCatalog() {
      if (!window.StoreDB || this.items.length === 0) return;
      let changed = false;
      this.items = this.items
        .map((item) => {
          const live = window.StoreDB.getProductById(item.product_id);
          if (!live) {
            changed = true;
            return null;
          }
          const qty = Math.max(1, Math.min(MAX_QTY_PER_ITEM, parseInt(item.quantity, 10) || 1));
          if (live.price !== item.price || live.name !== item.product_name || qty !== item.quantity) {
            changed = true;
          }
          return {
            product_id: live.id,
            product_name: live.name,
            sku: live.sku,
            price: Number(live.price),
            image: live.image,
            category: live.category,
            availability: live.availability,
            quantity: qty
          };
        })
        .filter(Boolean);

      if (changed) {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(this.items));
      }
    }

    saveCart() {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(this.items));
      this.updateCartBadges();
      this.renderCartDrawer();
    }

    addItem(productId, quantity = 1) {
      const product = window.StoreDB.getProductById(productId);
      if (!product) return false;

      if (product.availability === "Out of Stock") {
        alert("Sorry, this item is currently Out of Stock.");
        return false;
      }

      const qtyToAdd = Math.max(1, parseInt(quantity, 10) || 1);
      const existingIndex = this.items.findIndex((item) => item.product_id === productId);

      if (existingIndex !== -1) {
        this.items[existingIndex].quantity = Math.min(
          MAX_QTY_PER_ITEM,
          this.items[existingIndex].quantity + qtyToAdd
        );
        this.items[existingIndex].price = Number(product.price);
        this.items[existingIndex].availability = product.availability;
      } else {
        this.items.push({
          product_id: product.id,
          product_name: product.name,
          sku: product.sku,
          price: Number(product.price),
          image: product.image,
          category: product.category,
          availability: product.availability,
          quantity: Math.min(MAX_QTY_PER_ITEM, qtyToAdd)
        });
      }

      this.saveCart();
      this.openCartDrawer();
      if (window.StoreDB?.trackStoreEvent) {
        window.StoreDB.trackStoreEvent("add_to_cart", {
          product_id: product.id,
          product_name: product.name
        });
      }
      return true;
    }

    removeItem(productId) {
      this.items = this.items.filter((item) => item.product_id !== productId);
      this.saveCart();
    }

    updateQuantity(productId, newQty) {
      if (newQty <= 0) {
        this.removeItem(productId);
        return;
      }
      const item = this.items.find((i) => i.product_id === productId);
      if (item) {
        item.quantity = Math.min(MAX_QTY_PER_ITEM, newQty);
        this.saveCart();
      }
    }

    clearCart() {
      this.items = [];
      this.saveCart();
    }

    getSubtotal() {
      return this.items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
    }

    getItemCount() {
      return this.items.reduce((sum, item) => sum + item.quantity, 0);
    }

    getItems() {
      this.syncWithCatalog();
      return this.items;
    }

    updateCartBadges() {
      const count = this.getItemCount();
      document.querySelectorAll(".cart-count-badge").forEach((el) => {
        el.textContent = count;
        el.style.display = count > 0 ? "inline-flex" : "none";
      });
    }

    updateAccountButtons() {
      const session = window.StoreAuth ? window.StoreAuth.getCustomerSessionSync() : null;
      const label = session?.user?.user_metadata?.full_name
        ? session.user.user_metadata.full_name.split(" ")[0]
        : session?.user?.email?.split("@")[0];

      document.querySelectorAll("[data-customer-auth-btn]").forEach((btn) => {
        btn.textContent = label ? `👤 ${label}` : "👤 Sign In / Orders";
      });
    }

    initCartDrawer() {
      if (document.getElementById("cart-drawer")) return;

      const drawerHtml = `
        <div id="cart-drawer" class="cart-drawer-overlay" aria-hidden="true">
          <div class="cart-drawer-backdrop" data-close-cart></div>
          <div class="cart-drawer-content" role="dialog" aria-modal="true" aria-label="Shopping Cart">
            <div class="cart-drawer-header">
              <div class="cart-header-title">
                <span class="cart-icon">🛒</span>
                <h3>Your Robotics Cart</h3>
                <span class="cart-count-tag"><span class="cart-count-badge">0</span> items</span>
              </div>
              <button type="button" class="cart-close-btn" data-close-cart aria-label="Close Cart">&times;</button>
            </div>

            <div class="cart-drawer-body" id="cart-items-container"></div>

            <div class="cart-drawer-footer">
              <div class="cart-subtotal-row">
                <span>Subtotal:</span>
                <span class="cart-subtotal-amount" id="cart-subtotal-val">₹0</span>
              </div>
              <p class="cart-shipping-note">🚚 Free Pan-India Delivery | Direct UPI Verification</p>
              <div class="cart-footer-actions">
                <a href="checkout.html" class="btn primary btn-checkout" id="cart-checkout-btn">
                  Proceed to Checkout →
                </a>
                <button type="button" class="btn secondary" data-close-cart>
                  Continue Shopping
                </button>
              </div>
            </div>
          </div>
        </div>
      `;

      document.body.insertAdjacentHTML("beforeend", drawerHtml);

      document.querySelectorAll("[data-close-cart]").forEach((el) => {
        el.addEventListener("click", () => this.closeCartDrawer());
      });

      this.renderCartDrawer();
    }

    initAccountAndTrackModals() {
      if (document.getElementById("customer-account-modal")) return;

      const modalHtml = `
        <div class="lead-modal" id="customer-account-modal" aria-hidden="true">
          <div class="lead-modal__overlay" data-close-account></div>
          <div class="lead-modal__content" role="dialog" aria-modal="true" aria-labelledby="account-modal-title" style="max-width: 560px;">
            <button class="lead-modal__close" type="button" data-close-account aria-label="Close">&times;</button>
            <div id="customer-account-body"></div>
          </div>
        </div>
      `;
      document.body.insertAdjacentHTML("beforeend", modalHtml);

      document.querySelectorAll("[data-close-account]").forEach((el) => {
        el.addEventListener("click", () => this.closeAccountModal());
      });
    }

    openAccountModal(initialTab = "account") {
      const modal = document.getElementById("customer-account-modal");
      if (!modal) return;
      this.renderAccountModal(initialTab);
      modal.classList.add("is-visible");
      modal.setAttribute("aria-hidden", "false");
      document.body.classList.add("modal-open");
    }

    closeAccountModal() {
      const modal = document.getElementById("customer-account-modal");
      if (!modal) return;
      modal.classList.remove("is-visible");
      modal.setAttribute("aria-hidden", "true");
      document.body.classList.remove("modal-open");
    }

    async renderAccountModal(activeTab = "account") {
      const body = document.getElementById("customer-account-body");
      if (!body) return;

      const session = window.StoreAuth ? await window.StoreAuth.getCustomerSession() : null;

      if (session?.user) {
        const user = session.user;
        const orders = await window.StoreDB.fetchMyOrdersFromSupabase(user.email);
        const ordersHtml =
          orders.length > 0
            ? orders
                .slice(0, 10)
                .map(
                  (o) => `
                <div style="display:flex; justify-content:space-between; align-items:center; padding: 0.75rem; border: 1px solid var(--bg-subtle); border-radius: var(--radius-sm); margin-bottom: 0.5rem;">
                  <div>
                    <strong>#${escapeHtml(o.order_id)}</strong>
                    <div style="font-size: 0.8rem; color: var(--text-muted);">${new Date(o.created_at).toLocaleDateString("en-IN")} • ₹${Number(o.total_amount).toLocaleString("en-IN")}</div>
                    <div style="font-size: 0.8rem; font-weight: 600; color: var(--blue);">${escapeHtml(o.order_status || o.payment_status)}</div>
                  </div>
                  <a href="order-confirmation.html?id=${encodeURIComponent(o.order_id)}" class="btn small secondary">View</a>
                </div>
              `
                )
                .join("")
            : `<p style="color: var(--text-muted); font-size: 0.9rem;">No orders found for ${escapeHtml(user.email)} yet.</p>`;

        body.innerHTML = `
          <div class="modal-header-text">
            <div class="eyebrow">Signed In</div>
            <h3 id="account-modal-title">${escapeHtml(user.user_metadata?.full_name || user.email)}</h3>
            <p>${escapeHtml(user.email)}</p>
          </div>
          <div style="max-height: 260px; overflow-y: auto; margin-bottom: 1rem;">
            <h4 style="margin-bottom: 0.6rem;">My Orders</h4>
            ${ordersHtml}
          </div>
          <div style="display:flex; gap:0.75rem; flex-wrap:wrap;">
            <a href="order-confirmation.html" class="btn secondary">All My Orders</a>
            <button type="button" id="customer-signout-btn" class="btn danger" style="margin-left:auto;">Sign Out</button>
          </div>
        `;

        document.getElementById("customer-signout-btn")?.addEventListener("click", async () => {
          await window.StoreAuth.signOutCustomer();
          this.renderAccountModal("account");
        });
        return;
      }

      const initialView = activeTab === "signup" ? "signup" : activeTab === "forgot" ? "forgot" : "signin";

      body.innerHTML = `
        <div class="modal-header-text">
          <div class="eyebrow">Customer Account Required</div>
          <h3 id="account-modal-title">Sign In or Create Account</h3>
          <p>Sign in to place orders, track live delivery status, and view your order receipts.</p>
        </div>

        <div style="display:flex; gap:0.5rem; margin-bottom: 1rem; flex-wrap:wrap;">
          <button type="button" class="btn small ${initialView === "signin" ? "primary" : "secondary"}" id="tab-btn-signin">Sign In</button>
          <button type="button" class="btn small ${initialView === "signup" ? "primary" : "secondary"}" id="tab-btn-signup">Create Account</button>
          <button type="button" class="btn small ${initialView === "forgot" ? "primary" : "secondary"}" id="tab-btn-forgot" style="margin-left:auto;">Forgot Password?</button>
        </div>

        <form id="customer-signin-form" class="lead-form" style="display:${initialView === "signin" ? "block" : "none"};">
          <label>
            <span>Email Address *</span>
            <input type="email" id="cust-signin-email" placeholder="name@example.com" required />
          </label>
          <label>
            <span>Password *</span>
            <input type="password" id="cust-signin-password" placeholder="Enter your password" required />
          </label>
          <div id="cust-auth-msg" style="display:none; margin-bottom:0.75rem; font-size:0.85rem;"></div>
          <button type="submit" class="btn primary" style="width:100%;">Sign In →</button>
          <div style="text-align:right; margin-top:0.5rem;">
            <a href="#" id="cust-forgot-link" style="font-size:0.85rem; font-weight:600;">Forgot your password? Reset it here</a>
          </div>
        </form>

        <form id="customer-signup-form" class="lead-form" style="display:${initialView === "signup" ? "block" : "none"};">
          <label>
            <span>Full Name *</span>
            <input type="text" id="cust-signup-name" placeholder="Student or Parent Name" required />
          </label>
          <label>
            <span>Mobile / WhatsApp Number *</span>
            <input type="tel" id="cust-signup-phone" placeholder="10-digit mobile number" required />
          </label>
          <label>
            <span>Email Address *</span>
            <input type="email" id="cust-signup-email" placeholder="name@example.com" required />
          </label>
          <label>
            <span>Create Password (min 6 chars) *</span>
            <input type="password" id="cust-signup-password" placeholder="Create password" minlength="6" required />
          </label>
          <div id="cust-signup-msg" style="display:none; margin-bottom:0.75rem; font-size:0.85rem;"></div>
          <button type="submit" class="btn primary" style="width:100%;">Create Account →</button>
        </form>

        <form id="customer-forgot-form" class="lead-form" style="display:${initialView === "forgot" ? "block" : "none"};">
          <label>
            <span>Registered Email Address *</span>
            <input type="email" id="cust-forgot-email" placeholder="name@example.com" required />
          </label>
          <div id="cust-forgot-msg" style="display:none; margin-bottom:0.75rem; font-size:0.85rem;"></div>
          <button type="submit" class="btn primary" style="width:100%;">Send Password Reset Link →</button>
        </form>
      `;

      const signinForm = document.getElementById("customer-signin-form");
      const signupForm = document.getElementById("customer-signup-form");
      const forgotForm = document.getElementById("customer-forgot-form");
      const btnSignin = document.getElementById("tab-btn-signin");
      const btnSignup = document.getElementById("tab-btn-signup");
      const btnForgot = document.getElementById("tab-btn-forgot");

      const switchAuthTab = (tab) => {
        signinForm.style.display = tab === "signin" ? "block" : "none";
        signupForm.style.display = tab === "signup" ? "block" : "none";
        forgotForm.style.display = tab === "forgot" ? "block" : "none";
        [
          [btnSignin, "signin"],
          [btnSignup, "signup"],
          [btnForgot, "forgot"]
        ].forEach(([b, name]) => {
          if (!b) return;
          b.classList.toggle("primary", tab === name);
          b.classList.toggle("secondary", tab !== name);
        });
      };

      btnSignin?.addEventListener("click", () => switchAuthTab("signin"));
      btnSignup?.addEventListener("click", () => switchAuthTab("signup"));
      btnForgot?.addEventListener("click", () => switchAuthTab("forgot"));

      signinForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const msgEl = document.getElementById("cust-auth-msg");
        const btn = signinForm.querySelector("button[type='submit']");
        if (btn) {
          btn.disabled = true;
          btn.textContent = "Signing in...";
        }
        try {
          await window.StoreAuth.signInCustomer(
            document.getElementById("cust-signin-email")?.value,
            document.getElementById("cust-signin-password")?.value
          );
          this.renderAccountModal("account");
        } catch (err) {
          msgEl.style.display = "block";
          msgEl.style.color = "#b91c1c";
          msgEl.textContent = err.message;
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Sign In →";
          }
        }
      });

      document.getElementById("cust-forgot-link")?.addEventListener("click", (e) => {
        e.preventDefault();
        const typedEmail = document.getElementById("cust-signin-email")?.value.trim();
        if (typedEmail) {
          const forgotEmailInput = document.getElementById("cust-forgot-email");
          if (forgotEmailInput) forgotEmailInput.value = typedEmail;
        }
        switchAuthTab("forgot");
      });

      forgotForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("cust-forgot-email")?.value.trim();
        const msgEl = document.getElementById("cust-forgot-msg");
        const btn = forgotForm.querySelector("button[type='submit']");
        if (btn) {
          btn.disabled = true;
          btn.textContent = "Sending Reset Link...";
        }
        try {
          await window.StoreAuth.sendPasswordReset(email, "/store.html");
          msgEl.style.display = "block";
          msgEl.style.color = "#15803d";
          msgEl.textContent = `Password reset link sent to ${email}. Check your inbox (and Spam folder) and click the link to set a new password.`;
        } catch (err) {
          msgEl.style.display = "block";
          msgEl.style.color = "#b91c1c";
          msgEl.textContent = err.message;
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Send Password Reset Link →";
          }
        }
      });

      signupForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const msgEl = document.getElementById("cust-signup-msg");
        const btn = signupForm.querySelector("button[type='submit']");
        if (btn) {
          btn.disabled = true;
          btn.textContent = "Creating Account...";
        }
        try {
          const res = await window.StoreAuth.signUpCustomer(
            document.getElementById("cust-signup-email")?.value,
            document.getElementById("cust-signup-password")?.value,
            {
              customer_name: document.getElementById("cust-signup-name")?.value,
              phone: document.getElementById("cust-signup-phone")?.value
            }
          );
          if (res.access_token) {
            this.renderAccountModal("account");
          } else {
            msgEl.style.display = "block";
            msgEl.style.color = "#15803d";
            msgEl.textContent = "Account created! Please check your email to verify your address, then sign in.";
          }
        } catch (err) {
          msgEl.style.display = "block";
          msgEl.style.color = "#b91c1c";
          msgEl.textContent = err.message;
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Create Account →";
          }
        }
      });
    }

    openCartDrawer() {
      this.syncWithCatalog();
      this.renderCartDrawer();
      const drawer = document.getElementById("cart-drawer");
      if (drawer) {
        drawer.classList.add("is-visible");
        drawer.setAttribute("aria-hidden", "false");
        document.body.classList.add("modal-open");
      }
    }

    closeCartDrawer() {
      const drawer = document.getElementById("cart-drawer");
      if (drawer) {
        drawer.classList.remove("is-visible");
        drawer.setAttribute("aria-hidden", "true");
        document.body.classList.remove("modal-open");
      }
    }

    renderCartDrawer() {
      const container = document.getElementById("cart-items-container");
      const subtotalEl = document.getElementById("cart-subtotal-val");
      const checkoutBtn = document.getElementById("cart-checkout-btn");
      if (!container) return;

      const subtotal = this.getSubtotal();
      if (subtotalEl) subtotalEl.textContent = `₹${subtotal.toLocaleString("en-IN")}`;

      if (this.items.length === 0) {
        container.innerHTML = `
          <div class="cart-empty-state">
            <div class="empty-icon">🤖</div>
            <h4>Your cart is empty</h4>
            <p>Explore our robotics kits, sensors, and electronic components to start building!</p>
            <a href="store.html" class="btn primary" data-close-cart style="margin-top: 1rem;">Explore Products</a>
          </div>
        `;
        if (checkoutBtn) checkoutBtn.classList.add("disabled");
      } else {
        if (checkoutBtn) checkoutBtn.classList.remove("disabled");
        container.innerHTML = this.items
          .map(
            (item) => `
            <div class="cart-item-card" data-id="${escapeHtml(item.product_id)}">
              <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.product_name)}" class="cart-item-img" />
              <div class="cart-item-details">
                <div class="cart-item-category">${escapeHtml(item.category)}</div>
                <h4 class="cart-item-title">${escapeHtml(item.product_name)}</h4>
                <div class="cart-item-price">₹${Number(item.price).toLocaleString("en-IN")}</div>
                ${item.availability === "Out of Stock" ? `<div style="color:#dc2626; font-size:0.75rem; font-weight:700;">Out of Stock — remove to checkout</div>` : ""}
                <div class="cart-qty-controls">
                  <button type="button" class="btn-qty" onclick="window.StoreCart.updateQuantity('${escapeHtml(item.product_id)}', ${item.quantity - 1})">-</button>
                  <span class="qty-num">${item.quantity}</span>
                  <button type="button" class="btn-qty" onclick="window.StoreCart.updateQuantity('${escapeHtml(item.product_id)}', ${item.quantity + 1})">+</button>
                </div>
              </div>
              <button type="button" class="cart-remove-btn" onclick="window.StoreCart.removeItem('${escapeHtml(item.product_id)}')" title="Remove item">&times;</button>
            </div>
          `
          )
          .join("");
      }
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    window.StoreCart = new StoreCart();
  });
})();
