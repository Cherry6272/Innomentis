/**
 * INNOMENTIS ROBOTICS STORE — ADMIN DASHBOARD & VERIFICATION LOGIC
 * Authenticated via Supabase Auth (JWT), managing live orders, UPI verification,
 * shipping tracking, live catalog inventory/pricing, and CSV export.
 */

(function () {
  class StoreAdmin {
    constructor() {
      this.realtimeChannel = null;
      this.pollingTimer = null;
      this.liveEvents = [];
      this.init();
    }

    async init() {
      if (!document.getElementById("admin-dashboard-app")) return;
      this.bindEvents();
      const handledRecovery = await this.handleAdminRecoveryHash();
      if (!handledRecovery) {
        this.checkAuth();
      }
    }

    async handleAdminRecoveryHash() {
      if (!window.StoreAuth) return false;
      const hashData = window.StoreAuth.consumeAuthHashFromUrl();
      if (!hashData || hashData.type !== "recovery") return false;

      const card = document.querySelector(".admin-login-card");
      const authOverlay = document.getElementById("admin-login-overlay");
      const mainContent = document.getElementById("admin-main-content");
      if (!card || !authOverlay) return false;

      if (mainContent) mainContent.style.display = "none";
      authOverlay.style.display = "flex";
      card.innerHTML = `
        <div class="login-brand">
          <img src="images/in_logo.png" alt="Innomentis Logo" width="160" />
          <h3>Set New Admin Password</h3>
          <p>Enter a new password for your administrator account.</p>
        </div>
        <form id="admin-recovery-form">
          <label>
            <span>New Password (min 6 chars) *</span>
            <input type="password" id="admin_new_password" minlength="6" required />
          </label>
          <label style="margin-top:0.75rem; display:block;">
            <span>Confirm New Password *</span>
            <input type="password" id="admin_confirm_password" minlength="6" required />
          </label>
          <div id="admin-recovery-err" class="login-error" style="display:none;"></div>
          <button type="submit" class="btn primary" style="width:100%; margin-top:1rem;">Update Password &amp; Sign In →</button>
        </form>
      `;

      document.getElementById("admin-recovery-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const p1 = document.getElementById("admin_new_password")?.value || "";
        const p2 = document.getElementById("admin_confirm_password")?.value || "";
        const errEl = document.getElementById("admin-recovery-err");
        if (p1 !== p2) {
          errEl.textContent = "Passwords do not match.";
          errEl.style.display = "block";
          return;
        }
        try {
          await window.StoreAuth.completePasswordRecovery(hashData.access_token, p1, true);
          window.location.reload();
        } catch (err) {
          errEl.textContent = err.message;
          errEl.style.display = "block";
        }
      });
      return true;
    }

    async checkAuth() {
      const authOverlay = document.getElementById("admin-login-overlay");
      const mainContent = document.getElementById("admin-main-content");
      const emailDisplay = document.getElementById("admin-user-email");

      const session = window.StoreAuth ? await window.StoreAuth.getAdminSession() : null;

      if (session?.user) {
        if (authOverlay) authOverlay.style.display = "none";
        if (mainContent) mainContent.style.display = "block";
        if (emailDisplay) emailDisplay.textContent = session.user.email || "Admin";
        await this.renderDashboard();
        this.startRealtimeUpdates(session);
      } else {
        this.stopRealtimeUpdates();
        if (authOverlay) authOverlay.style.display = "flex";
        if (mainContent) mainContent.style.display = "none";
      }
    }

    async logout() {
      if (window.StoreAuth) {
        await window.StoreAuth.signOutAdmin();
      }
      await this.checkAuth();
    }

    bindEvents() {
      const loginForm = document.getElementById("admin-login-form");
      if (loginForm) {
        loginForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          const email = document.getElementById("admin_email")?.value.trim();
          const password = document.getElementById("admin_password")?.value;
          const errorEl = document.getElementById("login-error-msg");
          const successEl = document.getElementById("login-success-msg");
          const submitBtn = document.getElementById("admin-login-submit-btn");

          if (errorEl) errorEl.style.display = "none";
          if (successEl) successEl.style.display = "none";
          if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = "Signing in...";
          }

          try {
            await window.StoreAuth.signInAdmin(email, password);
            await this.checkAuth();
          } catch (err) {
            if (errorEl) {
              errorEl.textContent = err.message || "Invalid administrator credentials.";
              errorEl.style.display = "block";
            }
          } finally {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = "Sign In to Admin Dashboard →";
            }
          }
        });
      }

      const forgotBtn = document.getElementById("admin-forgot-password");
      forgotBtn?.addEventListener("click", async (e) => {
        e.preventDefault();
        const email = document.getElementById("admin_email")?.value.trim();
        const errorEl = document.getElementById("login-error-msg");
        const successEl = document.getElementById("login-success-msg");
        if (errorEl) errorEl.style.display = "none";
        if (successEl) successEl.style.display = "none";

        forgotBtn.disabled = true;
        forgotBtn.textContent = "Sending reset link...";

        try {
          await window.StoreAuth.sendPasswordReset(email, "/admin.html");
          if (successEl) {
            successEl.textContent = `Password reset instructions sent to ${email}. Check Zoho Webmail (and Spam) and click the link.`;
            successEl.style.display = "block";
          }
        } catch (err) {
          if (errorEl) {
            errorEl.textContent = err.message || "Could not send reset email.";
            errorEl.style.display = "block";
          }
        } finally {
          forgotBtn.disabled = false;
          forgotBtn.textContent = "Forgot password?";
        }
      });

      document.getElementById("admin-logout-btn")?.addEventListener("click", () => this.logout());
      document.getElementById("admin-refresh-btn")?.addEventListener("click", () => this.renderDashboard());
      document.getElementById("admin-export-csv-btn")?.addEventListener("click", () => this.exportOrdersCsv());

      const searchInput = document.getElementById("admin-order-search");
      const statusFilter = document.getElementById("admin-status-filter");
      if (searchInput) searchInput.addEventListener("input", () => this.renderOrdersTable());
      if (statusFilter) statusFilter.addEventListener("change", () => this.renderOrdersTable());

      document.querySelectorAll(".admin-tab-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          document.querySelectorAll(".admin-tab-btn").forEach((b) => b.classList.remove("active"));
          document.querySelectorAll(".admin-tab-content").forEach((c) => c.classList.remove("active"));

          btn.classList.add("active");
          const targetId = btn.getAttribute("data-tab");
          document.getElementById(targetId)?.classList.add("active");

          if (targetId === "tab-analytics") this.renderAnalytics();
          if (targetId === "tab-settings") this.renderSettingsForm();
          if (targetId === "tab-inventory") this.renderInventoryTable();
          if (targetId === "tab-emails") this.renderEmailLogsTable();
        });
      });

      const settingsForm = document.getElementById("admin-settings-form");
      if (settingsForm) {
        settingsForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          const upiId = document.getElementById("setting_upi_id")?.value.trim();
          const upiName = document.getElementById("setting_upi_name")?.value.trim();

          try {
            await window.StoreDB.saveSettings({ upi_id: upiId, upi_name: upiName });
            alert("✓ Store settings saved and synced to Supabase!");
          } catch (err) {
            alert(err.message || "Failed to save store settings.");
          }
        });
      }
    }

    async renderDashboard() {
      const [orders, , , events] = await Promise.all([
        window.StoreDB.fetchLiveOrdersFromSupabase(),
        window.StoreDB.fetchLiveCatalogFromSupabase(),
        window.StoreDB.fetchLiveSettingsFromSupabase(),
        window.StoreDB.fetchLiveEventsFromSupabase(30)
      ]);
      this.liveEvents = Array.isArray(events) ? events : [];
      this.renderStats();
      this.renderOrdersTable();
      this.renderAnalytics();
    }

    setRealtimeBadge(text, badgeClass = "badge-info") {
      const badge = document.getElementById("admin-realtime-badge");
      if (!badge) return;
      badge.className = `status-badge ${badgeClass}`;
      badge.textContent = text;
    }

    showLiveToast(message) {
      let toast = document.getElementById("admin-live-toast");
      if (!toast) {
        toast = document.createElement("div");
        toast.id = "admin-live-toast";
        toast.style.cssText =
          "position:fixed; bottom:24px; right:24px; z-index:9999; background:#02375a; color:#fff; padding:0.9rem 1.25rem; border-radius:10px; box-shadow:0 10px 30px rgba(0,0,0,0.25); font-weight:600; font-size:0.9rem; border-left:4px solid #f7c918;";
        document.body.appendChild(toast);
      }
      toast.textContent = message;
      toast.style.display = "block";
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        toast.style.display = "none";
      }, 5000);
    }

    startRealtimeUpdates(session) {
      this.stopRealtimeUpdates();

      // Resilient background sync every 15s while tab is visible
      this.pollingTimer = setInterval(() => {
        if (document.visibilityState === "visible") {
          this.renderDashboard();
        }
      }, 15000);

      // Primary: Supabase Realtime WebSocket subscription for instant updates
      if (window.supabase?.createClient && window.SUPABASE_URL && window.SUPABASE_ANON_KEY) {
        try {
          const client = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY, {
            auth: { persistSession: false, autoRefreshToken: false }
          });
          if (session?.access_token) {
            client.realtime.setAuth(session.access_token);
          }

          this.realtimeChannel = client
            .channel("admin-live-analytics")
            .on(
              "postgres_changes",
              { event: "*", schema: "public", table: "orders" },
              async (payload) => {
                await this.renderDashboard();
                if (payload.eventType === "INSERT" && payload.new?.order_id) {
                  this.showLiveToast(
                    `🛒 New Order #${payload.new.order_id} (₹${Number(payload.new.total_amount || 0).toLocaleString("en-IN")})`
                  );
                }
              }
            )
            .on(
              "postgres_changes",
              { event: "INSERT", schema: "public", table: "store_events" },
              (payload) => {
                if (payload.new) {
                  this.liveEvents.unshift(payload.new);
                  this.renderAnalytics();
                }
              }
            )
            .subscribe((status) => {
              if (status === "SUBSCRIBED") {
                this.setRealtimeBadge("● Realtime Live", "badge-success");
              } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                this.setRealtimeBadge("● Live Sync (15s)", "badge-warning");
              }
            });
        } catch (err) {
          console.warn("Realtime setup fallback to polling:", err);
          this.setRealtimeBadge("● Live Sync (15s)", "badge-info");
        }
      } else {
        this.setRealtimeBadge("● Live Sync (15s)", "badge-info");
      }
    }

    stopRealtimeUpdates() {
      if (this.pollingTimer) {
        clearInterval(this.pollingTimer);
        this.pollingTimer = null;
      }
      if (this.realtimeChannel) {
        try {
          this.realtimeChannel.unsubscribe();
        } catch (e) {}
        this.realtimeChannel = null;
      }
    }

    renderAnalytics() {
      const orders = window.StoreDB.getAllOrders();
      const todayStr = new Date().toLocaleDateString("en-CA");

      const isConfirmedOrHigher = (o) =>
        o.payment_status === "Payment Verified" ||
        ["Order Confirmed", "Processing", "Shipped", "Delivered"].includes(o.order_status);

      const nonRejectedOrders = orders.filter(
        (o) => o.payment_status !== "Rejected" && o.order_status !== "Payment Rejected"
      );

      const todayOrders = nonRejectedOrders.filter(
        (o) => o.created_at && new Date(o.created_at).toLocaleDateString("en-CA") === todayStr
      );
      const todayRevenue = todayOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);

      const pendingOrders = orders.filter((o) => o.payment_status === "Payment Verification Pending");
      const pendingValue = pendingOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);

      const verifiedOrders = orders.filter(isConfirmedOrHigher);
      const verifiedRevenue = verifiedOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
      const aov = nonRejectedOrders.length
        ? Math.round(nonRejectedOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0) / nonRejectedOrders.length)
        : 0;

      const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
      };
      setText("analytics-today-orders", todayOrders.length);
      setText("analytics-today-revenue", `₹${todayRevenue.toLocaleString("en-IN")}`);
      setText("analytics-pending-value", `₹${pendingValue.toLocaleString("en-IN")}`);
      setText("analytics-aov", `₹${aov.toLocaleString("en-IN")}`);
      setText("analytics-last-updated", `Updated ${new Date().toLocaleTimeString("en-IN")}`);

      // Status breakdown bars
      const statusEl = document.getElementById("analytics-status-breakdown");
      if (statusEl) {
        const statuses = [
          "Payment Verification Pending",
          "Order Confirmed",
          "Processing",
          "Shipped",
          "Delivered",
          "Payment Rejected"
        ];
        const total = Math.max(1, orders.length);
        statusEl.innerHTML = statuses
          .map((st) => {
            const count = orders.filter((o) => (o.order_status || o.payment_status) === st).length;
            const pct = Math.round((count / total) * 100);
            return `
              <div style="margin-bottom: 0.75rem;">
                <div style="display:flex; justify-content:space-between; font-size:0.85rem; font-weight:600; margin-bottom:0.25rem;">
                  <span>${this.escapeHtml(st)}</span>
                  <span>${count} (${orders.length ? pct : 0}%)</span>
                </div>
                <div style="height:8px; background:#e2e8f0; border-radius:999px; overflow:hidden;">
                  <div style="width:${orders.length ? pct : 0}%; height:100%; background:var(--blue);"></div>
                </div>
              </div>
            `;
          })
          .join("");
      }

      // Live storefront funnel
      const funnelEl = document.getElementById("analytics-funnel-breakdown");
      if (funnelEl) {
        const counts = {
          product_view: 0,
          add_to_cart: 0,
          checkout_started: 0,
          order_placed: 0
        };
        this.liveEvents.forEach((ev) => {
          if (counts[ev.event_type] !== undefined) counts[ev.event_type] += 1;
        });
        const convRate = counts.product_view > 0
          ? ((counts.order_placed / counts.product_view) * 100).toFixed(1)
          : "0.0";
        const rows = [
          ["Product Views", counts.product_view],
          ["Add to Cart", counts.add_to_cart],
          ["Checkout Started", counts.checkout_started],
          ["Orders Placed (Funnel)", counts.order_placed]
        ];
        funnelEl.innerHTML =
          rows
            .map(
              ([label, val]) => `
            <div style="display:flex; justify-content:space-between; padding:0.5rem 0; border-bottom:1px solid var(--bg-subtle); font-size:0.9rem;">
              <span>${label}</span>
              <strong>${val}</strong>
            </div>`
            )
            .join("") +
          `<div style="margin-top:0.75rem; font-size:0.88rem; color:var(--navy); font-weight:700;">View-to-Order Conversion: ${convRate}%</div>`;
      }

      // Top selling products
      const topBody = document.getElementById("analytics-top-products-body");
      if (topBody) {
        const productStats = new Map();
        nonRejectedOrders.forEach((o) => {
          (o.items || []).forEach((item) => {
            const key = item.sku || item.product_id || item.product_name;
            const prev = productStats.get(key) || {
              sku: item.sku || "-",
              name: item.product_name || "Unknown",
              units: 0,
              revenue: 0
            };
            const qty = Number(item.quantity) || 1;
            const rev = qty * (Number(item.price) || 0);
            prev.units += qty;
            prev.revenue += rev;
            productStats.set(key, prev);
          });
        });

        const sorted = Array.from(productStats.values()).sort((a, b) => b.revenue - a.revenue);
        if (sorted.length === 0) {
          topBody.innerHTML = `<tr><td colspan="4" class="table-empty-cell">No product sales recorded yet.</td></tr>`;
        } else {
          topBody.innerHTML = sorted
            .slice(0, 10)
            .map(
              (p) => `
            <tr>
              <td><code>${this.escapeHtml(p.sku)}</code></td>
              <td><strong>${this.escapeHtml(p.name)}</strong></td>
              <td>${p.units}</td>
              <td><strong>₹${p.revenue.toLocaleString("en-IN")}</strong></td>
            </tr>
          `
            )
            .join("");
        }
      }
    }

    renderStats() {
      const orders = window.StoreDB.getAllOrders();

      const totalOrders = orders.length;
      const pendingCount = orders.filter((o) => o.payment_status === "Payment Verification Pending").length;
      const confirmedOrders = orders.filter(
        (o) =>
          o.payment_status === "Payment Verified" ||
          ["Order Confirmed", "Processing", "Shipped", "Delivered"].includes(o.order_status)
      );
      const verifiedRevenue = confirmedOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);

      if (document.getElementById("stat-total-orders")) document.getElementById("stat-total-orders").textContent = totalOrders;
      if (document.getElementById("stat-pending-verification")) document.getElementById("stat-pending-verification").textContent = pendingCount;
      if (document.getElementById("stat-confirmed-orders")) document.getElementById("stat-confirmed-orders").textContent = confirmedOrders.length;
      if (document.getElementById("stat-verified-revenue")) {
        document.getElementById("stat-verified-revenue").textContent = `₹${verifiedRevenue.toLocaleString("en-IN")}`;
      }
    }

    renderOrdersTable() {
      const tableBody = document.getElementById("admin-orders-table-body");
      if (!tableBody) return;

      let orders = window.StoreDB.getAllOrders();
      const searchQuery = document.getElementById("admin-order-search")?.value.toLowerCase().trim() || "";
      const filterStatus = document.getElementById("admin-status-filter")?.value || "All";

      if (filterStatus !== "All") {
        orders = orders.filter((o) => o.payment_status === filterStatus || o.order_status === filterStatus);
      }

      if (searchQuery) {
        orders = orders.filter(
          (o) =>
            (o.order_id || "").toLowerCase().includes(searchQuery) ||
            (o.customer_name || "").toLowerCase().includes(searchQuery) ||
            (o.email || "").toLowerCase().includes(searchQuery) ||
            (o.transaction_id || "").toLowerCase().includes(searchQuery) ||
            (o.phone || "").includes(searchQuery)
        );
      }

      if (orders.length === 0) {
        tableBody.innerHTML = `
          <tr>
            <td colspan="7" class="table-empty-cell">No matching orders found.</td>
          </tr>
        `;
        return;
      }

      tableBody.innerHTML = orders
        .map((order) => {
          const dateStr = new Date(order.created_at).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
          });

          const displayStatus = order.order_status || order.payment_status || "Pending";
          const statusBadgeClass = this.getStatusBadgeClass(order.payment_status, order.order_status);

          return `
          <tr>
            <td><strong>#${this.escapeHtml(order.order_id)}</strong></td>
            <td>
              <div class="customer-cell">
                <strong>${this.escapeHtml(order.customer_name)}</strong>
                <span>${this.escapeHtml(order.email)} • ${this.escapeHtml(order.phone)}</span>
              </div>
            </td>
            <td>${dateStr}</td>
            <td><strong>₹${Number(order.total_amount).toLocaleString("en-IN")}</strong></td>
            <td><code>${this.escapeHtml(order.transaction_id)}</code></td>
            <td><span class="status-badge ${statusBadgeClass}">${this.escapeHtml(displayStatus)}</span></td>
            <td>
              <button type="button" class="btn small primary" onclick="window.StoreAdmin.viewOrderModal('${this.escapeHtml(order.order_id)}')">
                Review &amp; Verify
              </button>
            </td>
          </tr>
        `;
        })
        .join("");
    }

    getStatusBadgeClass(paymentStatus, orderStatus) {
      const status = (orderStatus || paymentStatus || "").toLowerCase();
      if (status.includes("delivered")) return "badge-success";
      if (status.includes("shipped")) return "badge-info";
      if (status.includes("processing")) return "badge-info";
      if (status.includes("confirmed") || status.includes("verified")) return "badge-success";
      if (status.includes("rejected") || status.includes("failed")) return "badge-danger";
      return "badge-warning";
    }

    viewOrderModal(orderId) {
      const order = window.StoreDB.getOrderById(orderId);
      if (!order) return;

      const modalContainer = document.getElementById("admin-order-modal-container");
      if (!modalContainer) return;

      const itemsHtml = (order.items || [])
        .map(
          (item) => `
        <div class="modal-item-row">
          <span>${this.escapeHtml(item.product_name)} (x${item.quantity})</span>
          <strong>₹${(item.quantity * Number(item.price)).toLocaleString("en-IN")}</strong>
        </div>
      `
        )
        .join("");

      const screenshotHtml = order.payment_screenshot
        ? `<div class="screenshot-box"><img src="${this.escapeHtml(order.payment_screenshot)}" alt="Payment Proof" /><a href="${this.escapeHtml(order.payment_screenshot)}" target="_blank" class="link-download">View Full Image ↗</a></div>`
        : `<p class="no-proof-text">No screenshot uploaded (Verification via UTR ID)</p>`;

      const { subject, messageBody } = window.StoreDB.buildOrderStatusEmailContent(
        order,
        order.payment_status,
        order.order_status,
        order.rejection_reason
      );
      const mailtoUrl = `mailto:${encodeURIComponent(order.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(messageBody)}`;
      const cleanPhone = String(order.phone || "").replace(/\D/g, "");
      const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
      const waUrl = waPhone ? `https://wa.me/${waPhone}?text=${encodeURIComponent(messageBody)}` : "#";

      modalContainer.innerHTML = `
        <div class="admin-modal-overlay">
          <div class="admin-modal-content">
            <div class="modal-header">
              <h3>Order Details #${this.escapeHtml(order.order_id)}</h3>
              <button class="modal-close-btn" onclick="window.StoreAdmin.closeModal()">&times;</button>
            </div>
            
            <div class="modal-body">
              <div class="modal-grid-2col">
                <div class="info-block">
                  <h4 class="block-title">Student &amp; Delivery Info</h4>
                  <p><strong>Student Name:</strong> ${this.escapeHtml(order.customer_name)}</p>
                  <p><strong>Parent/Guardian:</strong> ${this.escapeHtml(order.guardian_name || "N/A")}</p>
                  <p><strong>School/College:</strong> ${this.escapeHtml(order.school || "N/A")}</p>
                  <p><strong>Email:</strong> ${this.escapeHtml(order.email)}</p>
                  <p><strong>Phone:</strong> ${this.escapeHtml(order.phone)}</p>
                  <p><strong>Delivery Address:</strong> ${this.escapeHtml(order.address)}, ${this.escapeHtml(order.city)}, ${this.escapeHtml(order.state)} - ${this.escapeHtml(order.pincode)}</p>
                </div>

                <div class="info-block">
                  <h4 class="block-title">Payment Verification Info</h4>
                  <p><strong>Transaction / UTR ID:</strong> <code class="utr-code">${this.escapeHtml(order.transaction_id)}</code></p>
                  <p><strong>Total Amount:</strong> <span class="highlight-price">₹${Number(order.total_amount).toLocaleString("en-IN")}</span></p>
                  <p><strong>Order Status:</strong> <span class="status-badge ${this.getStatusBadgeClass(order.payment_status, order.order_status)}">${this.escapeHtml(order.order_status || order.payment_status)}</span></p>
                  <p><strong>Payment Status:</strong> <strong>${this.escapeHtml(order.payment_status)}</strong></p>
                  ${order.tracking_number ? `<p><strong>Tracking:</strong> ${this.escapeHtml(order.courier_name || "Courier")} — <code>${this.escapeHtml(order.tracking_number)}</code></p>` : ""}
                  <div class="screenshot-preview-wrapper">
                    <h5>Payment Proof Screenshot:</h5>
                    ${screenshotHtml}
                  </div>
                </div>
              </div>

              <div class="info-block items-block" style="margin-top: 1.5rem;">
                <h4 class="block-title">Ordered Products</h4>
                ${itemsHtml}
              </div>

              <div class="admin-actions-bar" style="margin-top: 2rem;">
                <h4>Verification &amp; Fulfillment Actions:</h4>
                <div class="action-buttons-group">
                  <button type="button" class="btn success" onclick="window.StoreAdmin.verifyPayment('${this.escapeHtml(order.order_id)}')">
                    ✓ Verify Payment &amp; Confirm
                  </button>
                  <button type="button" class="btn danger" onclick="window.StoreAdmin.rejectPayment('${this.escapeHtml(order.order_id)}')">
                    ✕ Reject Payment
                  </button>
                  
                  <div class="status-dropdown-group">
                    <label>Update Status:</label>
                    <select onchange="window.StoreAdmin.updateLifecycleStatus('${this.escapeHtml(order.order_id)}', this.value)">
                      <option value="Payment Verification Pending" ${order.order_status === "Payment Verification Pending" ? "selected" : ""}>Payment Verification Pending</option>
                      <option value="Order Confirmed" ${order.order_status === "Order Confirmed" ? "selected" : ""}>Order Confirmed</option>
                      <option value="Processing" ${order.order_status === "Processing" ? "selected" : ""}>Processing</option>
                      <option value="Shipped" ${order.order_status === "Shipped" ? "selected" : ""}>Shipped</option>
                      <option value="Delivered" ${order.order_status === "Delivered" ? "selected" : ""}>Delivered</option>
                    </select>
                  </div>
                </div>

                <div style="display:flex; gap:0.75rem; flex-wrap:wrap; margin-top: 1rem;">
                  <a href="${mailtoUrl}" class="btn small secondary">✉️ Email Status to Customer</a>
                  ${waPhone ? `<a href="${waUrl}" target="_blank" class="btn small secondary">💬 WhatsApp Status to Customer</a>` : ""}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    closeModal() {
      const modalContainer = document.getElementById("admin-order-modal-container");
      if (modalContainer) modalContainer.innerHTML = "";
    }

    async verifyPayment(orderId) {
      if (confirm(`Confirm verification of payment for Order #${orderId}?`)) {
        try {
          await window.StoreDB.updateOrderStatus(orderId, "Payment Verified", "Order Confirmed");
          this.closeModal();
          await this.renderDashboard();
        } catch (err) {
          alert(err.message || "Could not verify payment.");
        }
      }
    }

    async rejectPayment(orderId) {
      const reason = prompt("Enter reason for payment rejection (e.g. Invalid UTR number / Amount mismatch):");
      if (reason !== null) {
        try {
          await window.StoreDB.updateOrderStatus(orderId, "Rejected", "Payment Rejected", reason);
          this.closeModal();
          await this.renderDashboard();
        } catch (err) {
          alert(err.message || "Could not reject payment.");
        }
      }
    }

    async updateLifecycleStatus(orderId, newStatus) {
      const paymentStatus =
        newStatus === "Payment Rejected" || newStatus === "Rejected"
          ? "Rejected"
          : newStatus === "Payment Verification Pending"
          ? "Payment Verification Pending"
          : "Payment Verified";

      let extra = {};
      if (newStatus === "Shipped") {
        const courierName = prompt("Courier / Carrier name (optional, e.g. Delhivery / BlueDart):", "Delhivery") || "";
        const trackingNumber = prompt("Tracking / AWB number (optional):", "") || "";
        extra = { courier_name: courierName.trim(), tracking_number: trackingNumber.trim() };
      }

      try {
        await window.StoreDB.updateOrderStatus(orderId, paymentStatus, newStatus, "", extra);
        this.closeModal();
        await this.renderDashboard();
      } catch (err) {
        alert(err.message || "Could not update order status.");
      }
    }

    renderSettingsForm() {
      const settings = window.StoreDB.getSettings();
      const upiInput = document.getElementById("setting_upi_id");
      const nameInput = document.getElementById("setting_upi_name");

      if (upiInput) upiInput.value = settings.upi_id || "innomentis@upi";
      if (nameInput) nameInput.value = settings.upi_name || "Innomentis Robotics";
    }

    renderInventoryTable() {
      const tbody = document.getElementById("admin-inventory-table-body");
      if (!tbody) return;

      const products = window.StoreDB.getAllProducts();

      tbody.innerHTML = products
        .map(
          (p) => `
        <tr>
          <td><code>${this.escapeHtml(p.sku)}</code></td>
          <td><strong>${this.escapeHtml(p.name)}</strong></td>
          <td>${this.escapeHtml(p.category)}</td>
          <td>
            <input type="number" min="0" step="1" value="${Number(p.price)}" style="width: 95px; padding: 0.35rem; border: 1px solid #cbd5e1; border-radius: 6px;" onchange="window.StoreAdmin.updatePrice('${this.escapeHtml(p.id)}', this.value)" />
          </td>
          <td>
            <input type="text" value="${this.escapeHtml(p.image || "")}" placeholder="images/products/..." style="width: 200px; padding: 0.35rem; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.8rem;" onchange="window.StoreAdmin.updateImage('${this.escapeHtml(p.id)}', this.value)" />
          </td>
          <td>
            <select onchange="window.StoreAdmin.updateStock('${this.escapeHtml(p.id)}', this.value)">
              <option value="In Stock" ${p.availability === "In Stock" ? "selected" : ""}>In Stock</option>
              <option value="Low Stock" ${p.availability === "Low Stock" ? "selected" : ""}>Low Stock</option>
              <option value="Out of Stock" ${p.availability === "Out of Stock" ? "selected" : ""}>Out of Stock</option>
            </select>
          </td>
        </tr>
      `
        )
        .join("");
    }

    renderEmailLogsTable() {
      const tbody = document.getElementById("admin-emails-table-body");
      if (!tbody) return;
      const logs = window.StoreDB.getEmailLogs();

      if (logs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="table-empty-cell">No notification logs recorded yet.</td></tr>`;
        return;
      }

      tbody.innerHTML = logs
        .map(
          (log) => `
        <tr>
          <td><strong>#${this.escapeHtml(log.order_id)}</strong></td>
          <td>${this.escapeHtml(log.customer_name)}<br/><small>${this.escapeHtml(log.recipient)}</small></td>
          <td>${this.escapeHtml(log.subject)}</td>
          <td><span class="status-badge badge-info">${this.escapeHtml(log.status)}</span></td>
          <td>${new Date(log.sent_at).toLocaleString("en-IN")}</td>
        </tr>
      `
        )
        .join("");
    }

    async updateStock(productId, newAvailability) {
      try {
        const updated = await window.StoreDB.updateProduct(productId, { availability: newAvailability });
        if (updated) {
          alert(`✓ Saved & synced! Stock status for "${updated.name}" is now: ${newAvailability}`);
        }
      } catch (err) {
        alert(err.message || "Could not update product stock.");
      }
    }

    async updatePrice(productId, newPriceRaw) {
      const newPrice = Number(newPriceRaw);
      if (Number.isNaN(newPrice) || newPrice < 0) {
        alert("Please enter a valid non-negative price.");
        return;
      }
      try {
        const updated = await window.StoreDB.updateProduct(productId, { price: newPrice });
        if (updated) {
          alert(`✓ Price for "${updated.name}" synced to ₹${newPrice.toLocaleString("en-IN")}.`);
        }
      } catch (err) {
        alert(err.message || "Could not update product price.");
      }
    }

    async updateImage(productId, newImageRaw) {
      const imageUrl = String(newImageRaw || "").trim();
      if (!imageUrl) {
        alert("Please enter a valid image path or URL.");
        return;
      }
      try {
        const updated = await window.StoreDB.updateProduct(productId, { image: imageUrl });
        if (updated) {
          alert(`✓ Image for "${updated.name}" updated & synced.`);
        }
      } catch (err) {
        alert(err.message || "Could not update product image.");
      }
    }

    exportOrdersCsv() {
      const orders = window.StoreDB.getAllOrders();
      if (orders.length === 0) {
        alert("No orders to export.");
        return;
      }
      const headers = [
        "Order ID",
        "Date",
        "Student Name",
        "Guardian",
        "Email",
        "Phone",
        "School",
        "Address",
        "City",
        "State",
        "Pincode",
        "Total INR",
        "UTR ID",
        "Payment Status",
        "Order Status",
        "Items"
      ];
      const escapeCsv = (val) => `"${String(val || "").replace(/"/g, '""')}"`;
      const rows = orders.map((o) =>
        [
          o.order_id,
          o.created_at,
          o.customer_name,
          o.guardian_name,
          o.email,
          o.phone,
          o.school,
          o.address,
          o.city,
          o.state,
          o.pincode,
          o.total_amount,
          o.transaction_id,
          o.payment_status,
          o.order_status,
          (o.items || []).map((i) => `${i.product_name} x${i.quantity}`).join("; ")
        ]
          .map(escapeCsv)
          .join(",")
      );

      const csv = [headers.join(","), ...rows].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `innomentis-orders-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    escapeHtml(str) {
      return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    window.StoreAdmin = new StoreAdmin();
  });
})();
