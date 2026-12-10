/**
 * INNOMENTIS ROBOTICS STORE — PRODUCTION DATABASE & STATE MANAGEMENT ENGINE
 * Integrates Supabase REST API (Orders, Live Catalog, Store Settings) with LocalStorage cache
 * and automated order notifications to contact@innomentis.in.
 */

(function () {
  window.SUPABASE_URL = window.SUPABASE_URL || "https://uvkusgoihklwfnlsycoc.supabase.co";
  window.SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || "sb_publishable_CYE5g64NUrC8tDSh_N5d0A_7DztoAht";

  const LOCAL_STORAGE_PRODUCTS_KEY = "innomentis_store_products_v1";
  const LOCAL_STORAGE_ORDERS_KEY = "innomentis_store_orders_v1";
  const LOCAL_STORAGE_SETTINGS_KEY = "innomentis_store_settings_v1";
  const LOCAL_STORAGE_EMAIL_LOGS_KEY = "innomentis_email_logs";
  const MERCHANT_ORDER_EMAIL = "contact@innomentis.in";

  const DEFAULT_SETTINGS = {
    upi_id: "innomentis@upi",
    upi_name: "Innomentis Robotics",
    support_email: "contact@innomentis.in",
    support_phone: "+91 90350 79177 / +91 78924 09038",
    currency: "INR",
    currency_symbol: "₹",
    shipping_fee: 0,
    free_shipping_threshold: 0
  };

  class StoreDatabase {
    constructor() {
      this.initLocalDatabase();
    }

    initLocalDatabase() {
      const defaultProducts = window.PRODUCTS_DATA || (typeof PRODUCTS_DATA !== "undefined" ? PRODUCTS_DATA : []);
      if (!localStorage.getItem(LOCAL_STORAGE_PRODUCTS_KEY) && defaultProducts.length > 0) {
        localStorage.setItem(LOCAL_STORAGE_PRODUCTS_KEY, JSON.stringify(defaultProducts));
      } else if (defaultProducts.length > 0) {
        // Keep catalog synced to current PRODUCTS_DATA while preserving live stock/price/image overrides
        const existing = this.getAllProducts();
        const existingMap = new Map(existing.map((p) => [p.id, p]));
        const merged = defaultProducts.map((base) => {
          const override = existingMap.get(base.id);
          return override
            ? {
                ...base,
                price: override.price,
                availability: override.availability,
                stock_count: override.stock_count,
                image: override.image || base.image
              }
            : base;
        });
        localStorage.setItem(LOCAL_STORAGE_PRODUCTS_KEY, JSON.stringify(merged));
      }

      if (!localStorage.getItem(LOCAL_STORAGE_SETTINGS_KEY)) {
        localStorage.setItem(LOCAL_STORAGE_SETTINGS_KEY, JSON.stringify(DEFAULT_SETTINGS));
      }

      // Clean up legacy seeded demo order (INM-1001) if it is the only cached order
      try {
        const rawOrders = localStorage.getItem(LOCAL_STORAGE_ORDERS_KEY);
        if (rawOrders) {
          const parsed = JSON.parse(rawOrders);
          if (
            Array.isArray(parsed) &&
            parsed.length === 1 &&
            parsed[0]?.order_id === "INM-1001" &&
            parsed[0]?.email === "rahul.k@example.com"
          ) {
            localStorage.removeItem(LOCAL_STORAGE_ORDERS_KEY);
          }
        }
      } catch (e) {}
    }

    _getAnonHeaders(extra = {}) {
      const key = window.SUPABASE_ANON_KEY;
      const headers = {
        "apikey": key,
        ...extra
      };
      if (key && key.split(".").length === 3) {
        headers["Authorization"] = `Bearer ${key}`;
      }
      return headers;
    }

    async _getHeaders({ preferAdmin = false } = {}) {
      if (window.StoreAuth) {
        return await window.StoreAuth.getRestHeaders({ preferAdmin });
      }
      return this._getAnonHeaders({ "Content-Type": "application/json" });
    }

    getSettings() {
      try {
        const saved = localStorage.getItem(LOCAL_STORAGE_SETTINGS_KEY);
        return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
      } catch (e) {
        return DEFAULT_SETTINGS;
      }
    }

    async fetchLiveSettingsFromSupabase() {
      const url = window.SUPABASE_URL;
      const key = window.SUPABASE_ANON_KEY;
      if (!url || !key) return this.getSettings();

      try {
        const res = await fetch(`${url}/rest/v1/store_settings?id=eq.default&select=*`, {
          headers: this._getAnonHeaders()
        });
        if (res.ok) {
          const rows = await res.json();
          if (Array.isArray(rows) && rows[0]) {
            const merged = { ...DEFAULT_SETTINGS, ...this.getSettings(), ...rows[0] };
            localStorage.setItem(LOCAL_STORAGE_SETTINGS_KEY, JSON.stringify(merged));
            return merged;
          }
        }
      } catch (e) {
        console.warn("Supabase store_settings fetch notice:", e);
      }
      return this.getSettings();
    }

    async saveSettings(newSettings) {
      const current = this.getSettings();
      const updated = { ...current, ...newSettings };
      localStorage.setItem(LOCAL_STORAGE_SETTINGS_KEY, JSON.stringify(updated));

      const url = window.SUPABASE_URL;
      if (url) {
        try {
          const headers = await this._getHeaders({ preferAdmin: true });
          const res = await fetch(`${url}/rest/v1/store_settings`, {
            method: "POST",
            headers: {
              ...headers,
              "Prefer": "resolution=merge-duplicates,return=minimal"
            },
            body: JSON.stringify({
              id: "default",
              upi_id: updated.upi_id,
              upi_name: updated.upi_name,
              support_email: updated.support_email || MERCHANT_ORDER_EMAIL,
              support_phone: updated.support_phone || DEFAULT_SETTINGS.support_phone,
              updated_at: new Date().toISOString()
            })
          });
          if (!res.ok) {
            const errText = await res.text();
            throw new Error(`Could not save store settings (${res.status}): ${errText}`);
          }
        } catch (e) {
          throw e;
        }
      }

      return updated;
    }

    getAllProducts() {
      try {
        const raw = localStorage.getItem(LOCAL_STORAGE_PRODUCTS_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
      return window.PRODUCTS_DATA || (typeof PRODUCTS_DATA !== "undefined" ? PRODUCTS_DATA : []);
    }

    async fetchLiveCatalogFromSupabase() {
      const url = window.SUPABASE_URL;
      const key = window.SUPABASE_ANON_KEY;
      if (!url || !key) return this.getAllProducts();

      try {
        let res = await fetch(`${url}/rest/v1/products?select=id,price,availability,stock_count,image_url`, {
          headers: this._getAnonHeaders()
        });
        if (res.status === 400) {
          res = await fetch(`${url}/rest/v1/products?select=id,price,availability,stock_count`, {
            headers: this._getAnonHeaders()
          });
        }
        if (res.ok) {
          const liveRows = await res.json();
          if (Array.isArray(liveRows) && liveRows.length > 0) {
            const liveMap = new Map(liveRows.map((r) => [r.id, r]));
            const products = this.getAllProducts().map((p) => {
              const live = liveMap.get(p.id);
              if (!live) return p;
              return {
                ...p,
                price: live.price !== undefined && live.price !== null ? Number(live.price) : p.price,
                availability: live.availability || p.availability,
                stock_count: live.stock_count !== undefined ? live.stock_count : p.stock_count,
                image: live.image_url ? live.image_url : p.image
              };
            });
            localStorage.setItem(LOCAL_STORAGE_PRODUCTS_KEY, JSON.stringify(products));
            return products;
          }
        }
      } catch (e) {
        console.warn("Supabase catalog fetch notice:", e);
      }
      return this.getAllProducts();
    }

    getProductById(id) {
      const products = this.getAllProducts();
      return products.find((p) => p.id === id || p.slug === id) || null;
    }

    filterProducts({ category = "All", query = "", sort = "featured" } = {}) {
      let products = this.getAllProducts();

      if (category && category !== "All") {
        products = products.filter((p) => p.category.toLowerCase() === category.toLowerCase());
      }

      if (query && query.trim() !== "") {
        const q = query.toLowerCase().trim();
        products = products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.short_description.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            (p.ideal_for && p.ideal_for.some((item) => item.toLowerCase().includes(q)))
        );
      }

      if (sort === "price-low") {
        products.sort((a, b) => a.price - b.price);
      } else if (sort === "price-high") {
        products.sort((a, b) => b.price - a.price);
      } else if (sort === "name-az") {
        products.sort((a, b) => a.name.localeCompare(b.name));
      }

      return products;
    }

    getCategories() {
      const products = this.getAllProducts();
      const categoryMap = { All: products.length };
      products.forEach((p) => {
        categoryMap[p.category] = (categoryMap[p.category] || 0) + 1;
      });
      return categoryMap;
    }

    /**
     * Authoritative cart validation & total calculation
     */
    validateCartItems(rawItems = []) {
      const validatedItems = [];
      let subtotal = 0;

      for (const item of rawItems) {
        const product = this.getProductById(item.product_id);
        if (!product) {
          throw new Error(`Product "${item.product_name || item.product_id}" is no longer available.`);
        }
        if (product.availability === "Out of Stock") {
          throw new Error(`"${product.name}" is currently Out of Stock. Please remove it from your cart to continue.`);
        }
        const qty = Math.max(1, Math.min(20, parseInt(item.quantity, 10) || 1));
        const unitPrice = Number(product.price) || 0;
        subtotal += unitPrice * qty;

        validatedItems.push({
          product_id: product.id,
          product_name: product.name,
          sku: product.sku,
          price: unitPrice,
          image: product.image,
          category: product.category,
          quantity: qty
        });
      }

      if (validatedItems.length === 0) {
        throw new Error("Your cart is empty.");
      }

      const settings = this.getSettings();
      const shippingFee = Number(settings.shipping_fee) || 0;
      const freeThreshold = Number(settings.free_shipping_threshold) || 0;
      const effectiveShipping = freeThreshold > 0 && subtotal < freeThreshold ? shippingFee : 0;

      return {
        items: validatedItems,
        subtotal,
        shipping_fee: effectiveShipping,
        total_amount: subtotal + effectiveShipping
      };
    }

    /**
     * Create a new validated Order, sync to Supabase, and alert contact@innomentis.in
     */
    async createOrder(orderInput) {
      const cleanUtr = String(orderInput.transaction_id || "").trim();
      if (cleanUtr.length < 8) {
        throw new Error("Please enter a valid Transaction ID / UTR Number (at least 8 characters).");
      }

      const existingOrders = this.getAllOrders();
      const duplicateUtr = existingOrders.find(
        (o) => o.transaction_id && o.transaction_id.trim().toLowerCase() === cleanUtr.toLowerCase() && o.payment_status !== "Rejected"
      );
      if (duplicateUtr) {
        throw new Error(`Transaction ID "${cleanUtr}" has already been submitted for Order #${duplicateUtr.order_id}.`);
      }

      // Recalculate totals strictly from authoritative catalog prices
      const pricing = this.validateCartItems(orderInput.items || []);

      // Generate Unique Order ID (e.g. INM-782145)
      const randomPart = Math.floor(100 + Math.random() * 900);
      const timePart = Date.now().toString().slice(-4);
      const order_id = `INM-${timePart}${randomPart}`;

      const customerSession = window.StoreAuth ? window.StoreAuth.getCustomerSessionSync() : null;

      const newOrder = {
        order_id,
        user_id: customerSession?.user?.id || null,
        customer_name: String(orderInput.customer_name || "").trim(),
        guardian_name: String(orderInput.guardian_name || "").trim(),
        email: String(orderInput.email || "").trim().toLowerCase(),
        phone: String(orderInput.phone || "").trim(),
        school: String(orderInput.school || "").trim(),
        address: String(orderInput.address || "").trim(),
        city: String(orderInput.city || "").trim(),
        state: String(orderInput.state || "").trim(),
        pincode: String(orderInput.pincode || "").trim(),
        subtotal: pricing.subtotal,
        shipping_fee: pricing.shipping_fee,
        total_amount: pricing.total_amount,
        transaction_id: cleanUtr,
        payment_screenshot: orderInput.payment_screenshot || "",
        payment_status: "Payment Verification Pending",
        order_status: "Payment Verification Pending",
        rejection_reason: "",
        created_at: new Date().toISOString(),
        items: pricing.items
      };

      // Sync to Supabase Cloud DB first — fail loudly if cloud write is rejected so orders are never lost
      const syncResult = await this.syncOrderToSupabase(newOrder);
      if (!syncResult.ok) {
        throw new Error(`Unable to submit order to database (${syncResult.error || "network error"}). Please try again.`);
      }

      // Persist to local order cache for immediate confirmation view
      const orders = this.getAllOrders();
      orders.unshift(newOrder);
      localStorage.setItem(LOCAL_STORAGE_ORDERS_KEY, JSON.stringify(orders));

      // Send new order notification email to contact@innomentis.in
      await this.notifyMerchantNewOrder(newOrder);

      return newOrder;
    }

    getAllOrders() {
      try {
        const raw = localStorage.getItem(LOCAL_STORAGE_ORDERS_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch (e) {
        return [];
      }
    }

    getOrderById(orderId) {
      const orders = this.getAllOrders();
      return orders.find((o) => o.order_id && String(o.order_id).toLowerCase() === String(orderId).toLowerCase()) || null;
    }

    async fetchOrderByIdFromSupabase(orderId) {
      if (!orderId) return null;
      const url = window.SUPABASE_URL;
      const key = window.SUPABASE_ANON_KEY;

      if (url && key) {
        try {
          const headers = await this._getHeaders();
          const res = await fetch(
            `${url}/rest/v1/orders?order_id=eq.${encodeURIComponent(orderId)}&select=*`,
            { headers }
          );
          if (res.ok) {
            const rows = await res.json();
            if (Array.isArray(rows) && rows[0]) {
              const orders = this.getAllOrders();
              const idx = orders.findIndex((o) => o.order_id === rows[0].order_id);
              if (idx !== -1) orders[idx] = rows[0];
              else orders.unshift(rows[0]);
              localStorage.setItem(LOCAL_STORAGE_ORDERS_KEY, JSON.stringify(orders));
              return rows[0];
            }
          }
        } catch (err) {
          console.warn("Supabase single order lookup notice:", err);
        }
      }
      return this.getOrderById(orderId);
    }

    async fetchMyOrdersFromSupabase(email) {
      if (!email) return [];
      const url = window.SUPABASE_URL;
      const key = window.SUPABASE_ANON_KEY;
      const cleanEmail = email.trim().toLowerCase();

      if (url && key) {
        try {
          const headers = await this._getHeaders();
          const res = await fetch(
            `${url}/rest/v1/orders?email=ilike.${encodeURIComponent(cleanEmail)}&select=*&order=created_at.desc`,
            { headers }
          );
          if (res.ok) {
            const rows = await res.json();
            if (Array.isArray(rows)) return rows;
          }
        } catch (err) {
          console.warn("Supabase my orders fetch notice:", err);
        }
      }

      return this.getAllOrders().filter((o) => (o.email || "").toLowerCase() === cleanEmail);
    }

    async fetchLiveOrdersFromSupabase() {
      const url = window.SUPABASE_URL;
      const key = window.SUPABASE_ANON_KEY;

      if (url && key) {
        try {
          const headers = await this._getHeaders({ preferAdmin: true });
          const res = await fetch(`${url}/rest/v1/orders?select=*&order=created_at.desc`, {
            headers
          });
          if (res.ok) {
            const liveOrders = await res.json();
            if (Array.isArray(liveOrders)) {
              localStorage.setItem(LOCAL_STORAGE_ORDERS_KEY, JSON.stringify(liveOrders));
              return liveOrders;
            }
          } else {
            console.warn("Supabase fetch live orders status:", res.status);
          }
        } catch (err) {
          console.warn("Supabase fetch live orders notice:", err);
        }
      }
      return this.getAllOrders();
    }

    async updateOrderStatus(orderId, paymentStatus, orderStatus, rejectionReason = "", extra = {}) {
      const orders = this.getAllOrders();
      const index = orders.findIndex(
        (o) => o && o.order_id && String(o.order_id).toLowerCase() === String(orderId).toLowerCase()
      );

      if (index !== -1) {
        orders[index].payment_status = paymentStatus;
        orders[index].order_status = orderStatus;
        if (rejectionReason !== undefined && rejectionReason !== "") {
          orders[index].rejection_reason = rejectionReason;
        }
        if (extra.tracking_number !== undefined) {
          orders[index].tracking_number = extra.tracking_number;
        }
        if (extra.courier_name !== undefined) {
          orders[index].courier_name = extra.courier_name;
        }
        orders[index].updated_at = new Date().toISOString();

        localStorage.setItem(LOCAL_STORAGE_ORDERS_KEY, JSON.stringify(orders));

        const synced = await this.updateOrderStatusSupabase(orderId, paymentStatus, orderStatus, rejectionReason, extra);
        if (!synced) {
          throw new Error("Could not update order status in Supabase. Check your admin session or RLS policies.");
        }
        this.triggerOrderStatusEmail(orders[index], paymentStatus, orderStatus, rejectionReason);

        return orders[index];
      }
      return null;
    }

    async updateOrderStatusSupabase(orderId, paymentStatus, orderStatus, rejectionReason, extra = {}) {
      const url = window.SUPABASE_URL;
      if (!url) return false;

      const headers = await this._getHeaders({ preferAdmin: true });
      const fullPayload = {
        payment_status: paymentStatus,
        order_status: orderStatus,
        rejection_reason: rejectionReason || "",
        updated_at: new Date().toISOString()
      };
      if (extra.tracking_number !== undefined) fullPayload.tracking_number = extra.tracking_number;
      if (extra.courier_name !== undefined) fullPayload.courier_name = extra.courier_name;

      try {
        let res = await fetch(`${url}/rest/v1/orders?order_id=eq.${encodeURIComponent(orderId)}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify(fullPayload)
        });

        // Fallback if optional tracking columns are not yet added to Supabase orders table
        if (res.status === 400 && (extra.tracking_number !== undefined || extra.courier_name !== undefined)) {
          res = await fetch(`${url}/rest/v1/orders?order_id=eq.${encodeURIComponent(orderId)}`, {
            method: "PATCH",
            headers,
            body: JSON.stringify({
              payment_status: paymentStatus,
              order_status: orderStatus,
              rejection_reason: rejectionReason || "",
              updated_at: new Date().toISOString()
            })
          });
        }

        return res.ok;
      } catch (e) {
        console.warn("Supabase PATCH error:", e);
        return false;
      }
    }

    async updateProduct(productId, updates) {
      const products = this.getAllProducts();
      const index = products.findIndex((p) => p.id === productId);

      if (index !== -1) {
        products[index] = { ...products[index], ...updates };
        localStorage.setItem(LOCAL_STORAGE_PRODUCTS_KEY, JSON.stringify(products));

        const url = window.SUPABASE_URL;
        if (url) {
          const headers = await this._getHeaders({ preferAdmin: true });
          const productPayload = {
            id: products[index].id,
            sku: products[index].sku,
            name: products[index].name,
            category: products[index].category,
            price: Number(products[index].price),
            availability: products[index].availability,
            stock_count: Number(products[index].stock_count || 25),
            image_url: products[index].image || "",
            updated_at: new Date().toISOString()
          };
          let res = await fetch(`${url}/rest/v1/products`, {
            method: "POST",
            headers: {
              ...headers,
              "Prefer": "resolution=merge-duplicates,return=minimal"
            },
            body: JSON.stringify(productPayload)
          });
          if (res.status === 400) {
            delete productPayload.image_url;
            res = await fetch(`${url}/rest/v1/products`, {
              method: "POST",
              headers: {
                ...headers,
                "Prefer": "resolution=merge-duplicates,return=minimal"
              },
              body: JSON.stringify(productPayload)
            });
          }
          if (!res.ok) {
            const errText = await res.text();
            throw new Error(`Could not sync product update (${res.status}): ${errText}`);
          }
        }

        return products[index];
      }
      return null;
    }

    /**
     * Send New Order Notification to contact@innomentis.in
     */
    async notifyMerchantNewOrder(order) {
      const itemSummary = (order.items || [])
        .map((i) => `${i.product_name} (${i.sku}) x${i.quantity} = ₹${(i.price * i.quantity).toLocaleString("en-IN")}`)
        .join("\n");

      const payload = {
        _subject: `🛒 New Order #${order.order_id} — ₹${order.total_amount.toLocaleString("en-IN")} (${order.customer_name})`,
        _replyto: order.email,
        _template: "table",
        _captcha: "false",
        "Order ID": `#${order.order_id}`,
        "Customer / Student Name": order.customer_name,
        "Parent / Guardian": order.guardian_name || "N/A",
        "Email": order.email,
        "Phone / WhatsApp": order.phone,
        "School / College": order.school || "N/A",
        "Delivery Address": `${order.address}, ${order.city}, ${order.state} - ${order.pincode}`,
        "Transaction / UTR ID": order.transaction_id,
        "Total Payable": `₹${order.total_amount.toLocaleString("en-IN")}`,
        "Payment Status": order.payment_status,
        "Items Ordered": itemSummary
      };

      try {
        await fetch(`https://formsubmit.co/ajax/${MERCHANT_ORDER_EMAIL}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
          },
          body: JSON.stringify(payload),
          keepalive: true
        });
      } catch (err) {
        console.warn("Merchant order notification notice:", err);
      }
    }

    buildOrderStatusEmailContent(order, paymentStatus, orderStatus, rejectionReason = "") {
      let subject = `Update on your Innomentis Order #${order.order_id}`;
      let messageBody = `Hello ${order.customer_name},\n\n`;

      if (orderStatus === "Order Confirmed" || paymentStatus === "Payment Verified") {
        subject = `🎉 Payment Verified & Confirmed — Innomentis Order #${order.order_id}`;
        messageBody += `Great news! Your payment for Order #${order.order_id} (Total: ₹${order.total_amount.toLocaleString("en-IN")}) has been verified successfully.\n\nYour robotics kits and materials are now confirmed and queued for packing.\n\nTransaction Reference: ${order.transaction_id}\nShipping Address: ${order.address}, ${order.city}, ${order.state} - ${order.pincode}\n\nThank you for choosing Innomentis Robotics!`;
      } else if (orderStatus === "Processing") {
        subject = `⚙️ Order in Processing — Innomentis Order #${order.order_id}`;
        messageBody += `Your Order #${order.order_id} is currently being prepared, assembled, and quality-checked by our engineering team.\n\nWe will notify you with dispatch details as soon as it ships.`;
      } else if (orderStatus === "Shipped") {
        subject = `🚚 Order Shipped & Dispatched — Innomentis Order #${order.order_id}`;
        const trackingInfo = order.tracking_number
          ? `\nCourier: ${order.courier_name || "Standard Courier"}\nTracking Number: ${order.tracking_number}`
          : "";
        messageBody += `Exciting news! Your robotics order #${order.order_id} has been dispatched.${trackingInfo}\n\nIt is on its way to:\n${order.address}, ${order.city}, ${order.state} - ${order.pincode}\n\nExpect delivery in 2-4 business days.`;
      } else if (orderStatus === "Delivered") {
        subject = `✅ Order Delivered — Innomentis Order #${order.order_id}`;
        messageBody += `Your Innomentis Order #${order.order_id} has been delivered successfully.\n\nWe hope you have an incredible time building and innovating! If you have any questions or need project guidance, reach us at contact@innomentis.in or +91 90350 79177 / +91 78924 09038.`;
      } else if (paymentStatus === "Rejected" || orderStatus === "Payment Rejected") {
        subject = `⚠️ Payment Verification Notice — Innomentis Order #${order.order_id}`;
        messageBody += `We were unable to verify your payment transaction ID (${order.transaction_id}) for Order #${order.order_id}.\n\nReason: ${rejectionReason || "Transaction UTR could not be verified in bank records"}.\n\nPlease contact our support team at contact@innomentis.in or WhatsApp +91 90350 79177 with your payment screenshot so we can help resolve this promptly.`;
      } else {
        subject = `Order Status Update — Innomentis Order #${order.order_id}: ${orderStatus}`;
        messageBody += `Your Order #${order.order_id} status has been updated to: "${orderStatus}".`;
      }

      return { subject, messageBody };
    }

    getEmailLogs() {
      try {
        return JSON.parse(localStorage.getItem(LOCAL_STORAGE_EMAIL_LOGS_KEY) || "[]");
      } catch (e) {
        return [];
      }
    }

    triggerOrderStatusEmail(order, paymentStatus, orderStatus, rejectionReason = "") {
      const { subject, messageBody } = this.buildOrderStatusEmailContent(
        order,
        paymentStatus,
        orderStatus,
        rejectionReason
      );

      const logs = this.getEmailLogs();
      logs.unshift({
        order_id: order.order_id,
        recipient: order.email,
        customer_name: order.customer_name,
        subject,
        status: orderStatus,
        sent_at: new Date().toISOString(),
        body: messageBody
      });
      localStorage.setItem(LOCAL_STORAGE_EMAIL_LOGS_KEY, JSON.stringify(logs.slice(0, 200)));
    }

    async syncOrderToSupabase(order) {
      const url = window.SUPABASE_URL;
      const key = window.SUPABASE_ANON_KEY;

      if (!url || !key) return { ok: false, error: "Supabase not configured" };

      const coreOrderPayload = {
        order_id: order.order_id,
        customer_name: order.customer_name,
        guardian_name: order.guardian_name,
        email: order.email,
        phone: order.phone,
        school: order.school,
        address: order.address,
        city: order.city,
        state: order.state,
        pincode: order.pincode,
        total_amount: order.total_amount,
        transaction_id: order.transaction_id,
        payment_screenshot: order.payment_screenshot,
        payment_status: order.payment_status,
        order_status: order.order_status,
        rejection_reason: order.rejection_reason,
        created_at: order.created_at,
        items: order.items
      };

      try {
        const headers = await this._getHeaders();
        let res = await fetch(`${url}/rest/v1/orders`, {
          method: "POST",
          headers: { ...headers, "Prefer": "return=minimal" },
          body: JSON.stringify(order)
        });

        // Graceful fallback if extended columns (user_id, subtotal, shipping_fee) aren't yet migrated
        if (res.status === 400) {
          res = await fetch(`${url}/rest/v1/orders`, {
            method: "POST",
            headers: { ...headers, "Prefer": "return=minimal" },
            body: JSON.stringify(coreOrderPayload)
          });
        }

        if (res.ok) {
          return { ok: true };
        }
        const errText = await res.text();
        return { ok: false, error: errText };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }

    /**
     * Log lightweight storefront funnel events for Real-Time Admin Analytics
     */
    async trackStoreEvent(eventType, details = {}) {
      const url = window.SUPABASE_URL;
      const key = window.SUPABASE_ANON_KEY;
      if (!url || !key) return;

      let sessionId = sessionStorage.getItem("innomentis_analytics_sid");
      if (!sessionId) {
        sessionId = `sid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        sessionStorage.setItem("innomentis_analytics_sid", sessionId);
      }

      try {
        await fetch(`${url}/rest/v1/store_events`, {
          method: "POST",
          headers: this._getAnonHeaders({
            "Content-Type": "application/json",
            "Prefer": "return=minimal"
          }),
          body: JSON.stringify({
            event_type: eventType,
            product_id: String(details.product_id || ""),
            product_name: String(details.product_name || ""),
            page_path: window.location.pathname || "",
            session_id: sessionId
          }),
          keepalive: true
        });
      } catch (e) {}
    }

    /**
     * Fetch recent storefront funnel events (Admin authenticated)
     */
    async fetchLiveEventsFromSupabase(days = 30) {
      const url = window.SUPABASE_URL;
      const key = window.SUPABASE_ANON_KEY;
      if (!url || !key) return [];

      try {
        const sinceIso = new Date(Date.now() - days * 86400000).toISOString();
        const headers = await this._getHeaders({ preferAdmin: true });
        const res = await fetch(
          `${url}/rest/v1/store_events?created_at=gte.${encodeURIComponent(sinceIso)}&select=event_type,product_id,product_name,session_id,created_at&order=created_at.desc&limit=2000`,
          { headers }
        );
        if (res.ok) {
          const rows = await res.json();
          return Array.isArray(rows) ? rows : [];
        }
      } catch (e) {
        console.warn("Supabase store_events fetch notice:", e);
      }
      return [];
    }
  }

  window.StoreDB = new StoreDatabase();
})();
