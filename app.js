(() => {
const {
  clearLocalDriveOverride,
  loadMemories
} = window.DriveApi;

const POLAROID_TILTS = [-2.6, 2.1, -1.7, 2.4, -2.0, 1.5];

// Varied spread recipes: [leftCount, leftLayout, rightCount, rightLayout]
const SPREAD_RECIPES = [
  { leftCount: 1, leftClass: "page-grid-one", rightCount: 4, rightClass: "page-grid-four-collage" },
  { leftCount: 2, leftClass: "page-grid-two-varied", rightCount: 2, rightClass: "page-grid-two-stacked" },
  { leftCount: 4, leftClass: "page-grid-four-collage", rightCount: 1, rightClass: "page-grid-one" },
  { leftCount: 1, leftClass: "page-grid-one", rightCount: 3, rightClass: "page-grid-three-mix" },
  { leftCount: 2, leftClass: "page-grid-two-stacked", rightCount: 4, rightClass: "page-grid-four-collage" }
];

const state = {
  mode: "demo",
  chapters: [],
  spreads: [],
  bookPageIndex: 0, // 0 = closed cover, 1..N = open 2-page spreads
  bookTurnDir: "next",
  items: [],
  lightboxIndex: -1,
  zoom: 1,
  panX: 0,
  panY: 0,
  isDragging: false,
  didDrag: false,
  dragStartX: 0,
  dragStartY: 0,
  panStartX: 0,
  panStartY: 0,
  bookSwipeActive: false,
  bookSwipeStartX: 0,
  bookSwipeStartY: 0,
  bookSwipeMoved: false,
  wheelCooldown: 0
};

const el = {
  floatingMotes: document.getElementById("floatingMotes"),
  themeToggleBtn: document.getElementById("themeToggleBtn"),
  themeLabel: document.getElementById("themeLabel"),

  statusBanner: document.getElementById("statusBanner"),
  statusBannerMsg: document.getElementById("statusBannerMsg"),
  dismissBannerBtn: document.getElementById("dismissBannerBtn"),

  loadingState: document.getElementById("loadingState"),
  errorState: document.getElementById("errorState"),
  errorMessage: document.getElementById("errorMessage"),
  retryLoadBtn: document.getElementById("retryLoadBtn"),
  loadDemoFallbackBtn: document.getElementById("loadDemoFallbackBtn"),

  gallerySection: document.getElementById("gallerySection"),
  bookViewport: document.getElementById("bookViewport"),
  bookPrevEdge: document.getElementById("bookPrevEdge"),
  bookNextEdge: document.getElementById("bookNextEdge"),

  lightbox: document.getElementById("lightbox"),
  lightboxBackdrop: document.getElementById("lightboxBackdrop"),
  lightboxCounter: document.getElementById("lightboxCounter"),
  zoomControls: document.getElementById("zoomControls"),
  lbZoomOutBtn: document.getElementById("lbZoomOutBtn"),
  lbZoomResetBtn: document.getElementById("lbZoomResetBtn"),
  lbZoomInBtn: document.getElementById("lbZoomInBtn"),
  lbCloseBtn: document.getElementById("lbCloseBtn"),
  lbPrevBtn: document.getElementById("lbPrevBtn"),
  lbNextBtn: document.getElementById("lbNextBtn"),
  lightboxStage: document.getElementById("lightboxStage"),
  lbMediaLoader: document.getElementById("lbMediaLoader"),
  lbPanLayer: document.getElementById("lbPanLayer"),
  lbImage: document.getElementById("lbImage"),
  lbVideo: document.getElementById("lbVideo"),
  lbEmbed: document.getElementById("lbEmbed"),
  lbFallback: document.getElementById("lbFallback"),
  lbFallbackMsg: document.getElementById("lbFallbackMsg"),
  lbOpenDriveLink: document.getElementById("lbOpenDriveLink"),
  lbFilename: document.getElementById("lbFilename"),
  lbSpecs: document.getElementById("lbSpecs"),
  lbDownloadBtn: document.getElementById("lbDownloadBtn"),
  lbDownloadLabel: document.getElementById("lbDownloadLabel"),

  toast: document.getElementById("toast")
};

let toastTimer = null;
let autoSyncTimer = null;

function init() {
  applySiteTextAndTheme();
  spawnFloatingMotes();
  bindEvents();
  fetchAndRender(false);
}

function applySiteTextAndTheme() {
  const cfg = window.MEMORIES_CONFIG || {};
  const book = cfg.book || {};
  document.title = `${book.title || "Friends Forever"} — ${book.tripName || "VAGAMON 2026"}`;

  const savedTheme = localStorage.getItem("travel_vault_theme_v2");
  const initialTheme = savedTheme || (cfg.ui && cfg.ui.defaultTheme) || "light";
  setTheme(initialTheme, false);
}

function setTheme(theme, persist = true) {
  document.documentElement.setAttribute("data-theme", theme);
  if (el.themeLabel) el.themeLabel.textContent = theme === "dark" ? "Light" : "Dark";
  if (persist) localStorage.setItem("travel_vault_theme_v2", theme);
}

function spawnFloatingMotes() {
  if (!el.floatingMotes) return;
  el.floatingMotes.innerHTML = "";
  for (let i = 0; i < 14; i++) {
    const mote = document.createElement("span");
    mote.className = "mote";
    const size = 6 + (i % 5) * 4;
    mote.style.width = `${size}px`;
    mote.style.height = `${size}px`;
    mote.style.left = `${(i * 7.3) % 96}%`;
    mote.style.animationDuration = `${14 + (i % 6) * 4}s`;
    mote.style.animationDelay = `-${(i * 2.7) % 18}s`;
    el.floatingMotes.appendChild(mote);
  }
}

function bindEvents() {
  el.themeToggleBtn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    setTheme(current === "dark" ? "light" : "dark", true);
  });

  el.dismissBannerBtn.addEventListener("click", () => el.statusBanner.classList.add("hidden"));
  el.retryLoadBtn.addEventListener("click", () => fetchAndRender(false));
  el.loadDemoFallbackBtn.addEventListener("click", () => {
    clearLocalDriveOverride();
    fetchAndRender(true);
  });

  el.bookPrevEdge.addEventListener("click", () => turnBookPage(-1));
  el.bookNextEdge.addEventListener("click", () => turnBookPage(1));

  // Unified Interactive 3D Swipe / Drag-to-Flip for Phone Touch & Laptop Mouse
  bindBookSwipeAndDrag();

  // Laptop Trackpad horizontal two-finger swipe to flip pages
  el.bookViewport.addEventListener(
    "wheel",
    (e) => {
      if (!el.lightbox.classList.contains("hidden")) return;
      if (Math.abs(e.deltaX) > 28 && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        const now = Date.now();
        if (now - state.wheelCooldown < 550) return;
        state.wheelCooldown = now;
        turnBookPage(e.deltaX > 0 ? 1 : -1);
      }
    },
    { passive: false }
  );

  // Lightbox & Smooth Zoom / Pan
  el.lbCloseBtn.addEventListener("click", closeLightbox);
  el.lightboxBackdrop.addEventListener("click", closeLightbox);
  el.lbPrevBtn.addEventListener("click", () => navigateLightbox(-1));
  el.lbNextBtn.addEventListener("click", () => navigateLightbox(1));

  el.lbZoomInBtn.addEventListener("click", () => stepZoom(0.55));
  el.lbZoomOutBtn.addEventListener("click", () => stepZoom(-0.55));
  el.lbZoomResetBtn.addEventListener("click", () => resetZoom());

  el.lbDownloadBtn.addEventListener("click", () => {
    const item = state.items[state.lightboxIndex];
    if (item) downloadOriginal(item, el.lbDownloadBtn, el.lbDownloadLabel);
  });

  el.lightboxStage.addEventListener(
    "wheel",
    (e) => {
      if (el.lightbox.classList.contains("hidden") || el.lbPanLayer.classList.contains("hidden")) return;
      e.preventDefault();
      stepZoom(e.deltaY < 0 ? 0.3 : -0.3);
    },
    { passive: false }
  );

  el.lbPanLayer.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    state.isDragging = true;
    state.didDrag = false;
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;
    state.panStartX = state.panX;
    state.panStartY = state.panY;
    if (state.zoom > 1) {
      el.lbPanLayer.classList.add("is-dragging");
      el.lbPanLayer.setPointerCapture(e.pointerId);
    }
  });

  el.lbPanLayer.addEventListener("pointermove", (e) => {
    if (!state.isDragging) return;
    const dx = e.clientX - state.dragStartX;
    const dy = e.clientY - state.dragStartY;
    if (Math.hypot(dx, dy) > 5) state.didDrag = true;
    if (state.zoom > 1 && state.didDrag) {
      state.panX = state.panStartX + dx;
      state.panY = state.panStartY + dy;
      applyZoomTransform(false);
    }
  });

  const endLbPointer = (e) => {
    if (!state.isDragging) return;
    state.isDragging = false;
    el.lbPanLayer.classList.remove("is-dragging");
    if (el.lbPanLayer.hasPointerCapture && el.lbPanLayer.hasPointerCapture(e.pointerId)) {
      el.lbPanLayer.releasePointerCapture(e.pointerId);
    }
    if (!state.didDrag && e.target === el.lbImage) {
      if (state.zoom > 1.05) resetZoom();
      else setZoom(2.1);
    }
  };
  el.lbPanLayer.addEventListener("pointerup", endLbPointer);
  el.lbPanLayer.addEventListener("pointercancel", endLbPointer);

  // Keyboard navigation
  document.addEventListener("keydown", (e) => {
    if (!el.lightbox.classList.contains("hidden")) {
      if (e.key === "Escape") closeLightbox();
      else if (e.key === "ArrowLeft") navigateLightbox(-1);
      else if (e.key === "ArrowRight") navigateLightbox(1);
      else if (e.key === "+" || e.key === "=") stepZoom(0.5);
      else if (e.key === "-" || e.key === "_") stepZoom(-0.5);
      else if (e.key === "0") resetZoom();
      else if (e.key.toLowerCase() === "d") {
        const item = state.items[state.lightboxIndex];
        if (item) downloadOriginal(item, el.lbDownloadBtn, el.lbDownloadLabel);
      }
      return;
    }

    if (e.key === "ArrowRight") turnBookPage(1);
    else if (e.key === "ArrowLeft") turnBookPage(-1);
  });

  // Mobile swipe inside Lightbox when not zoomed
  let lbTouchX = 0;
  el.lightboxStage.addEventListener(
    "touchstart",
    (e) => {
      lbTouchX = e.changedTouches[0].screenX;
    },
    { passive: true }
  );
  el.lightboxStage.addEventListener(
    "touchend",
    (e) => {
      if (state.zoom > 1.05) return;
      const dx = e.changedTouches[0].screenX - lbTouchX;
      if (Math.abs(dx) > 55) navigateLightbox(dx > 0 ? -1 : 1);
    },
    { passive: true }
  );
}

function bindBookSwipeAndDrag() {
  const startDrag = (x, y) => {
    state.bookSwipeActive = true;
    state.bookSwipeMoved = false;
    state.bookSwipeStartX = x;
    state.bookSwipeStartY = y;
    el.bookViewport.classList.add("is-dragging");
  };

  const moveDrag = (x, y) => {
    if (!state.bookSwipeActive) return;
    const dx = x - state.bookSwipeStartX;
    const dy = y - state.bookSwipeStartY;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
      state.bookSwipeMoved = true;
      const tilt = Math.max(-14, Math.min(14, -(dx / 22)));
      el.bookViewport.style.transition = "none";
      el.bookViewport.style.transform = `rotateY(${tilt}deg)`;
    }
  };

  const endDrag = (x) => {
    if (!state.bookSwipeActive) return;
    state.bookSwipeActive = false;
    el.bookViewport.classList.remove("is-dragging");
    el.bookViewport.style.transform = "";
    el.bookViewport.style.transition = "";
    const dx = x - state.bookSwipeStartX;
    if (Math.abs(dx) > 48 && state.bookSwipeMoved) {
      turnBookPage(dx < 0 ? 1 : -1);
    }
  };

  // Phone touch swipe
  el.bookViewport.addEventListener("touchstart", (e) => startDrag(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
  el.bookViewport.addEventListener("touchmove", (e) => moveDrag(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
  el.bookViewport.addEventListener("touchend", (e) => endDrag(e.changedTouches[0].clientX), { passive: true });

  // Laptop mouse drag-to-flip
  el.bookViewport.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || e.target.closest("button")) return;
    startDrag(e.clientX, e.clientY);
  });
  window.addEventListener("mousemove", (e) => moveDrag(e.clientX, e.clientY));
  window.addEventListener("mouseup", (e) => endDrag(e.clientX));
}

async function fetchAndRender(forceDemo = false) {
  el.loadingState.classList.remove("hidden");
  el.errorState.classList.add("hidden");
  el.gallerySection.classList.add("hidden");

  try {
    const result = await loadMemories({ forceDemo });
    state.mode = result.mode;
    state.chapters = result.chapters;
    state.items = state.chapters.flatMap((c) => c.items);
    state.spreads = buildVariedSpreads(state.items);

    el.loadingState.classList.add("hidden");

    if (state.mode === "demo") {
      el.statusBannerMsg.textContent = "Previewing sample memories.";
      el.statusBanner.classList.remove("hidden");
    } else {
      el.statusBanner.classList.add("hidden");
    }

    if (state.items.length === 0) {
      el.errorMessage.textContent = "No photos or videos found yet.";
      el.errorState.classList.remove("hidden");
      return;
    }

    el.gallerySection.classList.remove("hidden");
    renderBook(false);
    startLiveSyncLoop();
  } catch (err) {
    el.loadingState.classList.add("hidden");
    el.errorMessage.textContent = `${err.message}.`;
    el.errorState.classList.remove("hidden");
  }
}

function startLiveSyncLoop() {
  if (autoSyncTimer) clearInterval(autoSyncTimer);
  if (state.mode === "demo") return;

  autoSyncTimer = setInterval(async () => {
    if (document.visibilityState !== "visible") return;
    if (!el.lightbox.classList.contains("hidden")) return;

    try {
      const prevIds = new Set(state.items.map((i) => i.id));
      const next = await loadMemories();
      const nextItems = next.chapters.flatMap((c) => c.items);
      const added = nextItems.filter((i) => !prevIds.has(i.id)).length;
      if (added === 0 && nextItems.length === prevIds.size) return;

      state.mode = next.mode;
      state.chapters = next.chapters;
      state.items = nextItems;
      state.spreads = buildVariedSpreads(state.items);
      if (state.bookPageIndex > state.spreads.length) {
        state.bookPageIndex = state.spreads.length;
      }
      renderBook(false);
      if (added > 0) {
        showToast(`${added} new ${added === 1 ? "photo" : "photos"} synced from Drive`);
      }
    } catch {
      // Silent retry
    }
  }, 25000);
}

/**
 * Splits chronologically ordered items into varied multi-size scrapbook spreads:
 * e.g. 1 large + 4 collage, 2 varied + 2 stacked, 4 collage + 1 large, 1 large + 3 mix, etc.
 */
function buildVariedSpreads(items) {
  const spreads = [];
  let cursor = 0;
  let recipeIdx = 0;

  while (cursor < items.length) {
    const recipe = SPREAD_RECIPES[recipeIdx % SPREAD_RECIPES.length];
    const remaining = items.length - cursor;

    let leftCount = Math.min(recipe.leftCount, remaining);
    let rightCount = Math.min(recipe.rightCount, Math.max(0, remaining - leftCount));

    // Prevent awkward single-photo trailing spread when we can fit cleanly
    const leftItems = items.slice(cursor, cursor + leftCount).map((item, i) => ({
      item,
      globalIndex: cursor + i
    }));
    const rightItems = items.slice(cursor + leftCount, cursor + leftCount + rightCount).map((item, i) => ({
      item,
      globalIndex: cursor + leftCount + i
    }));

    spreads.push({
      leftItems,
      leftClass: resolveGridClass(leftItems.length, recipe.leftClass),
      rightItems,
      rightClass: resolveGridClass(rightItems.length, recipe.rightClass)
    });

    cursor += leftCount + rightCount;
    recipeIdx++;
  }
  return spreads;
}

function resolveGridClass(count, preferredClass) {
  if (count <= 1) return "page-grid-one";
  if (count === 2) {
    return preferredClass === "page-grid-two-stacked" ? "page-grid-two-stacked" : "page-grid-two-varied";
  }
  if (count === 3) return "page-grid-three-mix";
  return "page-grid-four-collage";
}

function turnBookPage(delta) {
  const maxPage = state.spreads.length;
  const next = state.bookPageIndex + delta;
  if (next < 0 || next > maxPage) return;

  state.bookTurnDir = delta > 0 ? "next" : "prev";
  state.bookPageIndex = next;
  renderBook(true);
}

function renderBook(animateTurn = false) {
  const totalSpreads = state.spreads.length;
  if (state.bookPageIndex > totalSpreads) state.bookPageIndex = totalSpreads;

  el.bookPrevEdge.disabled = state.bookPageIndex <= 0;
  el.bookNextEdge.disabled = state.bookPageIndex >= totalSpreads;

  el.bookViewport.classList.remove("turn-next", "turn-prev");
  if (animateTurn) {
    void el.bookViewport.offsetWidth;
    el.bookViewport.classList.add(state.bookTurnDir === "next" ? "turn-next" : "turn-prev");
  }

  el.bookViewport.innerHTML = "";
  if (state.bookPageIndex === 0) {
    el.bookViewport.appendChild(buildBookCoverNode(totalSpreads));
  } else {
    const spreadData = state.spreads[state.bookPageIndex - 1];
    el.bookViewport.appendChild(buildBookSpreadNode(spreadData, state.bookPageIndex, totalSpreads));
  }
}

function buildBookCoverNode(totalSpreads) {
  const cfg = (window.MEMORIES_CONFIG && window.MEMORIES_CONFIG.book) || {};

  const cover = document.createElement("article");
  cover.className = "book-cover-card";
  cover.addEventListener("click", () => {
    if (!state.bookSwipeMoved) turnBookPage(1);
  });

  const frame = document.createElement("div");
  frame.className = "book-cover-frame";

  const kicker = document.createElement("span");
  kicker.className = "cover-kicker";
  kicker.textContent = `✦ ${cfg.tripName || "VAGAMON 2026"} · ${totalSpreads} PAGES`;
  frame.appendChild(kicker);

  const titleBox = document.createElement("div");
  titleBox.className = "cover-title-box";

  const title = document.createElement("h1");
  title.className = "cover-title";
  title.textContent = cfg.title || "Friends Forever";
  titleBox.appendChild(title);

  const sub = document.createElement("p");
  sub.className = "cover-trip-tag";
  sub.textContent = `${state.items.length} Memories · Full Resolution`;
  titleBox.appendChild(sub);
  frame.appendChild(titleBox);

  const photoWrap = document.createElement("div");
  photoWrap.className = "cover-photo-wrap";

  const img = document.createElement("img");
  img.className = "cover-photo-img";
  img.src = cfg.coverImage || state.items[0].thumbnailUrl;
  img.alt = `${cfg.title || "Friends Forever"} Cover`;
  img.draggable = false;
  img.onerror = () => {
    if (state.items[0]) img.src = state.items[0].thumbnailUrl;
  };
  photoWrap.appendChild(img);
  frame.appendChild(photoWrap);

  const quote = document.createElement("p");
  quote.className = "cover-quote";
  quote.textContent = `"${cfg.coverQuote || "Good times and crazy friends make the best memories."}"`;
  frame.appendChild(quote);

  const hint = document.createElement("span");
  hint.className = "cover-swipe-hint";
  hint.textContent = "Tap or swipe left to open →";
  frame.appendChild(hint);

  cover.appendChild(frame);
  return cover;
}

function buildBookSpreadNode(spreadData, spreadNum, totalSpreads) {
  const cfg = (window.MEMORIES_CONFIG && window.MEMORIES_CONFIG.book) || {};
  const quotes = Array.isArray(cfg.quotes) && cfg.quotes.length > 0
    ? cfg.quotes
    : [{ chapter: "Friends Forever", quote: "Memories captured once, cherished forever." }];
  const pageQuote = quotes[(spreadNum - 1) % quotes.length];

  const outer = document.createElement("div");
  outer.className = "book-spread-outer";

  const spread = document.createElement("section");
  spread.className = "book-spread";

  spread.appendChild(
    buildHalfPage({
      entries: spreadData.leftItems,
      gridClass: spreadData.leftClass,
      topLeft: pageQuote.chapter,
      topRight: cfg.tripName || "VAGAMON 2026",
      quoteText: pageQuote.quote,
      pageNumber: spreadNum * 2 - 1,
      footerRight: cfg.title || "Friends Forever"
    })
  );

  spread.appendChild(
    buildHalfPage({
      entries: spreadData.rightItems,
      gridClass: spreadData.rightClass,
      topLeft: cfg.title || "Friends Forever",
      topRight: `${spreadData.leftItems.length + spreadData.rightItems.length} Frames`,
      quoteText: null,
      pageNumber: spreadNum * 2,
      footerRight: `${spreadNum} / ${totalSpreads}`
    })
  );

  outer.appendChild(spread);
  return outer;
}

function buildHalfPage({ entries, gridClass, topLeft, topRight, quoteText, pageNumber, footerRight }) {
  const half = document.createElement("div");
  half.className = "book-page-half";

  const frame = document.createElement("div");
  frame.className = "page-inner-frame";

  const topMeta = document.createElement("div");
  topMeta.className = "page-header-meta";

  const leftTag = document.createElement("span");
  leftTag.className = "page-chapter-label";
  leftTag.textContent = topLeft;
  topMeta.appendChild(leftTag);

  const rightTag = document.createElement("span");
  rightTag.className = "page-trip-label";
  rightTag.textContent = topRight;
  topMeta.appendChild(rightTag);
  frame.appendChild(topMeta);

  if (quoteText) {
    const q = document.createElement("p");
    q.className = "page-quote-banner";
    q.textContent = `"${quoteText}"`;
    frame.appendChild(q);
  }

  const grid = document.createElement("div");
  grid.className = `polaroid-grid ${gridClass}`;

  entries.forEach(({ item, globalIndex }, localIdx) => {
    const card = createPolaroidCard(item, globalIndex, localIdx);
    grid.appendChild(card);
  });
  frame.appendChild(grid);

  const bottomMeta = document.createElement("div");
  bottomMeta.className = "page-footer-num";
  const pLeft = document.createElement("span");
  pLeft.textContent = String(pageNumber).padStart(2, "0");
  const pRight = document.createElement("span");
  pRight.textContent = footerRight;
  bottomMeta.appendChild(pLeft);
  bottomMeta.appendChild(pRight);
  frame.appendChild(bottomMeta);

  half.appendChild(frame);
  return half;
}

function createPolaroidCard(item, globalIndex, localIdx) {
  const card = document.createElement("article");
  card.className = `media-card polaroid-card polaroid-slot-${localIdx}`;
  card.style.setProperty("--tilt", `${POLAROID_TILTS[globalIndex % POLAROID_TILTS.length]}deg`);
  card.style.setProperty("--delay", `${localIdx * 85}ms`);
  card.tabIndex = 0;

  card.addEventListener("click", (e) => {
    if (e.target.closest(".quick-dl-btn") || state.bookSwipeMoved) return;
    openLightbox(globalIndex);
  });

  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openLightbox(globalIndex);
    }
  });

  const imgWrap = document.createElement("div");
  imgWrap.className = "polaroid-img-wrap";

  const img = document.createElement("img");
  img.className = "media-thumb";
  img.src = item.thumbnailUrl;
  img.alt = item.name;
  img.loading = "lazy";
  img.draggable = false;
  imgWrap.appendChild(img);

  if (item.type === "video") {
    const vBadge = document.createElement("span");
    vBadge.className = "video-badge";
    vBadge.textContent = item.durationMs ? `▶ ${formatDuration(item.durationMs)}` : "▶ Video";
    imgWrap.appendChild(vBadge);
  }

  card.appendChild(imgWrap);

  const caption = document.createElement("span");
  caption.className = "polaroid-caption";
  caption.textContent = `${item.name.replace(/\.[^.]+$/, "")}`;
  card.appendChild(caption);

  const dlBtn = document.createElement("button");
  dlBtn.type = "button";
  dlBtn.className = "quick-dl-btn";
  dlBtn.title = "Download Original";
  dlBtn.setAttribute("aria-label", `Download ${item.name}`);
  dlBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
  dlBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    downloadOriginal(item);
  });
  card.appendChild(dlBtn);

  return card;
}

/* ==================== LIGHTBOX + SMOOTH ZOOM & DRAG PAN ==================== */

function openLightbox(index) {
  state.lightboxIndex = index;
  resetZoom(false);
  el.lightbox.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  renderLightboxItem();
}

function closeLightbox() {
  el.lightbox.classList.add("hidden");
  el.lbVideo.pause();
  el.lbVideo.removeAttribute("src");
  el.lbVideo.load();
  el.lbEmbed.src = "about:blank";
  el.lbEmbed.classList.add("hidden");
  resetZoom(false);
  document.body.style.overflow = "";
}

function navigateLightbox(delta) {
  const total = state.items.length;
  if (total === 0) return;
  state.lightboxIndex = (state.lightboxIndex + delta + total) % total;
  resetZoom(false);
  renderLightboxItem();
}

function setZoom(nextZoom, smooth = true) {
  const clamped = Math.max(1, Math.min(4, Number(nextZoom.toFixed(2))));
  state.zoom = clamped;
  if (clamped <= 1.01) {
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
  }
  applyZoomTransform(smooth);
}

function stepZoom(delta) {
  if (el.lbPanLayer.classList.contains("hidden")) return;
  setZoom(state.zoom + delta, true);
}

function resetZoom(smooth = true) {
  state.zoom = 1;
  state.panX = 0;
  state.panY = 0;
  applyZoomTransform(smooth);
}

function applyZoomTransform(smooth = true) {
  el.lbPanLayer.style.transition = smooth ? "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)" : "none";
  el.lbPanLayer.style.transform = `translate3d(${state.panX}px, ${state.panY}px, 0) scale(${state.zoom})`;
  el.lbPanLayer.classList.toggle("is-zoomed", state.zoom > 1.02);
  el.lbZoomResetBtn.textContent = `${Math.round(state.zoom * 100)}%`;
  el.lbZoomOutBtn.disabled = state.zoom <= 1.02;
  el.lbZoomInBtn.disabled = state.zoom >= 3.98;
}

function renderLightboxItem() {
  const item = state.items[state.lightboxIndex];
  if (!item) return;

  el.lightboxCounter.textContent = `${state.lightboxIndex + 1} / ${state.items.length}`;
  el.lbFilename.textContent = item.name;

  const specParts = [];
  if (item.width && item.height) specParts.push(`${item.width} × ${item.height}`);
  if (item.sizeBytes) specParts.push(formatBytes(item.sizeBytes));
  if (item.createdTime) specParts.push(formatDate(item.createdTime));
  specParts.push(item.type === "photo" ? "Click to zoom · Drag to pan" : "100% Original Video");
  el.lbSpecs.textContent = specParts.join(" · ");

  el.lbDownloadLabel.textContent = item.sizeBytes
    ? `Download Original (${formatBytes(item.sizeBytes)})`
    : "Download Original";
  el.lbDownloadBtn.disabled = false;

  el.lbPanLayer.classList.add("hidden");
  el.lbVideo.classList.add("hidden");
  el.lbVideo.pause();
  el.lbVideo.removeAttribute("src");
  el.lbEmbed.classList.add("hidden");
  el.lbEmbed.src = "about:blank";
  el.lbFallback.classList.add("hidden");
  el.lbMediaLoader.classList.remove("hidden");

  if (item.type === "photo") {
    el.zoomControls.classList.remove("hidden");
    const loaderImg = new Image();
    loaderImg.onload = () => {
      el.lbImage.src = item.previewUrl;
      el.lbImage.alt = item.name;
      el.lbMediaLoader.classList.add("hidden");
      el.lbPanLayer.classList.remove("hidden");
      resetZoom(false);
    };
    loaderImg.onerror = () => {
      el.lbMediaLoader.classList.add("hidden");
      showLightboxFallback(item, "Couldn't preview this image format, but you can download the untouched original file.");
    };
    loaderImg.src = item.previewUrl;
  } else {
    el.zoomControls.classList.add("hidden");
    if (item.isEmbedPreview) {
      el.lbEmbed.src = item.previewUrl;
      el.lbMediaLoader.classList.add("hidden");
      el.lbEmbed.classList.remove("hidden");
      return;
    }

    el.lbVideo.src = item.previewUrl;
    el.lbVideo.onloadeddata = () => {
      el.lbMediaLoader.classList.add("hidden");
      el.lbVideo.classList.remove("hidden");
    };
    el.lbVideo.onerror = () => {
      el.lbMediaLoader.classList.add("hidden");
      el.lbVideo.classList.add("hidden");
      showLightboxFallback(item, "Your browser can't play this video codec directly, but Download Original saves the untouched video.");
    };
  }
}

function showLightboxFallback(item, message) {
  el.lbFallbackMsg.textContent = message;
  el.lbOpenDriveLink.href = item.webViewLink || item.previewUrl;
  el.lbFallback.classList.remove("hidden");
}

/* ==================== 1-TAP FULL-RES DOWNLOAD ==================== */

async function downloadOriginal(item, buttonEl = null, labelEl = null) {
  const maxBlobMB =
    (window.MEMORIES_CONFIG && window.MEMORIES_CONFIG.ui && window.MEMORIES_CONFIG.ui.maxInlineBlobDownloadMB) ||
    85;
  const maxBytes = maxBlobMB * 1024 * 1024;

  if (item.canFetchBlob && (!item.sizeBytes || item.sizeBytes <= maxBytes)) {
    const originalLabel = labelEl ? labelEl.textContent : "";
    if (buttonEl) buttonEl.disabled = true;
    if (labelEl) labelEl.textContent = "Preparing original…";

    try {
      const response = await fetch(item.downloadUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      triggerBrowserDownload(blobUrl, item.name);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
      showToast(`Saved ${item.name} (100% original)`);
      return;
    } catch {
      // Fall back to direct attachment link
    } finally {
      if (buttonEl) buttonEl.disabled = false;
      if (labelEl && originalLabel) labelEl.textContent = originalLabel;
    }
  }

  const directUrl = item.fallbackDownloadUrl || item.downloadUrl;
  triggerBrowserDownload(directUrl, item.name, true);
  showToast(`Downloading ${item.name} in full resolution…`);
}

function triggerBrowserDownload(url, filename, newTabFallback = false) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "memory";
  if (newTabFallback) {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  }
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/* ==================== UTILITIES ==================== */

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "0 MB";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx < 2 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

function formatDuration(ms) {
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add("hidden"), 3200);
}

init();
})();
