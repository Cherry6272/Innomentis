/**
 * INNOMENTIS ROBOTICS STORE — PRODUCTION CHECKOUT & UPI PAYMENT WORKFLOW
 * Validates live prices/stock, validates customer fields & UTR, compresses payment proofs,
 * auto-fills signed-in profiles, syncs orders to Supabase, and alerts contact@innomentis.in.
 */

(function () {
  const escapeHtml = (str) =>
    String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const compressImageToDataUrl = (file, maxWidth = 1000, quality = 0.78) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const img = new Image();
        img.onload = () => {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.onerror = () => resolve(evt.target.result);
        img.src = evt.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  document.addEventListener("DOMContentLoaded", async () => {
    const checkoutForm = document.getElementById("checkout-form");
    const orderItemsContainer = document.getElementById("checkout-items-list");
    const checkoutTotalEl = document.getElementById("checkout-total-val");
    const checkoutSubtotalEl = document.getElementById("checkout-subtotal-val");
    const upiIdDisplay = document.getElementById("upi-id-display");
    const qrContainer = document.getElementById("upi-qr-container");
    const screenshotInput = document.getElementById("payment_screenshot");
    const screenshotPreview = document.getElementById("screenshot-preview");
    const authBannerEl = document.getElementById("checkout-auth-banner");

    if (!checkoutForm) return;

    // 1. Fetch live catalog & store settings from Supabase before rendering prices/QR
    await Promise.all([
      window.StoreDB.fetchLiveCatalogFromSupabase(),
      window.StoreDB.fetchLiveSettingsFromSupabase()
    ]);

    const settings = window.StoreDB.getSettings();
    const rawCartItems = window.StoreCart ? window.StoreCart.getItems() : [];

    if (rawCartItems.length === 0) {
      alert("Your cart is currently empty. Redirecting to Robotics Store...");
      window.location.href = "store.html";
      return;
    }

    let validatedOrderPricing;
    try {
      validatedOrderPricing = window.StoreDB.validateCartItems(rawCartItems);
    } catch (err) {
      alert(err.message);
      window.location.href = "store.html";
      return;
    }

    const cartItems = validatedOrderPricing.items;
    const subtotal = validatedOrderPricing.subtotal;
    const totalAmount = validatedOrderPricing.total_amount;

    if (window.StoreDB?.trackStoreEvent) {
      window.StoreDB.trackStoreEvent("checkout_started", {
        product_id: cartItems.map((i) => i.product_id).join(","),
        product_name: `${cartItems.length} item(s) - ₹${totalAmount}`
      });
    }

    // 2. Customer Auth Gate + Auto-Fill
    const authGateEl = document.getElementById("checkout-auth-gate");
    const renderCheckoutAuthBanner = async () => {
      if (!window.StoreAuth) return;
      const session = await window.StoreAuth.getCustomerSession();
      if (session?.user) {
        if (authGateEl) authGateEl.style.display = "none";
        checkoutForm.style.display = "";
        const meta = session.user.user_metadata || {};
        if (authBannerEl) {
          authBannerEl.innerHTML = `
            <span>✓ Signed in as <strong>${escapeHtml(session.user.email)}</strong> — your shipping details are auto-filled.</span>
            <button type="button" class="btn small secondary" onclick="window.StoreCart.openAccountModal('account')">My Account &amp; Orders</button>
          `;
        }
        const fillIfEmpty = (id, val) => {
          const el = document.getElementById(id);
          if (el && !el.value && val) el.value = val;
        };
        fillIfEmpty("customer_name", meta.full_name);
        fillIfEmpty("guardian_name", meta.guardian_name);
        fillIfEmpty("email", session.user.email);
        fillIfEmpty("phone", meta.phone);
        fillIfEmpty("school", meta.school);
        fillIfEmpty("address", meta.address);
        fillIfEmpty("city", meta.city);
        fillIfEmpty("state", meta.state);
        fillIfEmpty("pincode", meta.pincode);
      } else {
        if (authGateEl) authGateEl.style.display = "block";
        checkoutForm.style.display = "none";
        if (authBannerEl) {
          authBannerEl.innerHTML = `
            <span><strong>Sign in required</strong> to place an order and view order status.</span>
            <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
              <button type="button" class="btn small primary" onclick="window.StoreCart.openAccountModal('signin')">Sign In</button>
              <button type="button" class="btn small secondary" onclick="window.StoreCart.openAccountModal('signup')">Create Account</button>
              <button type="button" class="btn small secondary" onclick="window.StoreCart.openAccountModal('forgot')">Forgot Password?</button>
            </div>
          `;
        }
      }
    };

    await renderCheckoutAuthBanner();
    window.addEventListener("innomentis:auth-changed", renderCheckoutAuthBanner);

    // 3. Render Authoritative Order Summary
    if (orderItemsContainer) {
      orderItemsContainer.innerHTML = cartItems
        .map(
          (item) => `
          <div class="summary-item-row">
            <div class="summary-item-info">
              <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.product_name)}" class="summary-item-thumb" />
              <div>
                <h5 class="summary-item-name">${escapeHtml(item.product_name)}</h5>
                <span class="summary-item-meta">Qty: ${item.quantity} × ₹${item.price.toLocaleString("en-IN")}</span>
              </div>
            </div>
            <div class="summary-item-price">₹${(item.quantity * item.price).toLocaleString("en-IN")}</div>
          </div>
        `
        )
        .join("");
    }

    if (checkoutSubtotalEl) checkoutSubtotalEl.textContent = `₹${subtotal.toLocaleString("en-IN")}`;
    if (checkoutTotalEl) checkoutTotalEl.textContent = `₹${totalAmount.toLocaleString("en-IN")}`;

    // 4. Display Live Configurable UPI Details & Dynamic QR Code
    const upiId = settings.upi_id || "innomentis@upi";
    const upiName = encodeURIComponent(settings.upi_name || "Innomentis Robotics");

    if (upiIdDisplay) {
      upiIdDisplay.textContent = upiId;
    }

    if (qrContainer) {
      const upiUri = `upi://pay?pa=${upiId}&pn=${upiName}&am=${totalAmount}&cu=INR&tn=Innomentis%20Robotics%20Order`;
      const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiUri)}`;

      qrContainer.innerHTML = `
        <div class="qr-box">
          <img src="${qrApiUrl}" alt="UPI Payment QR Code" class="upi-qr-image" />
          <p class="qr-caption">Scan with GPay, PhonePe, Paytm, or BHIM</p>
          <span class="qr-amount-badge">Amount: ₹${totalAmount.toLocaleString("en-IN")}</span>
          <div style="margin-top: 0.75rem;">
            <a href="${upiUri}" class="btn small secondary">Open in UPI App ↗</a>
          </div>
        </div>
      `;
    }

    // 5. Copy UPI ID
    const copyUpiBtn = document.getElementById("copy-upi-btn");
    if (copyUpiBtn) {
      copyUpiBtn.addEventListener("click", () => {
        navigator.clipboard.writeText(upiId).then(() => {
          copyUpiBtn.textContent = "✓ Copied!";
          setTimeout(() => {
            copyUpiBtn.textContent = "Copy UPI ID";
          }, 2000);
        });
      });
    }

    // 6. Compressed Screenshot Preview
    let screenshotBase64 = "";
    if (screenshotInput) {
      screenshotInput.addEventListener("change", async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > 8 * 1024 * 1024) {
          alert("File size exceeds 8MB limit. Please upload a smaller image.");
          screenshotInput.value = "";
          return;
        }
        try {
          screenshotBase64 = await compressImageToDataUrl(file);
          if (screenshotPreview) {
            screenshotPreview.innerHTML = `
              <div class="preview-box">
                <img src="${screenshotBase64}" alt="Payment Screenshot Preview" />
                <span>✓ Screenshot attached &amp; optimized</span>
              </div>
            `;
          }
        } catch (err) {
          alert("Could not read screenshot image. Please try another file.");
        }
      });
    }

    // 7. Submit & Validate Order
    let isSubmitting = false;
    checkoutForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (isSubmitting) return;

      const errorBox = document.getElementById("checkout-error-banner");
      const showError = (msg) => {
        if (errorBox) {
          errorBox.textContent = msg;
          errorBox.style.display = "block";
          errorBox.scrollIntoView({ behavior: "smooth", block: "center" });
        } else {
          alert(msg);
        }
      };
      if (errorBox) errorBox.style.display = "none";

      const activeSession = window.StoreAuth ? await window.StoreAuth.getCustomerSession() : null;
      if (!activeSession?.user) {
        showError("Please sign in or create an account before submitting your order.");
        if (window.StoreCart) window.StoreCart.openAccountModal("signin");
        return;
      }

      const studentName = document.getElementById("customer_name")?.value.trim();
      const guardianName = document.getElementById("guardian_name")?.value.trim();
      const email = document.getElementById("email")?.value.trim();
      const phone = document.getElementById("phone")?.value.trim();
      const school = document.getElementById("school")?.value.trim();
      const address = document.getElementById("address")?.value.trim();
      const city = document.getElementById("city")?.value.trim();
      const state = document.getElementById("state")?.value.trim();
      const pincode = document.getElementById("pincode")?.value.trim();
      const transactionId = document.getElementById("transaction_id")?.value.trim();
      const termsChecked = document.getElementById("terms_accepted")?.checked ?? true;

      if (!studentName || !guardianName || !email || !phone || !address || !city || !state || !pincode || !transactionId) {
        showError("Please complete all required fields including your Transaction ID / UTR Number.");
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError("Please enter a valid email address for order updates.");
        return;
      }

      const digitsOnlyPhone = phone.replace(/\D/g, "");
      if (digitsOnlyPhone.length < 10 || digitsOnlyPhone.length > 13) {
        showError("Please enter a valid 10-digit Indian mobile / WhatsApp number.");
        return;
      }

      if (!/^\d{6}$/.test(pincode)) {
        showError("Please enter a valid 6-digit Indian delivery pincode.");
        return;
      }

      if (!/^[a-zA-Z0-9_-]{8,32}$/.test(transactionId)) {
        showError("Please enter a valid UPI Transaction ID / UTR Number (8–32 alphanumeric characters).");
        return;
      }

      if (!termsChecked) {
        showError("Please confirm the order verification & shipping terms before submitting.");
        return;
      }

      isSubmitting = true;
      const submitBtn = document.getElementById("submit-order-btn");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Verifying & Submitting Order...";
      }

      try {
        const newOrder = await window.StoreDB.createOrder({
          customer_name: studentName,
          guardian_name: guardianName,
          email: email,
          phone: phone,
          school: school,
          address: address,
          city: city,
          state: state,
          pincode: pincode,
          transaction_id: transactionId,
          payment_screenshot: screenshotBase64,
          items: cartItems
        });

        // Save shipping profile for signed-in customers
        if (window.StoreAuth) {
          await window.StoreAuth.updateCustomerProfile({
            full_name: studentName,
            guardian_name: guardianName,
            phone: phone,
            school: school,
            address: address,
            city: city,
            state: state,
            pincode: pincode
          });
        }

        if (window.StoreDB?.trackStoreEvent) {
          window.StoreDB.trackStoreEvent("order_placed", {
            product_id: newOrder.order_id,
            product_name: `₹${newOrder.total_amount}`
          });
        }

        if (window.StoreCart) {
          window.StoreCart.clearCart();
        }

        window.location.href = `order-confirmation.html?id=${encodeURIComponent(newOrder.order_id)}`;
      } catch (err) {
        isSubmitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Submit Order for Verification →";
        }
        showError(err.message || "Could not submit your order. Please try again.");
      }
    });
  });
})();
