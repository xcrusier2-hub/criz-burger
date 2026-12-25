/* =========================================================
   QUEEN BURGER — CHECKOUT
   Validates the delivery form, saves the order on the
   server, and opens WhatsApp with the complete order.
   ========================================================= */
(function () {
  "use strict";

  var DETAILS_KEY = "queen-checkout-details-v1";
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var CFG = window.QUEEN_CONFIG || {};
  var currency = CFG.currency || "ETB";

  var FIELDS = {
    name: { input: "#coName", error: "#errName" },
    phone: { input: "#coPhone", error: "#errPhone" },
    address: { input: "#coAddress", error: "#errAddress" },
    notes: { input: "#coNotes", error: "#errNotes" }
  };

  var step = "form";
  var busy = false;

  function money(n) {
    if (window.QUEEN_CART && window.QUEEN_CART.money) return window.QUEEN_CART.money(n);
    return currency + " " + (Number(n) || 0).toLocaleString("en-US");
  }
  function escapeHTML(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function cleanText(v) {
    return String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  }
  function getCart() {
    return (window.QUEEN_CART && window.QUEEN_CART.get) ? window.QUEEN_CART.get() : { lines: [], count: 0, total: 0 };
  }
  function showError(sel, msg) {
    var el = $(sel);
    if (!el) return;
    el.textContent = msg || "";
    el.classList.toggle("show", !!msg);
  }
  function scrollTop() {
    try { window.scrollTo({ top: 180, behavior: "smooth" }); } catch (e) { window.scrollTo(0, 180); }
  }

  /* ---------- Summary ---------- */
  function renderSummary() {
    var box = $("#checkoutSummary");
    if (!box) return;
    var d = getCart();
    if (!d.lines.length) {
      box.innerHTML =
        '<div class="cart-empty">' +
          "<p><strong>Your cart is empty.</strong><br>Add a burger and make it a big day.</p>" +
          '<a class="btn btn-yellow btn-sm" href="menu.html">Browse Menu</a>' +
        "</div>";
      return;
    }
    box.innerHTML =
      '<div class="co-lines">' +
      d.lines.map(function (l) {
        return (
          '<div class="co-line">' +
            '<img src="' + l.item.image + '" alt="">' +
            "<div>" +
              '<p class="co-line-name">' + escapeHTML(l.item.name) + "</p>" +
              '<p class="co-line-price">' + money(l.item.price) + " each</p>" +
              '<div class="qty">' +
                '<button type="button" data-co-qty="-1" data-id="' + l.item.id + '" aria-label="Decrease quantity">−</button>' +
                "<span>" + l.qty + "</span>" +
                '<button type="button" data-co-qty="1" data-id="' + l.item.id + '" aria-label="Increase quantity">+</button>' +
              "</div>" +
            "</div>" +
            '<div class="co-line-side">' +
              '<span class="co-line-total">' + money(l.lineTotal) + "</span>" +
              '<button type="button" class="co-remove" data-co-remove data-id="' + l.item.id + '">Remove</button>' +
            "</div>" +
          "</div>"
        );
      }).join("") +
      "</div>" +
      '<div class="summary-row"><span>Items</span><span>' + d.count + "</span></div>" +
      '<div class="summary-row"><span>Subtotal</span><span>' + money(d.total) + "</span></div>" +
      '<div class="summary-row summary-total"><span>Total</span><span>' + money(d.total) + "</span></div>" +
      '<p class="summary-note">All prices are in ' + escapeHTML(currency) + ". Delivery or pickup details are confirmed by the restaurant on WhatsApp.</p>";
  }

  /* ---------- Validation (same rules as the server) ---------- */
  function collect() {
    return {
      name: cleanText($("#coName") ? $("#coName").value : ""),
      phone: cleanText($("#coPhone") ? $("#coPhone").value : ""),
      address: cleanText($("#coAddress") ? $("#coAddress").value : ""),
      notes: cleanText($("#coNotes") ? $("#coNotes").value : "")
    };
  }
  function validate(c, cart) {
    var errors = {};
    if (c.name.length < 2) errors.name = "Enter your full name (at least 2 characters).";
    else if (c.name.length > 80) errors.name = "Name must be 80 characters or less.";

    var digits = c.phone.replace(/\D/g, "");
    if (!c.phone) errors.phone = "Enter your phone number.";
    else if (!/^[0-9+()\-\s]+$/.test(c.phone)) errors.phone = "Phone number can contain only digits, spaces, +, -, ( and ).";
    else if (digits.length < 7 || digits.length > 15) errors.phone = "Enter a valid phone number (7 to 15 digits).";

    if (c.address.length < 5) errors.address = "Enter your delivery address (at least 5 characters).";
    else if (c.address.length > 300) errors.address = "Address must be 300 characters or less.";

    if (c.notes.length > 500) errors.notes = "Notes must be 500 characters or less.";

    if (!cart.lines.length) errors.items = "Your cart is empty. Add at least one item before checkout.";
    else if (cart.lines.length > 40) errors.items = "Too many different items in one order. Please call the restaurant.";

    return errors;
  }
  function clearErrors() {
    Object.keys(FIELDS).forEach(function (k) {
      var input = $(FIELDS[k].input);
      var err = $(FIELDS[k].error);
      if (input) input.closest(".field").classList.remove("invalid");
      if (err) err.textContent = "";
    });
    showError("#errItems", "");
    showError("#checkoutError", "");
    showError("#reviewError", "");
  }
  function showFieldErrors(errors) {
    Object.keys(FIELDS).forEach(function (k) {
      var input = $(FIELDS[k].input);
      var err = $(FIELDS[k].error);
      if (!input || !err) return;
      var field = input.closest(".field");
      if (errors[k]) { field.classList.add("invalid"); err.textContent = errors[k]; }
      else { field.classList.remove("invalid"); err.textContent = ""; }
    });
    showError("#errItems", errors.items || "");
  }
  function focusFirstError(errors) {
    var order = ["name", "phone", "address", "notes"];
    for (var i = 0; i < order.length; i++) {
      if (errors[order[i]]) {
        var input = $(FIELDS[order[i]].input);
        if (input) { input.focus(); return; }
      }
    }
    var box = $("#orderCard");
    if (box && box.scrollIntoView) box.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  /* ---------- Steps ---------- */
  function setStep(next) {
    step = next;
    var form = $("#checkoutForm");
    var review = $("#reviewPanel");
    var card = $("#checkoutCard");
    var success = $("#orderSuccess");
    var orderCard = $("#orderCard");
    if (form) form.hidden = next !== "form";
    if (review) review.hidden = next !== "review";
    if (card) card.hidden = next === "success";
    if (success) success.hidden = next !== "success";
    if (orderCard) orderCard.hidden = next === "success";
  }

  function saveDetails(c) {
    try { localStorage.setItem(DETAILS_KEY, JSON.stringify(c)); } catch (e) { /* storage blocked */ }
  }
  function restoreDetails() {
    try {
      var raw = JSON.parse(localStorage.getItem(DETAILS_KEY) || "null");
      if (!raw || typeof raw !== "object") return;
      Object.keys(FIELDS).forEach(function (k) {
        var input = $(FIELDS[k].input);
        if (input && typeof raw[k] === "string") input.value = raw[k];
      });
    } catch (e) { /* ignore */ }
  }

  function renderReview(c, cart) {
    var cust = $("#reviewCustomer");
    var items = $("#reviewItems");
    var total = $("#reviewTotal");
    if (cust) {
      cust.innerHTML =
        "<h3>Delivery Details</h3>" +
        '<div class="review-meta">' +
          "<p><strong>" + escapeHTML(c.name) + "</strong></p>" +
          "<p>Phone: " + escapeHTML(c.phone) + "</p>" +
          "<p>Address: " + escapeHTML(c.address) + "</p>" +
          "<p>Notes: " + escapeHTML(c.notes || "None") + "</p>" +
        "</div>";
    }
    if (items) {
      items.innerHTML =
        "<h3>Order Items</h3>" +
        '<ul class="review-list">' +
        cart.lines.map(function (l) {
          return "<li><span>" + l.qty + " × " + escapeHTML(l.item.name) + "</span><b>" + money(l.lineTotal) + "</b></li>";
        }).join("") +
        "</ul>" +
        '<div class="summary-row" style="margin-top:10px"><span>Items</span><span>' + cart.count + "</span></div>";
    }
    if (total) total.textContent = money(cart.total);
  }

  function goReview() {
    var cart = getCart();
    var c = collect();
    var errors = validate(c, cart);
    clearErrors();
    showFieldErrors(errors);
    if (Object.keys(errors).length) {
      focusFirstError(errors);
      return;
    }
    saveDetails(c);
    renderReview(c, cart);
    setStep("review");
    scrollTop();
  }

  /* ---------- Place order ---------- */
  function resetConfirmBtn() {
    var btn = $("#confirmBtn");
    if (btn) { btn.disabled = false; btn.textContent = "Confirm & Continue to WhatsApp"; }
  }

  function placeOrder() {
    if (busy) return;
    var cart = getCart();
    var c = collect();
    var errors = validate(c, cart);
    showError("#reviewError", "");
    if (errors.items) {
      showError("#reviewError", errors.items);
      clearErrors();
      setStep("form");
      renderSummary();
      focusFirstError(errors);
      return;
    }
    if (Object.keys(errors).length) {
      clearErrors();
      showFieldErrors(errors);
      setStep("form");
      focusFirstError(errors);
      return;
    }

    busy = true;
    var btn = $("#confirmBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Placing Order..."; }

    /* Open a tab now so the browser does not block WhatsApp after the request. */
    var waWin = null;
    try { waWin = window.open("about:blank", "_blank"); } catch (e) { waWin = null; }

    fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        customer: c,
        items: cart.lines.map(function (l) { return { id: l.item.id, qty: l.qty }; })
      })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { ok: res.ok, status: res.status, data: data };
      });
    }).then(function (r) {
      if (!r.ok) {
        if (waWin && !waWin.closed) { try { waWin.close(); } catch (e) { /* ignore */ } }
        busy = false;
        resetConfirmBtn();
        var errs = r.data && r.data.errors;
        if (errs && errs.items) {
          clearErrors();
          setStep("form");
          renderSummary();
          showError("#errItems", errs.items);
          focusFirstError(errs);
          return;
        }
        if (errs) {
          clearErrors();
          showFieldErrors(errs);
          setStep("form");
          focusFirstError(errs);
          return;
        }
        setStep("review");
        showError("#reviewError", (r.data && r.data.error) || "We could not place your order. Please try again.");
        return;
      }
      busy = false;
      resetConfirmBtn();
      showSuccess(r.data, waWin);
    }).catch(function () {
      if (waWin && !waWin.closed) { try { waWin.close(); } catch (e) { /* ignore */ } }
      busy = false;
      resetConfirmBtn();
      setStep("review");
      showError("#reviewError", "Network problem. Check your connection and try again.");
    });
  }

  function showSuccess(data, waWin) {
    var order = data.order;
    var waUrl = data.whatsappUrl;
    var nameEl = $("#successName");
    var idEl = $("#successOrderId");
    var totalEl = $("#successTotal");
    var badge = $("#successStatus");
    var itemsEl = $("#successItems");
    var waBtn = $("#waSendBtn");

    if (nameEl) nameEl.textContent = order.customer.name;
    if (idEl) idEl.textContent = order.id;
    if (totalEl) totalEl.textContent = money(order.total);
    if (badge) {
      badge.setAttribute("data-status", order.status);
      badge.textContent = order.statusLabel || "Pending";
    }
    if (itemsEl) {
      itemsEl.innerHTML = '<ul class="review-list">' + order.items.map(function (it) {
        return "<li><span>" + it.qty + " × " + escapeHTML(it.name) + "</span><b>" + money(it.lineTotal) + "</b></li>";
      }).join("") + "</ul>";
    }
    if (waBtn) waBtn.href = waUrl;

    setStep("success");
    if (window.QUEEN_CART && window.QUEEN_CART.clear) window.QUEEN_CART.clear(true);
    scrollTop();

    if (waWin && !waWin.closed) {
      try { waWin.opener = null; waWin.location.href = waUrl; }
      catch (e) { try { window.open(waUrl, "_blank", "noopener"); } catch (e2) { /* ignore */ } }
    } else {
      try { window.open(waUrl, "_blank", "noopener"); } catch (e) { /* user presses the button */ }
    }
  }

  /* ---------- Events ---------- */
  function bind() {
    var form = $("#checkoutForm");
    if (form) form.addEventListener("submit", function (e) { e.preventDefault(); goReview(); });

    var reviewBtn = $("#reviewBtn");
    if (reviewBtn) reviewBtn.addEventListener("click", goReview);

    var confirmBtn = $("#confirmBtn");
    if (confirmBtn) confirmBtn.addEventListener("click", placeOrder);

    var editBtn = $("#editBtn");
    if (editBtn) editBtn.addEventListener("click", function () { setStep("form"); scrollTop(); });

    document.addEventListener("click", function (e) {
      var t = e.target;
      var q = t.closest("[data-co-qty]");
      if (q) {
        if (window.QUEEN_CART) window.QUEEN_CART.changeQty(q.getAttribute("data-id"), parseInt(q.getAttribute("data-co-qty"), 10));
        return;
      }
      var rm = t.closest("[data-co-remove]");
      if (rm) {
        if (window.QUEEN_CART) window.QUEEN_CART.remove(rm.getAttribute("data-id"));
        return;
      }
    });

    window.addEventListener("queen:cart-change", function () {
      if (step === "form") renderSummary();
    });

    Object.keys(FIELDS).forEach(function (k) {
      var input = $(FIELDS[k].input);
      if (!input) return;
      input.addEventListener("input", function () {
        input.closest(".field").classList.remove("invalid");
        var err = $(FIELDS[k].error);
        if (err) err.textContent = "";
        showError("#checkoutError", "");
      });
    });
  }

  function init() {
    if (!$("#checkoutForm")) return;
    restoreDetails();
    bind();
    renderSummary();
    setStep("form");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
