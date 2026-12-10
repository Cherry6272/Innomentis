document.addEventListener("DOMContentLoaded", () => {
  const body = document.body;

  // Forward Supabase recovery/signup redirect hashes if landed on a non-store page
  if (
    window.location.hash &&
    window.location.hash.includes("access_token=") &&
    (window.location.hash.includes("type=recovery") || window.location.hash.includes("type=signup")) &&
    !window.location.pathname.endsWith("store.html") &&
    !window.location.pathname.endsWith("admin.html")
  ) {
    window.location.href = `store.html${window.location.hash}`;
    return;
  }

  /* ==========================================================================
     1. STICKY NAVBAR SCROLL STATE & MOBILE TOGGLE
     ========================================================================== */
  const nav = document.querySelector(".main-nav");
  const navToggle = document.querySelector(".nav-toggle");
  const navLinks = document.querySelector(".nav-links");

  window.addEventListener("scroll", () => {
    if (window.scrollY > 30) {
      nav?.classList.add("scrolled");
    } else {
      nav?.classList.remove("scrolled");
    }
  });

  if (navToggle && navLinks) {
    navToggle.addEventListener("click", () => {
      navToggle.classList.toggle("is-open");
      navLinks.classList.toggle("mobile-open");
    });

    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navToggle.classList.remove("is-open");
        navLinks.classList.remove("mobile-open");
      });
    });
  }

  /* ==========================================================================
     2. MODAL SYSTEM (LEAD & ENQUIRY MODALS)
     ========================================================================== */
  const DEFAULT_MODAL_SELECTOR = "#lead-modal";

  const openModal = (modal) => {
    if (!modal) return;
    modal.classList.add("is-visible");
    modal.setAttribute("aria-hidden", "false");
    body.classList.add("modal-open");
  };

  const closeModal = (modal) => {
    if (!modal) return;
    modal.classList.remove("is-visible");
    modal.setAttribute("aria-hidden", "true");
    body.classList.remove("modal-open");
  };

  // Open modal triggers
  document.querySelectorAll("[data-modal-target]").forEach((trigger) => {
    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      const selector = trigger.getAttribute("data-modal-target") || DEFAULT_MODAL_SELECTOR;
      const modal = document.querySelector(selector);
      openModal(modal);
    });
  });

  // Close modal buttons / overlays
  document.querySelectorAll("[data-close]").forEach((closer) => {
    closer.addEventListener("click", () => {
      const modal = closer.closest(".lead-modal, .enquiry-modal");
      closeModal(modal);
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const activeModal = document.querySelector(".lead-modal.is-visible, .enquiry-modal.is-visible");
      if (activeModal) closeModal(activeModal);
    }
  });

  /* ==========================================================================
     3. INTERACTIVE TECH EXPERIENCE NODES (SENSE, THINK, BUILD, MOVE)
     ========================================================================== */
  const techNodeBtns = document.querySelectorAll(".tech-node-btn");
  const techDisplayTitle = document.getElementById("tech-display-title");
  const techDisplayDesc = document.getElementById("tech-display-desc");
  const techDisplayImg = document.getElementById("tech-display-img");

  const techNodeData = {
    sense: {
      title: "SENSE — Environmental Awareness & Perception",
      desc: "Robots use ultrasonic, infrared, optical, and touch sensors to gather real-time data from their physical environment, teaching students how machines perceive reality.",
      image: "images/1.jpg"
    },
    think: {
      title: "THINK — Algorithmic Logic & AI Decision Making",
      desc: "Microcontrollers and AI algorithms process sensor data in milliseconds. Students program conditional logic, loops, and decision trees to build smart autonomous systems.",
      image: "images/AI.jpg"
    },
    build: {
      title: "BUILD — Hands-On Hardware & Engineering",
      desc: "Students assemble modular chassis, gearing systems, circuits, and micro-actuators, transforming raw engineering principles into physical working prototypes.",
      image: "images/HOME 1.jpg"
    },
    move: {
      title: "MOVE — Actuation & Dynamic Robotics Execution",
      desc: "Motors and servos execute precise physical movements. Students test kinetic forces, speed control, and navigation algorithms to accomplish complex technological missions.",
      image: "images/3.jpg"
    }
  };

  techNodeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      techNodeBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      const nodeKey = btn.getAttribute("data-node");
      if (techNodeData[nodeKey] && techDisplayTitle) {
        techDisplayTitle.textContent = techNodeData[nodeKey].title;
        techDisplayDesc.textContent = techNodeData[nodeKey].desc;
        if (techDisplayImg) techDisplayImg.src = techNodeData[nodeKey].image;
      }
    });
  });

  /* ==========================================================================
     4. FAQ ACCORDION INTERACTIVITY
     ========================================================================== */
  const faqQuestions = document.querySelectorAll(".faq-question");

  faqQuestions.forEach((q) => {
    q.addEventListener("click", () => {
      const faqItem = q.closest(".faq-item");
      const isActive = faqItem.classList.contains("active");

      // Close all other items
      document.querySelectorAll(".faq-item").forEach((item) => {
        item.classList.remove("active");
      });

      if (!isActive) {
        faqItem.classList.add("active");
      }
    });
  });

  /* ==========================================================================
     5. LEAD, DEMO, CONTACT & NEWSLETTER FORM SUBMISSIONS
     ========================================================================== */
  const ENQUIRY_EMAIL = "contact@innomentis.in";
  const FORMSUBMIT_ENDPOINT = `https://formsubmit.co/ajax/${ENQUIRY_EMAIL}`;

  const collectFormFields = (form) => {
    const fields = {};
    const names = [];
    let emailVal = "";
    let phoneVal = "";

    form.querySelectorAll("input, select, textarea").forEach((el, idx) => {
      const value = (el.value || "").trim();
      if (!value) return;

      const labelSpan = el.closest("label")?.querySelector("span")?.textContent;
      const rawLabel = (labelSpan || el.placeholder || el.name || `field_${idx + 1}`)
        .replace(/\*/g, "")
        .trim();
      const key = rawLabel.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

      fields[rawLabel] = value;

      if (el.type === "email" && !emailVal) emailVal = value;
      if (el.type === "tel" && !phoneVal) phoneVal = value;
      if (key.includes("name") && !key.includes("school")) names.push(value);
    });

    return {
      fields,
      nameVal: names.join(" ") || "Parent/Student",
      emailVal,
      phoneVal
    };
  };

  const sendEnquiryEmail = async (subject, payload, replyTo) => {
    try {
      const body = {
        _subject: subject,
        _template: "table",
        _captcha: "false",
        page_url: window.location.href,
        ...payload
      };
      if (replyTo) body._replyto = replyTo;

      const response = await fetch(FORMSUBMIT_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify(body),
        keepalive: true
      });
      return response.ok;
    } catch (err) {
      console.warn("Enquiry email dispatch notice:", err);
      return false;
    }
  };

  document.querySelectorAll("form.lead-form, form.enquiry-form, form.contact-form").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const { fields, nameVal, emailVal, phoneVal } = collectFormFields(form);
      const submitBtn = form.querySelector("button[type='submit']");
      const originalText = submitBtn ? submitBtn.textContent : "";

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Sending Enquiry...";
      }

      const detailLines = Object.entries(fields)
        .map(([k, v]) => `${k}: ${v}`)
        .join(", ");
      const msg = `Hello Innomentis Team, I would like to book a demo/enquire about your robotics & AI programs. ${detailLines || `Name: ${nameVal}, Contact: ${phoneVal}`}`;
      const whatsappUrl = `https://wa.me/919035079177?text=${encodeURIComponent(msg)}`;

      // Open WhatsApp enquiry in new tab and deliver email enquiry to contact@innomentis.in
      window.open(whatsappUrl, "_blank");
      await sendEnquiryEmail(`New Website Enquiry — ${nameVal}`, fields, emailVal);

      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "✓ Enquiry Sent!";
        submitBtn.style.background = "linear-gradient(135deg, #10b981 0%, #059669 100%)";

        setTimeout(() => {
          submitBtn.textContent = originalText;
          submitBtn.style.background = "";
          form.reset();
          const activeModal = form.closest(".lead-modal, .enquiry-modal");
          if (activeModal) closeModal(activeModal);
        }, 2200);
      }
    });
  });

  document.querySelectorAll("form.footer-newsletter").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const emailInput = form.querySelector("input[type='email']");
      const subscriberEmail = emailInput ? emailInput.value.trim() : "";
      if (!subscriberEmail) return;

      const submitBtn = form.querySelector("button[type='submit']");
      const originalText = submitBtn ? submitBtn.textContent : "→";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "…";
      }

      await sendEnquiryEmail(
        "New Newsletter Subscription — Innomentis",
        { "Subscriber Email": subscriberEmail },
        subscriberEmail
      );

      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "✓";
        setTimeout(() => {
          submitBtn.textContent = originalText;
          form.reset();
        }, 2200);
      }
    });
  });

  /* ==========================================================================
     6. INTERSECTION OBSERVER FOR SCROLL REVEALS
     ========================================================================== */
  const revealTargets = document.querySelectorAll(
    ".pillar-card, .program-editorial-card, .value-card, .gallery-item, .journey-step, .stat-box, .course-card, .insight-card, .tier-card, .aiml-card"
  );

  const observerOptions = {
    threshold: 0.1,
    rootMargin: "0px 0px -40px 0px"
  };

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.style.opacity = "1";
        entry.target.style.transform = "translateY(0)";
        observer.unobserve(entry.target);
      }
    });
  }, observerOptions);

  revealTargets.forEach((el) => {
    el.style.opacity = "0";
    el.style.transform = "translateY(24px)";
    el.style.transition = "opacity 0.6s cubic-bezier(0.4, 0, 0.2, 1), transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)";
    observer.observe(el);
  });
});
