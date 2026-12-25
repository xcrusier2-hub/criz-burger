/* =========================================================
   QUEEN BURGER — SHARED INTERACTIONS
   Cart, menu rendering, navigation, gallery lightbox,
   contact form and the cart API used by the checkout page.
   ========================================================= */
(function () {
  "use strict";

  var CFG = window.QUEEN_CONFIG || {};
  var MENU = window.QUEEN_MENU || [];
  var OFFERS = window.QUEEN_OFFERS || [];
  var CATEGORIES = window.QUEEN_CATEGORIES || [];
  var ALL_ITEMS = MENU.concat(OFFERS);
  var CART_KEY = "queen-burger-cart-v1";

  var ICONS = {
    cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h2l2.4 12.2a1.5 1.5 0 0 0 1.5 1.2h8.9a1.5 1.5 0 0 0 1.5-1.2L20 7H6"/><circle cx="9" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
    chevLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>',
    chevRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .1-1.7-.1-.4-.1-.9-.2-1.6-.5-2.6-1.1-4.3-3.7-4.4-3.9-.1-.2-1-1.4-1-2.6s.6-1.8.9-2.1c.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5.2.5.7 1.8.8 1.9.1.2.1.3 0 .5-.1.2-.2.3-.3.5l-.4.5c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.1.5.1.7-.1.2-.2.8-.9 1-1.2.2-.3.4-.3.7-.2.3.1 1.7.8 2 1 .3.1.5.2.6.3.1.2.1.7-.1 1.2Z"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>'
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  /* Formats a price in the configured currency, e.g. "ETB 1,500". */
  var money = function (n) {
    var num = Number(n) || 0;
    var hasFraction = Math.round(num * 100) % 100 !== 0;
    var formatted = num.toLocaleString("en-US", {
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: 2
    });
    return (CFG.currency || "ETB") + " " + formatted;
  };
  var escapeHTML = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var findItem = function (id) {
    for (var i = 0; i < ALL_ITEMS.length; i++) { if (ALL_ITEMS[i].id === id) return ALL_ITEMS[i]; }
    return null;
  };

  /* ---------- Cart state ---------- */
  var cart = loadCart();
  var activeFilter = "all";
  var lightboxItems = [];
  var lightboxIndex = 0;

  function loadCart() {
    try {
      var raw = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw
        .filter(function (line) { return line && findItem(line.id) && line.qty > 0; })
        .map(function (line) { return { id: line.id, qty: Math.min(99, Math.floor(line.qty)) }; });
    } catch (e) { return []; }
  }

  function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) { /* storage blocked */ }
  }

  function cartDetails() {
    var count = 0, total = 0;
    var lines = cart.map(function (line) {
      var item = findItem(line.id);
      var lineTotal = item.price * line.qty;
      count += line.qty; total += lineTotal;
      return { item: item, qty: line.qty, lineTotal: lineTotal };
    });
    return { lines: lines, count: count, total: total };
  }

  function addToCart(id, qty) {
    var item = findItem(id);
    if (!item) return;
    var line = null;
    for (var i = 0; i < cart.length; i++) { if (cart[i].id === id) line = cart[i]; }
    if (line) line.qty = Math.min(99, line.qty + (qty || 1));
    else cart.push({ id: id, qty: qty || 1 });
    saveCart();
    renderCart();
    bumpBadge();
    toast(item.name + " added to cart", "check");
  }

  function changeQty(id, delta) {
    for (var i = 0; i < cart.length; i++) {
      if (cart[i].id === id) {
        cart[i].qty += delta;
        if (cart[i].qty <= 0) cart.splice(i, 1);
        break;
      }
    }
    saveCart();
    renderCart();
  }

  function removeFromCart(id) {
    cart = cart.filter(function (line) { return line.id !== id; });
    saveCart();
    renderCart();
    toast("Item removed", "info");
  }

  function clearCart() {
    cart = [];
    saveCart();
    renderCart();
    toast("Cart cleared", "info");
  }

  function clearCartSilent() {
    cart = [];
    saveCart();
    renderCart();
  }

  function bumpBadge() {
    $$("[data-cart-count]").forEach(function (el) {
      el.classList.remove("bump");
      void el.offsetWidth;
      el.classList.add("bump");
    });
  }

  /* ---------- WhatsApp ---------- */
  function waNumber() { return String(CFG.whatsappNumber || "").replace(/\D/g, ""); }
  function waLink(text) {
    return "https://wa.me/" + waNumber() + (text ? "?text=" + encodeURIComponent(text) : "");
  }

  /* ---------- Cart drawer rendering ---------- */
  function renderCart() {
    var d = cartDetails();
    try {
      window.dispatchEvent(new CustomEvent("queen:cart-change", { detail: d }));
    } catch (e) { /* CustomEvent not available */ }
    $$("[data-cart-count]").forEach(function (el) {
      el.textContent = d.count;
      el.classList.toggle("show", d.count > 0);
    });

    var list = $("#cartItems");
    var foot = $("#cartFoot");
    if (!list || !foot) return;

    if (!d.lines.length) {
      foot.style.display = "none";
      list.innerHTML =
        '<div class="cart-empty">' +
          '<span class="cart-empty-icon">' + ICONS.cart + "</span>" +
          "<p><strong>Your cart is empty.</strong><br>Add a burger and make it a big day.</p>" +
          '<a class="btn btn-yellow btn-sm" href="menu.html">Browse Menu</a>' +
        "</div>";
      return;
    }

    foot.style.display = "";
    list.innerHTML = d.lines.map(function (l) {
      return (
        '<div class="cart-item">' +
          '<img src="' + l.item.image + '" alt="' + escapeHTML(l.item.name) + '">' +
          '<div class="cart-item-info">' +
            '<p class="cart-item-name">' + escapeHTML(l.item.name) + "</p>" +
            '<p class="cart-item-price">' + money(l.item.price) + " each</p>" +
            '<div class="qty">' +
              '<button type="button" data-qty="-1" data-id="' + l.item.id + '" aria-label="Decrease quantity">−</button>' +
              "<span>" + l.qty + "</span>" +
              '<button type="button" data-qty="1" data-id="' + l.item.id + '" aria-label="Increase quantity">+</button>' +
            "</div>" +
          "</div>" +
          '<div class="cart-item-side">' +
            '<span class="cart-item-total">' + money(l.lineTotal) + "</span>" +
            '<button type="button" class="cart-remove" data-remove data-id="' + l.item.id + '">Remove</button>' +
          "</div>" +
        "</div>"
      );
    }).join("");

    foot.innerHTML =
      '<div class="summary-row"><span>Items</span><span>' + d.count + "</span></div>" +
      '<div class="summary-row"><span>Subtotal</span><span>' + money(d.total) + "</span></div>" +
      '<div class="summary-row summary-total"><span>Total</span><span>' + money(d.total) + "</span></div>" +
      '<p class="summary-note">Go to checkout to add your delivery details. We save your order, then WhatsApp opens with the full order ready to send.</p>' +
      '<a class="btn btn-yellow btn-block" href="checkout.html">Proceed to Checkout ' + ICONS.arrow + "</a>" +
      '<button type="button" class="btn-link" data-clear-cart>Clear cart</button>';
  }

  function openCart() {
    document.body.classList.add("cart-open");
    var drawer = $("#cartDrawer");
    if (drawer) drawer.setAttribute("aria-hidden", "false");
  }
  function closeCart() {
    document.body.classList.remove("cart-open");
    var drawer = $("#cartDrawer");
    if (drawer) {
      if (drawer.contains(document.activeElement)) document.activeElement.blur();
      drawer.setAttribute("aria-hidden", "true");
    }
  }

  /* ---------- Toast ---------- */
  function toast(message, type) {
    var stack = $("#toastStack");
    if (!stack) return;
    var el = document.createElement("div");
    el.className = "toast";
    var icon = type === "info" || type === "warn" ? ICONS.info : ICONS.check;
    el.innerHTML = icon + "<span>" + escapeHTML(message) + "</span>";
    stack.appendChild(el);
    setTimeout(function () {
      el.classList.add("out");
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320);
    }, 2300);
  }

  /* ---------- Menu + offer rendering ---------- */
  function cardHTML(item, index) {
    var badge = item.badge
      ? '<span class="badge ' + (item.badgeTone || "") + '">' + escapeHTML(item.badge) + "</span>"
      : "";
    return (
      '<article class="card reveal" style="--d:' + (index % 8) * 60 + 'ms">' +
        '<div class="card-media">' +
          '<img src="' + item.image + '" alt="' + escapeHTML(item.name) + '" loading="lazy">' +
          badge +
        "</div>" +
        '<div class="card-body">' +
          '<h3 class="card-title">' + escapeHTML(item.name) + "</h3>" +
          '<p class="card-desc">' + escapeHTML(item.desc) + "</p>" +
          '<div class="card-foot">' +
            '<span class="price">' + money(item.price) + "</span>" +
            '<button type="button" class="btn btn-yellow btn-sm" data-add="' + item.id + '">' +
              ICONS.plus + " Add to Cart</button>" +
          "</div>" +
        "</div>" +
      "</article>"
    );
  }

  function renderGrid(grid, items) {
    if (!grid) return;
    grid.innerHTML = items.length
      ? items.map(cardHTML).join("")
      : '<p class="grid-empty">No items in this category yet.</p>';
    initReveal();
  }

  function renderMenu() {
    $$("[data-menu-grid]").forEach(function (grid) {
      var mode = grid.getAttribute("data-menu-grid");
      var items;
      if (mode === "ids") {
        items = (grid.getAttribute("data-ids") || "").split(",")
          .map(function (id) { return findItem(id.trim()); })
          .filter(Boolean);
      } else if (mode === "category") {
        var cats = (grid.getAttribute("data-categories") || grid.getAttribute("data-category") || "").split(",");
        items = MENU.filter(function (i) { return cats.indexOf(i.category) !== -1; });
      } else {
        items = MENU.filter(function (i) { return activeFilter === "all" || i.category === activeFilter; });
      }
      renderGrid(grid, items);
    });
  }

  function setFilter(value, btn) {
    activeFilter = value;
    $$("[data-filter]").forEach(function (b) {
      var on = b === btn;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    renderMenu();
  }

  function offerHTML(offer, index) {
    var includes = (offer.includes || []).map(function (line) {
      return "<li>" + ICONS.check + "<span>" + escapeHTML(line) + "</span></li>";
    }).join("");
    var badge = offer.badge
      ? '<span class="badge ' + (offer.badgeTone || "") + '">' + escapeHTML(offer.badge) + "</span>"
      : "";
    var was = offer.oldPrice ? '<span class="was">' + money(offer.oldPrice) + "</span>" : "";
    return (
      '<article class="offer-card reveal" style="--d:' + index * 80 + 'ms">' +
        '<div class="offer-media">' +
          '<img src="' + offer.image + '" alt="' + escapeHTML(offer.name) + '" loading="lazy">' +
          badge +
        "</div>" +
        '<div class="offer-body">' +
          '<span class="eyebrow">' + escapeHTML(offer.tag || "Special Offer") + "</span>" +
          '<h2 class="offer-title">' + escapeHTML(offer.name) + "</h2>" +
          '<p class="offer-desc">' + escapeHTML(offer.desc) + "</p>" +
          '<ul class="offer-includes">' + includes + "</ul>" +
          '<div class="offer-price"><span class="now">' + money(offer.price) + "</span>" + was + "</div>" +
          '<div class="offer-actions">' +
            '<button type="button" class="btn btn-yellow" data-add="' + offer.id + '">' + ICONS.cart + " Add to Cart</button>" +
            '<button type="button" class="btn btn-outline" data-add="' + offer.id + '" data-open-cart>' +
              ICONS.whatsapp + " Order Now</button>" +
          "</div>" +
        "</div>" +
      "</article>"
    );
  }

  function renderOffers() {
    $$("[data-offers-grid]").forEach(function (grid) {
      grid.innerHTML = OFFERS.map(offerHTML).join("");
    });
  }

  /* ---------- Lightbox ---------- */
  function openLightbox(index) {
    lightboxItems = $$("[data-lightbox]");
    if (!lightboxItems.length) return;
    showLightbox(index);
    var lb = $("#lightbox");
    if (lb) { lb.classList.add("open"); lb.setAttribute("aria-hidden", "false"); }
    document.body.classList.add("lightbox-open");
  }
  function showLightbox(i) {
    if (!lightboxItems.length) return;
    lightboxIndex = (i + lightboxItems.length) % lightboxItems.length;
    var node = lightboxItems[lightboxIndex];
    var img = $("#lbImage");
    var cap = $("#lbCaption");
    var inner = node.querySelector("img");
    var src = node.getAttribute("href") || (inner ? inner.src : "");
    if (img) {
      img.src = src;
      img.alt = inner ? inner.alt : "";
    }
    if (cap) cap.textContent = node.getAttribute("data-caption") || "";
  }
  function closeLightbox() {
    var lb = $("#lightbox");
    if (lb) { lb.classList.remove("open"); lb.setAttribute("aria-hidden", "true"); }
    document.body.classList.remove("lightbox-open");
  }
  function lightboxIsOpen() {
    var lb = $("#lightbox");
    return !!(lb && lb.classList.contains("open"));
  }

  /* ---------- Navigation ---------- */
  function toggleNav() {
    var open = document.body.classList.toggle("nav-open");
    $$("[data-nav-toggle]").forEach(function (b) {
      b.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }
  function closeNav() {
    document.body.classList.remove("nav-open");
    $$("[data-nav-toggle]").forEach(function (b) { b.setAttribute("aria-expanded", "false"); });
  }

  /* ---------- Static init ---------- */
  function initStatic() {
    var header = $("#siteHeader");
    function onScroll() {
      if (header) header.classList.toggle("scrolled", window.scrollY > 24);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    $$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });

    $$("[data-config]").forEach(function (el) {
      var key = el.getAttribute("data-config");
      if (!CFG[key]) return;
      el.textContent = CFG[key];
      if (key === "email" && el.tagName === "A") el.setAttribute("href", "mailto:" + CFG[key]);
    });

    $$("[data-wa-link]").forEach(function (a) {
      if (waNumber().length >= 8) {
        a.href = waLink("Hello " + (CFG.brand || "QUEEN BURGER") + "! I would like to place an order.");
      }
    });
  }

  /* ---------- Reveal on scroll ---------- */
  function initReveal() {
    var els = $$(".reveal:not(.in)");
    if (!els.length) return;
    if (!("IntersectionObserver" in window)) {
      els.forEach(function (el) { el.classList.add("in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: "0px 0px -40px 0px" });
    els.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Contact form ---------- */
  function initContactForm() {
    var form = $("#contactForm");
    if (!form) return;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      if (waNumber().length < 8) { toast("Set the WhatsApp number in js/data.js first.", "warn"); return; }

      var data = new FormData(form);
      var name = String(data.get("name") || "").trim();
      var phone = String(data.get("phone") || "").trim();
      var subject = String(data.get("subject") || "General question");
      var message = String(data.get("message") || "").trim();

      var text = "*" + (CFG.brand || "QUEEN BURGER") + " — Website Message*\n\n" +
        "Name: " + name + "\n" +
        "Phone: " + (phone || "—") + "\n" +
        "Subject: " + subject + "\n" +
        "Message: " + message;

      window.open(waLink(text), "_blank", "noopener");

      var success = $("#formSuccess");
      if (success) {
        success.textContent = "Thanks, " + name + "! Your message is ready in WhatsApp. Press send there to finish.";
        success.classList.add("show");
      }
      form.reset();
      toast("Message ready in WhatsApp", "check");
    });
  }

  /* ---------- Homepage promo video ---------- */
  function initPromoVideo() {
    var section = $("[data-promo-video]");
    if (!section) return;
    var video = $("#promoVideo", section);
    if (!video) return;
    var bigPlay = $("#promoVideoBigPlay", section);
    var toggle = $("#promoVideoToggle", section);
    var DEFAULT_SRC = video.getAttribute("data-src") || "";
    var loaded = false;
    var currentUrl = "";
    var loadTimer = 0;

    function setState(playing) {
      section.classList.toggle("is-playing", playing);
      if (toggle) {
        toggle.setAttribute("aria-pressed", playing ? "true" : "false");
        toggle.setAttribute("aria-label", playing ? "Pause promotional video" : "Play promotional video");
        var label = toggle.querySelector("[data-promo-toggle-label]");
        var icon = toggle.querySelector("[data-promo-toggle-icon]");
        if (label) label.textContent = playing ? "Pause" : "Play";
        if (icon) icon.innerHTML = playing ? ICONS.pause : ICONS.play;
      }
      if (bigPlay) bigPlay.setAttribute("aria-label", playing ? "Pause promotional video" : "Play promotional video");
    }

    function playVideo() {
      video.muted = true;
      var p = video.play();
      if (p && p.catch) p.catch(function () { setState(false); });
    }
    function togglePlay() {
      if (video.paused || video.ended) playVideo(); else video.pause();
    }
    function loadSrc(url) {
      loaded = true;
      currentUrl = url;
      video.src = url;
      try { video.load(); } catch (e) { /* ignore */ }
    }
    function ensureLoaded() {
      if (loadTimer) { clearTimeout(loadTimer); loadTimer = 0; }
      if (loaded) return;
      loaded = true;
      var fallback = function () { if (DEFAULT_SRC) loadSrc(DEFAULT_SRC); };
      if (!window.fetch) { fallback(); return; }
      fetch("/api/promo", { headers: { "Accept": "application/json" } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          var promo = data && data.promo;
          var url = (promo && promo.url) ? promo.url : DEFAULT_SRC;
          if (!url) return;
          if (promo && promo.updatedAt) {
            url += (url.indexOf("?") === -1 ? "?" : "&") + "v=" + encodeURIComponent(String(Date.parse(promo.updatedAt) || Date.now()));
          }
          loadSrc(url);
        })
        .catch(fallback);
    }

    /* If a custom upload cannot play, fall back to the bundled video once. */
    video.addEventListener("error", function () {
      if (currentUrl && currentUrl !== DEFAULT_SRC && DEFAULT_SRC) loadSrc(DEFAULT_SRC);
    });

    if (bigPlay) bigPlay.addEventListener("click", togglePlay);
    if (toggle) toggle.addEventListener("click", togglePlay);
    video.addEventListener("click", togglePlay);
    video.addEventListener("play", function () { setState(true); });
    video.addEventListener("pause", function () { setState(false); });
    video.addEventListener("ended", function () { setState(false); });
    setState(false);

    /* Load the video only when the section is near the screen. */
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) { ensureLoaded(); io.disconnect(); }
        });
      }, { rootMargin: "300px 0px" });
      io.observe(section);
    } else {
      ensureLoaded();
    }
    /* Safety net: load the video even if the section is never scrolled into view. */
    if (!loaded) loadTimer = setTimeout(ensureLoaded, 6000);
  }

  /* ---------- Injected shared markup ---------- */
  function injectChrome() {
    var wrap = document.createElement("div");
    wrap.innerHTML =
      '<div class="cart-backdrop" data-cart-close></div>' +
      '<aside class="cart-drawer" id="cartDrawer" role="dialog" aria-modal="true" aria-label="Shopping cart" aria-hidden="true">' +
        '<div class="cart-head">' +
          '<div><span class="eyebrow">Your Order</span><h3>Shopping Cart</h3></div>' +
          '<button type="button" class="icon-btn" data-cart-close aria-label="Close cart">' + ICONS.close + "</button>" +
        "</div>" +
        '<div class="cart-items" id="cartItems"></div>' +
        '<div class="cart-foot" id="cartFoot"></div>' +
      "</aside>" +
      '<div class="toast-stack" id="toastStack" aria-live="polite"></div>' +
      '<div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Image viewer" aria-hidden="true">' +
        '<button type="button" class="lb-btn lb-close" data-lb-close aria-label="Close image">' + ICONS.close + "</button>" +
        '<button type="button" class="lb-btn lb-prev" data-lb-prev aria-label="Previous image">' + ICONS.chevLeft + "</button>" +
        '<figure class="lb-figure"><img id="lbImage" src="" alt=""><figcaption id="lbCaption"></figcaption></figure>' +
        '<button type="button" class="lb-btn lb-next" data-lb-next aria-label="Next image">' + ICONS.chevRight + "</button>" +
      "</div>";
    document.body.appendChild(wrap);
  }

  /* ---------- Events ---------- */
  function bindEvents() {
    document.addEventListener("click", function (e) {
      var t = e.target;

      var add = t.closest("[data-add]");
      if (add) {
        e.preventDefault();
        addToCart(add.getAttribute("data-add"), 1);
        if (add.hasAttribute("data-open-cart")) openCart();
        return;
      }
      if (t.closest("[data-cart-open]")) { e.preventDefault(); openCart(); return; }
      if (t.closest("[data-cart-close]")) { closeCart(); return; }

      var qty = t.closest("[data-qty]");
      if (qty) { changeQty(qty.getAttribute("data-id"), parseInt(qty.getAttribute("data-qty"), 10)); return; }
      var rm = t.closest("[data-remove]");
      if (rm) { removeFromCart(rm.getAttribute("data-id")); return; }
      if (t.closest("[data-clear-cart]")) { clearCart(); return; }

      var filter = t.closest("[data-filter]");
      if (filter) { setFilter(filter.getAttribute("data-filter"), filter); return; }

      var navToggle = t.closest("[data-nav-toggle]");
      if (navToggle) { toggleNav(); return; }
      if (t.closest(".nav a")) { closeNav(); }

      var g = t.closest("[data-lightbox]");
      if (g) {
        e.preventDefault();
        var items = $$("[data-lightbox]");
        openLightbox(items.indexOf(g));
        return;
      }
      if (t.closest("[data-lb-close]")) { closeLightbox(); return; }
      if (t.closest("[data-lb-prev]")) { showLightbox(lightboxIndex - 1); return; }
      if (t.closest("[data-lb-next]")) { showLightbox(lightboxIndex + 1); return; }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { closeCart(); closeLightbox(); closeNav(); }
      if (lightboxIsOpen()) {
        if (e.key === "ArrowLeft") showLightbox(lightboxIndex - 1);
        if (e.key === "ArrowRight") showLightbox(lightboxIndex + 1);
      }
    });

    var lb = $("#lightbox");
    if (lb) {
      lb.addEventListener("click", function (e) {
        if (e.target === lb) closeLightbox();
      });
    }
  }

  /* ---------- Public cart API (used by checkout.js) ---------- */
  window.QUEEN_CART = {
    get: function () { return cartDetails(); },
    changeQty: function (id, delta) { changeQty(id, delta); },
    remove: function (id) { removeFromCart(id); },
    clear: function (silent) { if (silent) clearCartSilent(); else clearCart(); },
    money: money
  };

  function init() {
    injectChrome();
    initStatic();
    renderMenu();
    renderOffers();
    renderCart();
    bindEvents();
    initReveal();
    initContactForm();
    initPromoVideo();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
