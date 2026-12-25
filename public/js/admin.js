/* =========================================================
   QUEEN BURGER — ADMIN ORDERS DASHBOARD
   Login, list incoming orders, change order status.
   ========================================================= */
(function () {
  "use strict";

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var CFG = window.QUEEN_CONFIG || {};
  var REFRESH_MS = 15000;
  var DEFAULT_STATUSES = [
    { id: "pending", label: "Pending" },
    { id: "confirmed", label: "Confirmed" },
    { id: "preparing", label: "Preparing" },
    { id: "ready", label: "Ready" },
    { id: "delivered", label: "Delivered" }
  ];

  var state = {
    filter: "all",
    orders: [],
    counts: {},
    statuses: DEFAULT_STATUSES,
    timer: null,
    loading: false,
    saving: 0,
    messageTimer: null
  };

  function escapeHTML(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function money(n, cur) {
    return (cur || "ETB") + " " + (Number(n) || 0).toLocaleString("en-US");
  }
  function formatDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function show(el, on) { if (el) el.hidden = !on; }
  function showError(sel, msg) {
    var el = $(sel);
    if (!el) return;
    el.textContent = msg || "";
    el.classList.toggle("show", !!msg);
  }
  function setMessage(msg) {
    var el = $("#adminMessage");
    if (!el) return;
    el.textContent = msg || "";
    el.classList.toggle("show", !!msg);
    if (state.messageTimer) clearTimeout(state.messageTimer);
    if (msg) state.messageTimer = setTimeout(function () { el.classList.remove("show"); }, 5000);
  }

  function api(path, opts) {
    var options = Object.assign({ credentials: "same-origin", headers: { "Content-Type": "application/json" } }, opts || {});
    return fetch(path, options).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { ok: res.ok, status: res.status, data: data };
      });
    });
  }

  /* ---------- Screens ---------- */
  function stopTimer() {
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
  }
  function showLogin(message) {
    stopTimer();
    show($("#adminApp"), false);
    show($("#adminLogin"), true);
    showError("#loginError", message || "");
    var pwd = $("#adminPassword");
    if (pwd) pwd.value = "";
  }
  function enterApp() {
    show($("#adminLogin"), false);
    show($("#adminApp"), true);
    showError("#loginError", "");
    setMessage("");
    loadOrders();
    loadPromo();
    stopTimer();
    state.timer = setInterval(function () {
      if (canAutoRefresh()) loadOrders();
    }, REFRESH_MS);
  }
  function canAutoRefresh() {
    if (document.hidden || state.loading || state.saving) return false;
    var active = document.activeElement;
    if (active && active.matches && active.matches("[data-status-select]")) return false;
    return true;
  }

  /* ---------- Data ---------- */
  function loadOrders() {
    if (state.loading) return;
    state.loading = true;
    var url = "/api/admin/orders" + (state.filter !== "all" ? "?status=" + encodeURIComponent(state.filter) : "");
    api(url).then(function (r) {
      state.loading = false;
      if (r.status === 401) { showLogin("Your session ended. Please log in again."); return; }
      if (!r.ok) { showError("#adminError", (r.data && r.data.error) || "Could not load orders."); return; }
      showError("#adminError", "");
      state.orders = r.data.orders || [];
      state.counts = r.data.counts || {};
      if (Array.isArray(r.data.statuses) && r.data.statuses.length) state.statuses = r.data.statuses;
      var u = $("#adminUpdated");
      if (u) {
        u.textContent = "Last updated: " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) +
          " · Refreshes every 15 seconds";
      }
      renderStats();
      renderOrders();
    }).catch(function () {
      state.loading = false;
      showError("#adminError", "Cannot reach the server. Check that the order server is running.");
    });
  }

  /* ---------- Rendering ---------- */
  function renderStats() {
    var box = $("#adminStats");
    if (!box) return;
    var total = 0;
    state.statuses.forEach(function (s) { total += Number(state.counts[s.id] || 0); });
    var allOn = state.filter === "all";
    var html =
      '<button type="button" class="stat-filter' + (allOn ? " active" : "") + '" data-filter-status="all" aria-pressed="' + allOn + '">All <b>' + total + "</b></button>";
    html += state.statuses.map(function (s) {
      var n = Number(state.counts[s.id] || 0);
      var on = state.filter === s.id;
      return '<button type="button" class="stat-filter' + (on ? " active" : "") + '" data-filter-status="' + escapeHTML(s.id) + '" aria-pressed="' + on + '">' +
        escapeHTML(s.label) + " <b>" + n + "</b></button>";
    }).join("");
    box.innerHTML = html;
  }

  function orderHTML(o) {
    var statusOptions = state.statuses.map(function (s) {
      return '<option value="' + escapeHTML(s.id) + '"' + (s.id === o.status ? " selected" : "") + ">" + escapeHTML(s.label) + "</option>";
    }).join("");
    var rows = (o.items || []).map(function (it) {
      return "<tr><td>" + escapeHTML(it.name) + '</td><td class="num">' + it.qty +
        '</td><td class="num">' + money(it.unitPrice, o.currency) +
        '</td><td class="num">' + money(it.lineTotal, o.currency) + "</td></tr>";
    }).join("");
    var telHref = "tel:" + String(o.customer.phone || "").replace(/[^\d+]/g, "");
    return (
      '<article class="admin-order" data-order-id="' + escapeHTML(o.id) + '">' +
        '<div class="order-head">' +
          '<div class="order-head-left">' +
            '<span class="order-id-chip">' + escapeHTML(o.id) + "</span>" +
            '<span class="order-time">' + escapeHTML(formatDate(o.createdAt)) + "</span>" +
          "</div>" +
          '<span class="status-badge" data-status="' + escapeHTML(o.status) + '" data-order-badge>' + escapeHTML(o.statusLabel || o.status) + "</span>" +
        "</div>" +
        '<div class="order-customer">' +
          '<div class="order-field"><span>Customer</span><strong>' + escapeHTML(o.customer.name) + "</strong></div>" +
          '<div class="order-field"><span>Phone</span><a href="' + escapeHTML(telHref) + '">' + escapeHTML(o.customer.phone) + "</a></div>" +
          '<div class="order-field wide"><span>Delivery Address</span><p>' + escapeHTML(o.customer.address) + "</p></div>" +
          (o.customer.notes ? '<div class="order-field wide"><span>Order Notes</span><p>' + escapeHTML(o.customer.notes) + "</p></div>" : "") +
        "</div>" +
        '<div class="order-table-wrap"><table class="order-table">' +
          '<thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Total</th></tr></thead>' +
          "<tbody>" + rows + "</tbody>" +
          '<tfoot><tr><td colspan="3">Order Total</td><td class="num">' + money(o.total, o.currency) + "</td></tr></tfoot>" +
        "</table></div>" +
        '<div class="order-actions">' +
          '<label for="status-' + escapeHTML(o.id) + '">Status</label>' +
          '<select id="status-' + escapeHTML(o.id) + '" data-status-select data-order-id="' + escapeHTML(o.id) + '">' + statusOptions + "</select>" +
          '<span class="order-saved" data-order-saved aria-live="polite"></span>' +
        "</div>" +
      "</article>"
    );
  }

  function renderOrders() {
    var box = $("#ordersList");
    if (!box) return;
    if (!state.orders.length) {
      box.innerHTML =
        '<div class="orders-empty">' +
          "<strong>No orders here yet</strong>" +
          (state.filter === "all"
            ? "New orders from the website appear on this page."
            : "No orders with this status right now.") +
        "</div>";
      return;
    }
    box.innerHTML = state.orders.map(orderHTML).join("");
  }

  /* ---------- Promotional video ---------- */
  var promo = { current: null, selectedFile: null, objectUrl: null, uploading: false };

  function promoVideo() { return $("#adminPromoVideo"); }
  function promoUrl(p) {
    if (!p || !p.url) return "";
    return p.updatedAt ? p.url + "?v=" + encodeURIComponent(String(Date.parse(p.updatedAt) || Date.now())) : p.url;
  }
  function formatBytes(n) {
    var num = Number(n) || 0;
    if (num >= 1024 * 1024) return (num / (1024 * 1024)).toFixed(1) + " MB";
    if (num >= 1024) return Math.round(num / 1024) + " KB";
    return num + " B";
  }
  function setPromoStatus(msg, isError) {
    var el = $("#promoStatus");
    if (!el) return;
    el.textContent = msg || "";
    el.classList.toggle("error", !!isError);
  }
  function setPreviewBtn() {
    var video = promoVideo();
    var btn = $("#promoPreviewBtn");
    if (!video || !btn) return;
    var playing = !video.paused && !video.ended;
    btn.textContent = playing ? "Pause Preview" : "Preview Video";
    btn.setAttribute("aria-pressed", playing ? "true" : "false");
  }
  function refreshPromoMeta() {
    var video = promoVideo();
    var meta = $("#promoFileMeta");
    if (!video || !meta) return;
    if (video.readyState >= 1 && video.videoWidth) {
      meta.textContent = video.videoWidth + "×" + video.videoHeight + " · " + Number(video.duration || 0).toFixed(1) + " s";
    }
  }
  function setPreviewSrc(url) {
    var video = promoVideo();
    if (!video) return;
    try { video.pause(); } catch (e) { /* ignore */ }
    if (url) video.src = url; else video.removeAttribute("src");
    try { video.load(); } catch (e) { /* ignore */ }
    setPreviewBtn();
  }
  function clearPromoSelection() {
    if (promo.objectUrl) { try { URL.revokeObjectURL(promo.objectUrl); } catch (e) { /* ignore */ } promo.objectUrl = null; }
    promo.selectedFile = null;
    var input = $("#promoFileInput");
    if (input) {
      input.value = "";
      var field = input.closest(".field");
      if (field) field.classList.remove("invalid");
    }
    var err = $("#promoFileError");
    if (err) err.textContent = "";
    var cancel = $("#promoCancelBtn");
    if (cancel) cancel.hidden = true;
    var save = $("#promoSaveBtn");
    if (save) save.textContent = "Save Changes";
  }
  function showPromo(p) {
    promo.current = p;
    clearPromoSelection();
    var name = $("#promoFileName");
    if (name) {
      name.textContent = p && p.fileName ? p.fileName : "queen-burger-promo.mp4";
      name.setAttribute("title", p && p.url ? p.url : "");
    }
    var meta = $("#promoFileMeta");
    if (meta) meta.textContent = "";
    setPromoStatus("", false);
    showError("#promoError", "");
    setPreviewSrc(promoUrl(p));
  }
  function loadPromo() {
    api("/api/promo").then(function (r) {
      if (r.ok && r.data && r.data.promo) showPromo(r.data.promo);
    }).catch(function () { /* keep current preview */ });
  }
  function choosePromoFile() {
    var input = $("#promoFileInput");
    var err = $("#promoFileError");
    var field = input ? input.closest(".field") : null;
    var cancel = $("#promoCancelBtn");
    var save = $("#promoSaveBtn");
    var file = input && input.files && input.files[0] ? input.files[0] : null;
    if (field) field.classList.remove("invalid");
    if (err) err.textContent = "";
    showError("#promoError", "");
    setPromoStatus("", false);
    if (!file) {
      clearPromoSelection();
      setPreviewSrc(promoUrl(promo.current));
      var curName = $("#promoFileName");
      if (curName && promo.current && promo.current.fileName) curName.textContent = promo.current.fileName;
      var curMeta = $("#promoFileMeta");
      if (curMeta) curMeta.textContent = "";
      return;
    }
    var nameOk = /\.(mp4|webm)$/i.test(file.name);
    var typeOk = !file.type || file.type === "video/mp4" || file.type === "video/webm";
    if (!nameOk || !typeOk) {
      clearPromoSelection();
      if (field) field.classList.add("invalid");
      if (err) err.textContent = "Choose an MP4 or WebM video file.";
      return;
    }
    if (file.size > 80 * 1024 * 1024) {
      clearPromoSelection();
      if (field) field.classList.add("invalid");
      if (err) err.textContent = "The file is too large. The maximum size is 80 MB.";
      return;
    }
    clearPromoSelection();
    promo.selectedFile = file;
    promo.objectUrl = URL.createObjectURL(file);
    if (cancel) cancel.hidden = false;
    if (save) save.textContent = "Save Changes (1 new video)";
    var name = $("#promoFileName");
    if (name) name.textContent = file.name;
    var meta = $("#promoFileMeta");
    if (meta) meta.textContent = "New file · " + formatBytes(file.size) + " · not saved yet";
    setPromoStatus("New video selected. Press Save Changes to put it on the homepage.", false);
    setPreviewSrc(promo.objectUrl);
  }
  function savePromo() {
    if (promo.uploading) return;
    showError("#promoError", "");
    if (!promo.selectedFile) {
      setPromoStatus("Choose a new video file first, then press Save Changes.", true);
      return;
    }
    var file = promo.selectedFile;
    var saveBtn = $("#promoSaveBtn");
    promo.uploading = true;
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Saving..."; }
    setPromoStatus("Uploading " + file.name + " (" + formatBytes(file.size) + ")...", false);
    var type = file.type || (/\.webm$/i.test(file.name) ? "video/webm" : "video/mp4");
    fetch("/api/admin/promo", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": type, "X-File-Name": encodeURIComponent(file.name) },
      body: file
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        return { ok: res.ok, status: res.status, data: data };
      });
    }).then(function (r) {
      promo.uploading = false;
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Save Changes"; }
      if (r.status === 401) { showLogin("Your session ended. Please log in again."); return; }
      if (!r.ok || !r.data.promo) {
        setPromoStatus("", false);
        showError("#promoError", (r.data && r.data.error) || "Could not save the new video. Try again.");
        return;
      }
      showPromo(r.data.promo);
      setPromoStatus("Saved. The homepage now plays this video.", false);
      setMessage("Promotional video updated.");
    }).catch(function () {
      promo.uploading = false;
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Save Changes"; }
      showError("#promoError", "Network problem. Check your connection and try again.");
    });
  }

  /* ---------- Status update ---------- */
  function changeStatus(select) {
    var id = select.getAttribute("data-order-id");
    var status = select.value;
    var card = select.closest(".admin-order");
    var saved = card ? card.querySelector("[data-order-saved]") : null;
    var current = null;
    state.orders.forEach(function (o) { if (o.id === id) current = o; });

    select.disabled = true;
    state.saving += 1;
    if (saved) { saved.textContent = "Saving..."; saved.classList.remove("error"); }

    api("/api/admin/orders/" + encodeURIComponent(id), {
      method: "PATCH",
      body: JSON.stringify({ status: status })
    }).then(function (r) {
      state.saving -= 1;
      select.disabled = false;
      if (r.status === 401) { showLogin("Your session ended. Please log in again."); return; }
      if (!r.ok) {
        if (saved) {
          saved.textContent = (r.data && r.data.error) || "Could not save the status.";
          saved.classList.add("error");
        }
        if (current) select.value = current.status;
        return;
      }
      var order = r.data.order;
      if (card) {
        var badge = card.querySelector("[data-order-badge]");
        if (badge) { badge.setAttribute("data-status", order.status); badge.textContent = order.statusLabel || order.status; }
        if (saved) { saved.textContent = "Saved"; saved.classList.remove("error"); }
      }
      setMessage("Order " + id + " is now " + (order.statusLabel || order.status) + ".");
      loadOrders();
    }).catch(function () {
      state.saving -= 1;
      select.disabled = false;
      if (saved) { saved.textContent = "Network problem. Try again."; saved.classList.add("error"); }
      if (current) select.value = current.status;
    });
  }

  /* ---------- Static chrome (this page does not load app.js) ---------- */
  function fillStatic() {
    $$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
    $$("[data-config]").forEach(function (el) {
      var key = el.getAttribute("data-config");
      if (!CFG[key]) return;
      el.textContent = CFG[key];
      if (key === "email" && el.tagName === "A") el.setAttribute("href", "mailto:" + CFG[key]);
    });
    var num = String(CFG.whatsappNumber || "").replace(/\D/g, "");
    $$("[data-wa-link]").forEach(function (a) {
      if (num.length >= 8) {
        a.href = "https://wa.me/" + num + "?text=" + encodeURIComponent("Hello " + (CFG.brand || "QUEEN BURGER") + "! I would like to place an order.");
      }
    });
  }

  function bind() {
    document.addEventListener("click", function (e) {
      var t = e.target;
      var navBtn = t.closest("[data-nav-toggle]");
      if (navBtn) {
        var open = document.body.classList.toggle("nav-open");
        $$("[data-nav-toggle]").forEach(function (b) { b.setAttribute("aria-expanded", open ? "true" : "false"); });
        return;
      }
      if (t.closest(".nav a")) { document.body.classList.remove("nav-open"); }

      var f = t.closest("[data-filter-status]");
      if (f) {
        state.filter = f.getAttribute("data-filter-status");
        renderStats();
        setMessage("");
        loadOrders();
        return;
      }
      if (t.closest("#refreshBtn")) { setMessage(""); loadOrders(); return; }
      if (t.closest("#logoutBtn")) {
        api("/api/admin/logout", { method: "POST" }).then(function () { showLogin(""); }).catch(function () { showLogin(""); });
        return;
      }
    });

    document.addEventListener("change", function (e) {
      var sel = e.target.closest ? e.target.closest("[data-status-select]") : null;
      if (sel) changeStatus(sel);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") document.body.classList.remove("nav-open");
    });

    var loginForm = $("#loginForm");
    if (loginForm) {
      loginForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var pwd = $("#adminPassword");
        var pwdErr = $("#loginPasswordError");
        var password = pwd ? pwd.value : "";
        showError("#loginError", "");
        if (!password) {
          if (pwd) pwd.closest(".field").classList.add("invalid");
          if (pwdErr) pwdErr.textContent = "Enter the admin password.";
          if (pwd) pwd.focus();
          return;
        }
        var btn = $("#loginBtn");
        if (btn) { btn.disabled = true; btn.textContent = "Logging In..."; }
        api("/api/admin/login", { method: "POST", body: JSON.stringify({ password: password }) })
          .then(function (r) {
            if (btn) { btn.disabled = false; btn.textContent = "Log In"; }
            if (!r.ok) {
              showError("#loginError", (r.data && r.data.error) || "Could not log in.");
              if (pwd) { pwd.focus(); pwd.select(); }
              return;
            }
            enterApp();
          }).catch(function () {
            if (btn) { btn.disabled = false; btn.textContent = "Log In"; }
            showError("#loginError", "Cannot reach the server. Check that the order server is running.");
          });
      });
    }
    var promoInput = $("#promoFileInput");
    if (promoInput) promoInput.addEventListener("change", choosePromoFile);
    var promoSaveBtn = $("#promoSaveBtn");
    if (promoSaveBtn) promoSaveBtn.addEventListener("click", savePromo);
    var promoPreviewBtn = $("#promoPreviewBtn");
    if (promoPreviewBtn) {
      promoPreviewBtn.addEventListener("click", function () {
        var video = promoVideo();
        if (!video) return;
        if (video.paused || video.ended) {
          var p = video.play();
          if (p && p.catch) p.catch(function () { setPromoStatus("The browser could not play this video.", true); });
        } else {
          video.pause();
        }
      });
    }
    var promoCancelBtn = $("#promoCancelBtn");
    if (promoCancelBtn) {
      promoCancelBtn.addEventListener("click", function () {
        clearPromoSelection();
        setPromoStatus("", false);
        showError("#promoError", "");
        setPreviewSrc(promoUrl(promo.current));
        var name = $("#promoFileName");
        if (name && promo.current && promo.current.fileName) name.textContent = promo.current.fileName;
        var meta = $("#promoFileMeta");
        if (meta) meta.textContent = "";
      });
    }
    var promoVid = promoVideo();
    if (promoVid) {
      promoVid.addEventListener("loadedmetadata", refreshPromoMeta);
      promoVid.addEventListener("play", setPreviewBtn);
      promoVid.addEventListener("pause", setPreviewBtn);
      promoVid.addEventListener("ended", setPreviewBtn);
    }

    var pwdInput = $("#adminPassword");
    if (pwdInput) {
      pwdInput.addEventListener("input", function () {
        pwdInput.closest(".field").classList.remove("invalid");
        var err = $("#loginPasswordError");
        if (err) err.textContent = "";
        showError("#loginError", "");
      });
    }
  }

  function init() {
    if (!$("#adminApp")) return;
    fillStatic();
    bind();
    api("/api/admin/session").then(function (r) {
      if (r.ok && r.data.authenticated) enterApp();
      else showLogin("");
    }).catch(function () {
      showLogin("Cannot reach the server. Start the order server with: npm start");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
