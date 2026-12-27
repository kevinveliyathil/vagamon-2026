(() => {
const {
  clearLocalDriveOverride,
  getEffectiveDriveConfig,
  loadMemories,
  saveLocalDriveOverride
} = window.DriveApi;

const state = {
  mode: "demo",
  chapters: [],
  activeChapterId: null, // null = chapters home, "__ALL__" = all media, or chapter.id
  filter: "all", // "all" | "photo" | "video"
  sortOrder: "oldest", // "oldest" | "newest"
  search: "",
  selectMode: false,
  selectedIds: new Set(),
  lightboxIndex: -1,
  filteredItems: [],
  zoomed: false,
  touchStartX: 0
};

const el = {
  siteTitleNav: document.getElementById("siteTitleNav"),
  heroEyebrow: document.getElementById("heroEyebrow"),
  heroTitle: document.getElementById("heroTitle"),
  heroSubtitle: document.getElementById("heroSubtitle"),
  footerNote: document.getElementById("footerNote"),
  brandHomeBtn: document.getElementById("brandHomeBtn"),
  themeToggleBtn: document.getElementById("themeToggleBtn"),
  setupGuideBtn: document.getElementById("setupGuideBtn"),

  statusBanner: document.getElementById("statusBanner"),
  statusBannerMsg: document.getElementById("statusBannerMsg"),
  openConnectModalBtn: document.getElementById("openConnectModalBtn"),
  dismissBannerBtn: document.getElementById("dismissBannerBtn"),

  heroSection: document.getElementById("heroSection"),
  statTrips: document.getElementById("statTrips"),
  statPhotos: document.getElementById("statPhotos"),
  statVideos: document.getElementById("statVideos"),
  statSize: document.getElementById("statSize"),

  loadingState: document.getElementById("loadingState"),
  loadingText: document.getElementById("loadingText"),
  errorState: document.getElementById("errorState"),
  errorMessage: document.getElementById("errorMessage"),
  retryLoadBtn: document.getElementById("retryLoadBtn"),
  errorSetupBtn: document.getElementById("errorSetupBtn"),
  loadDemoFallbackBtn: document.getElementById("loadDemoFallbackBtn"),

  chaptersSection: document.getElementById("chaptersSection"),
  chaptersGrid: document.getElementById("chaptersGrid"),
  viewAllMediaBtn: document.getElementById("viewAllMediaBtn"),

  gallerySection: document.getElementById("gallerySection"),
  backToChaptersBtn: document.getElementById("backToChaptersBtn"),
  chapterTags: document.getElementById("chapterTags"),
  chapterTitle: document.getElementById("chapterTitle"),
  chapterStory: document.getElementById("chapterStory"),
  filterTabs: Array.from(document.querySelectorAll(".filter-tab")),
  sortSelect: document.getElementById("sortSelect"),
  searchInput: document.getElementById("searchInput"),
  toggleSelectModeBtn: document.getElementById("toggleSelectModeBtn"),
  downloadSelectedBtn: document.getElementById("downloadSelectedBtn"),
  emptyGallery: document.getElementById("emptyGallery"),
  masonryGrid: document.getElementById("masonryGrid"),

  lightbox: document.getElementById("lightbox"),
  lightboxBackdrop: document.getElementById("lightboxBackdrop"),
  lightboxCounter: document.getElementById("lightboxCounter"),
  lbZoomBtn: document.getElementById("lbZoomBtn"),
  lbCloseBtn: document.getElementById("lbCloseBtn"),
  lbPrevBtn: document.getElementById("lbPrevBtn"),
  lbNextBtn: document.getElementById("lbNextBtn"),
  lightboxStage: document.getElementById("lightboxStage"),
  lbMediaLoader: document.getElementById("lbMediaLoader"),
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

  setupModal: document.getElementById("setupModal"),
  setupModalBackdrop: document.getElementById("setupModalBackdrop"),
  closeSetupModalBtn: document.getElementById("closeSetupModalBtn"),
  modalFolderId: document.getElementById("modalFolderId"),
  inputFolderId: document.getElementById("inputFolderId"),
  inputApiKey: document.getElementById("inputApiKey"),
  inputAppsScriptUrl: document.getElementById("inputAppsScriptUrl"),
  resetLocalConfigBtn: document.getElementById("resetLocalConfigBtn"),
  saveAndConnectBtn: document.getElementById("saveAndConnectBtn"),

  toast: document.getElementById("toast")
};

let toastTimer = null;

function init() {
  applySiteTextAndTheme();
  bindEvents();
  fetchAndRender();
}

function applySiteTextAndTheme() {
  const cfg = window.MEMORIES_CONFIG || {};
  const site = cfg.site || {};
  if (site.title) {
    el.siteTitleNav.textContent = site.title;
    el.heroTitle.textContent = site.title;
    document.title = `${site.title} — Full-Resolution Memories`;
  }
  if (site.tagline) el.heroSubtitle.textContent = site.tagline;
  if (site.accentLabel) el.heroEyebrow.textContent = site.accentLabel;
  if (site.footerNote) el.footerNote.textContent = site.footerNote;

  const savedTheme = localStorage.getItem("travel_vault_theme_v2");
  const initialTheme = savedTheme || (cfg.ui && cfg.ui.defaultTheme) || "light";
  document.documentElement.setAttribute("data-theme", initialTheme);
}

function bindEvents() {
  el.brandHomeBtn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  el.backToChaptersBtn.addEventListener("click", () => showChaptersHome());
  el.viewAllMediaBtn.addEventListener("click", () => openChapter("__ALL__"));

  el.themeToggleBtn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("travel_vault_theme_v2", next);
  });

  if (el.setupGuideBtn) el.setupGuideBtn.addEventListener("click", openSetupModal);
  el.openConnectModalBtn.addEventListener("click", openSetupModal);
  el.errorSetupBtn.addEventListener("click", openSetupModal);
  el.dismissBannerBtn.addEventListener("click", () => el.statusBanner.classList.add("hidden"));

  el.closeSetupModalBtn.addEventListener("click", closeSetupModal);
  el.setupModalBackdrop.addEventListener("click", closeSetupModal);

  el.saveAndConnectBtn.addEventListener("click", () => {
    const folderId = extractFolderId(el.inputFolderId.value.trim());
    const apiKey = el.inputApiKey.value.trim();
    const appsScriptUrl = el.inputAppsScriptUrl.value.trim();
    saveLocalDriveOverride({ folderId, apiKey, appsScriptUrl });
    closeSetupModal();
    fetchAndRender();
  });

  el.resetLocalConfigBtn.addEventListener("click", () => {
    clearLocalDriveOverride();
    closeSetupModal();
    fetchAndRender();
  });

  el.retryLoadBtn.addEventListener("click", fetchAndRender);
  el.loadDemoFallbackBtn.addEventListener("click", () => {
    clearLocalDriveOverride();
    fetchAndRender(true);
  });

  for (const tab of el.filterTabs) {
    tab.addEventListener("click", () => {
      state.filter = tab.dataset.filter;
      for (const t of el.filterTabs) t.classList.toggle("active", t === tab);
      renderGallery();
    });
  }

  if (el.sortSelect) {
    el.sortSelect.addEventListener("change", (e) => {
      state.sortOrder = e.target.value;
      renderGallery();
    });
  }

  el.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value.trim().toLowerCase();
    renderGallery();
  });

  el.toggleSelectModeBtn.addEventListener("click", () => {
    state.selectMode = !state.selectMode;
    if (!state.selectMode) state.selectedIds.clear();
    updateSelectionUI();
    renderGallery();
  });

  el.downloadSelectedBtn.addEventListener("click", downloadSelectedItems);

  // Lightbox events
  el.lbCloseBtn.addEventListener("click", closeLightbox);
  el.lightboxBackdrop.addEventListener("click", closeLightbox);
  el.lbPrevBtn.addEventListener("click", () => navigateLightbox(-1));
  el.lbNextBtn.addEventListener("click", () => navigateLightbox(1));
  el.lbZoomBtn.addEventListener("click", toggleZoom);
  el.lbImage.addEventListener("click", toggleZoom);
  el.lbDownloadBtn.addEventListener("click", () => {
    const item = state.filteredItems[state.lightboxIndex];
    if (item) downloadOriginal(item, el.lbDownloadBtn, el.lbDownloadLabel);
  });

  // Keyboard navigation
  document.addEventListener("keydown", (e) => {
    if (!el.lightbox.classList.contains("hidden")) {
      if (e.key === "Escape") closeLightbox();
      else if (e.key === "ArrowLeft") navigateLightbox(-1);
      else if (e.key === "ArrowRight") navigateLightbox(1);
      else if (e.key.toLowerCase() === "d") {
        const item = state.filteredItems[state.lightboxIndex];
        if (item) downloadOriginal(item, el.lbDownloadBtn, el.lbDownloadLabel);
      }
    } else if (!el.setupModal.classList.contains("hidden") && e.key === "Escape") {
      closeSetupModal();
    }
  });

  // Mobile swipe navigation inside lightbox
  el.lightboxStage.addEventListener(
    "touchstart",
    (e) => {
      state.touchStartX = e.changedTouches[0].screenX;
    },
    { passive: true }
  );
  el.lightboxStage.addEventListener(
    "touchend",
    (e) => {
      if (state.zoomed) return;
      const dx = e.changedTouches[0].screenX - state.touchStartX;
      if (Math.abs(dx) > 55) {
        navigateLightbox(dx > 0 ? -1 : 1);
      }
    },
    { passive: true }
  );
}

function extractFolderId(input) {
  if (!input) return "";
  const match = input.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : input;
}

async function fetchAndRender(forceDemo = false) {
  el.loadingState.classList.remove("hidden");
  el.errorState.classList.add("hidden");
  el.chaptersSection.classList.add("hidden");
  el.gallerySection.classList.add("hidden");
  el.heroSection.classList.add("hidden");

  try {
    const result = await loadMemories({ forceDemo });
    state.mode = result.mode;
    state.chapters = result.chapters;

    el.loadingState.classList.add("hidden");
    updateStats();
    updateBanner();

    if (state.chapters.length === 0) {
      el.errorMessage.textContent =
        "The connected Google Drive folder is accessible, but no photos or videos were found inside it yet.";
      el.errorState.classList.remove("hidden");
      return;
    }

    // Open directly into the scrollable gallery instead of a folder card
    openChapter(state.chapters.length === 1 ? state.chapters[0].id : "__ALL__");
    startAutoSyncLoop();
  } catch (err) {
    el.loadingState.classList.add("hidden");
    el.errorMessage.textContent = `${err.message}. Verify the Drive folder is shared as "Anyone with the link can view" and check your API key / Apps Script URL.`;
    el.errorState.classList.remove("hidden");
  }
}

let autoSyncTimer = null;

function startAutoSyncLoop() {
  if (autoSyncTimer) clearInterval(autoSyncTimer);
  const cfgMs =
    (window.MEMORIES_CONFIG && window.MEMORIES_CONFIG.ui && window.MEMORIES_CONFIG.ui.autoSyncIntervalMs) ||
    30000;
  const intervalMs = state.mode === "manifest" ? Math.max(cfgMs, 60000) : cfgMs;
  if (state.mode === "demo") return;

  autoSyncTimer = setInterval(async () => {
    if (document.visibilityState !== "visible") return;
    if (!el.lightbox.classList.contains("hidden")) return;

    try {
      const prevIds = new Set(state.chapters.flatMap((c) => c.items.map((i) => i.id)));
      const next = await loadMemories();
      const nextItems = next.chapters.flatMap((c) => c.items);
      const addedCount = nextItems.filter((i) => !prevIds.has(i.id)).length;
      const changed = addedCount > 0 || nextItems.length !== prevIds.size;
      if (!changed || next.chapters.length === 0) return;

      const scrollY = window.scrollY;
      state.mode = next.mode;
      state.chapters = next.chapters;
      if (state.activeChapterId && !state.chapters.some((c) => c.id === state.activeChapterId) && state.activeChapterId !== "__ALL__") {
        state.activeChapterId = state.chapters.length === 1 ? state.chapters[0].id : "__ALL__";
      }
      updateStats();
      renderGallery();
      window.scrollTo({ top: scrollY });
      if (addedCount > 0) {
        showToast(`${addedCount} new ${addedCount === 1 ? "memory" : "memories"} added`);
      }
    } catch {
      // Silent retry on next interval
    }
  }, intervalMs);
}

function updateStats() {
  let photos = 0;
  let videos = 0;
  let bytes = 0;
  for (const ch of state.chapters) {
    photos += ch.photoCount;
    videos += ch.videoCount;
    bytes += ch.totalBytes;
  }
  el.statTrips.textContent = String(state.chapters.length);
  el.statPhotos.textContent = String(photos);
  el.statVideos.textContent = String(videos);
  el.statSize.textContent = formatBytes(bytes);
}

function updateBanner() {
  if (state.mode === "demo") {
    el.statusBannerMsg.textContent =
      "Previewing sample memories. Click 'Connect Drive Folder' to load your real photos & videos at 100% resolution.";
    el.statusBanner.classList.remove("hidden");
  } else {
    el.statusBanner.classList.add("hidden");
  }
}

function showChaptersHome() {
  state.activeChapterId = null;
  state.selectMode = false;
  state.selectedIds.clear();
  el.heroSection.classList.remove("hidden");
  el.chaptersSection.classList.remove("hidden");
  el.gallerySection.classList.add("hidden");
  renderChaptersGrid();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderChaptersGrid() {
  el.chaptersGrid.innerHTML = "";

  for (const ch of state.chapters) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "chapter-card";
    card.addEventListener("click", () => openChapter(ch.id));

    const img = document.createElement("img");
    img.className = "chapter-card-cover";
    img.src = ch.coverUrl;
    img.alt = ch.title;
    img.loading = "lazy";
    card.appendChild(img);

    const scrim = document.createElement("div");
    scrim.className = "chapter-card-scrim";
    card.appendChild(scrim);

    const badges = document.createElement("div");
    badges.className = "chapter-card-badges";

    const countBadge = document.createElement("span");
    countBadge.className = "chapter-badge";
    countBadge.textContent = `${ch.photoCount} photos${ch.videoCount ? ` · ${ch.videoCount} videos` : ""}`;
    badges.appendChild(countBadge);

    if (ch.totalBytes > 0) {
      const sizeBadge = document.createElement("span");
      sizeBadge.className = "chapter-badge";
      sizeBadge.textContent = formatBytes(ch.totalBytes);
      badges.appendChild(sizeBadge);
    }
    card.appendChild(badges);

    const content = document.createElement("div");
    content.className = "chapter-card-content";

    if (ch.date || ch.location) {
      const meta = document.createElement("span");
      meta.className = "chapter-card-date";
      meta.textContent = [ch.date, ch.location].filter(Boolean).join(" · ");
      content.appendChild(meta);
    }

    const title = document.createElement("h3");
    title.className = "chapter-card-title";
    title.textContent = ch.title;
    content.appendChild(title);

    const sub = document.createElement("p");
    sub.className = "chapter-card-subtitle";
    sub.textContent = ch.story;
    content.appendChild(sub);

    card.appendChild(content);
    el.chaptersGrid.appendChild(card);
  }
}

function openChapter(chapterId) {
  state.activeChapterId = chapterId;
  state.filter = "all";
  state.search = "";
  state.selectMode = false;
  state.selectedIds.clear();
  el.searchInput.value = "";
  for (const t of el.filterTabs) t.classList.toggle("active", t.dataset.filter === "all");

  el.heroSection.classList.add("hidden");
  el.chaptersSection.classList.add("hidden");
  el.gallerySection.classList.remove("hidden");

  renderChapterHeader();
  updateSelectionUI();
  renderGallery();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function getActiveItems() {
  if (state.activeChapterId === "__ALL__") {
    return state.chapters.flatMap((c) => c.items);
  }
  const ch = state.chapters.find((c) => c.id === state.activeChapterId);
  return ch ? ch.items : [];
}

function renderChapterHeader() {
  const siteTitle =
    (window.MEMORIES_CONFIG && window.MEMORIES_CONFIG.site && window.MEMORIES_CONFIG.site.title) ||
    "VAGAMON 2026";

  el.backToChaptersBtn.classList.add("hidden");
  el.chapterTags.classList.add("hidden");
  el.chapterStory.classList.add("hidden");
  el.chapterTitle.textContent = siteTitle;
}

function addTag(text) {
  const span = document.createElement("span");
  span.className = "chapter-tag";
  span.textContent = text;
  el.chapterTags.appendChild(span);
}

function renderGallery() {
  const allItems = getActiveItems();
  const filteredBase = allItems.filter((item) => {
    if (state.filter !== "all" && item.type !== state.filter) return false;
    if (state.search) {
      const hay = `${item.name} ${formatDate(item.createdTime)}`.toLowerCase();
      if (!hay.includes(state.search)) return false;
    }
    return true;
  });

  const filtered = state.sortOrder === "newest" ? [...filteredBase].reverse() : filteredBase;

  state.filteredItems = filtered;
  el.masonryGrid.innerHTML = "";
  el.emptyGallery.classList.toggle("hidden", filtered.length > 0);

  const revealObserver =
    typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                entry.target.classList.add("in-view");
                revealObserver.unobserve(entry.target);
              }
            });
          },
          { rootMargin: "60px 0px" }
        )
      : null;

  filtered.forEach((item, index) => {
    const card = document.createElement("article");
    card.className = "media-card";
    card.style.transitionDelay = `${Math.min(index % 12, 8) * 35}ms`;
    if (state.selectedIds.has(item.id)) card.classList.add("selected");
    card.tabIndex = 0;

    card.addEventListener("click", (e) => {
      if (e.target.closest(".quick-dl-btn")) return;
      if (state.selectMode) {
        toggleItemSelected(item.id, card);
      } else {
        openLightbox(index);
      }
    });

    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (state.selectMode) toggleItemSelected(item.id, card);
        else openLightbox(index);
      }
    });

    const img = document.createElement("img");
    img.className = "media-thumb";
    img.src = item.thumbnailUrl;
    img.alt = item.name;
    img.loading = "lazy";
    if (item.width && item.height) {
      img.style.aspectRatio = `${item.width} / ${item.height}`;
    }
    card.appendChild(img);

    if (item.type === "video") {
      const vBadge = document.createElement("span");
      vBadge.className = "video-badge";
      vBadge.textContent = item.durationMs ? `▶ ${formatDuration(item.durationMs)}` : "▶ Video";
      card.appendChild(vBadge);
    }

    if (state.selectMode) {
      const box = document.createElement("span");
      box.className = "select-checkbox";
      box.textContent = state.selectedIds.has(item.id) ? "✓" : "";
      card.appendChild(box);
    }

    const overlay = document.createElement("div");
    overlay.className = "media-overlay";

    const resBadge = document.createElement("span");
    resBadge.className = "media-res-badge";
    const dims = item.width && item.height ? `${item.width}×${item.height}` : item.type.toUpperCase();
    resBadge.textContent = item.sizeBytes ? `${dims} · ${formatBytes(item.sizeBytes)}` : dims;
    overlay.appendChild(resBadge);

    const dlBtn = document.createElement("button");
    dlBtn.type = "button";
    dlBtn.className = "quick-dl-btn";
    dlBtn.title = "Download Original";
    dlBtn.setAttribute("aria-label", `Download ${item.name}`);
    dlBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
    dlBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      downloadOriginal(item);
    });
    overlay.appendChild(dlBtn);

    card.appendChild(overlay);
    el.masonryGrid.appendChild(card);
    if (revealObserver) {
      revealObserver.observe(card);
    } else {
      card.classList.add("in-view");
    }
  });
}

function toggleItemSelected(id, cardEl) {
  if (state.selectedIds.has(id)) state.selectedIds.delete(id);
  else state.selectedIds.add(id);
  cardEl.classList.toggle("selected", state.selectedIds.has(id));
  const box = cardEl.querySelector(".select-checkbox");
  if (box) box.textContent = state.selectedIds.has(id) ? "✓" : "";
  updateSelectionUI();
}

function updateSelectionUI() {
  el.toggleSelectModeBtn.textContent = state.selectMode ? "Cancel" : "Select";
  const count = state.selectedIds.size;
  el.downloadSelectedBtn.classList.toggle("hidden", !state.selectMode || count === 0);
  el.downloadSelectedBtn.textContent = `Download (${count})`;
}

async function downloadSelectedItems() {
  const chosen = state.filteredItems.filter((item) => state.selectedIds.has(item.id));
  if (chosen.length === 0) return;

  showToast(`Starting ${chosen.length} full-resolution download${chosen.length > 1 ? "s" : ""}…`);
  for (const item of chosen) {
    await downloadOriginal(item);
    await new Promise((r) => setTimeout(r, 350));
  }
}

/* ---------------- Tap-to-View Lightbox ---------------- */

function openLightbox(index) {
  state.lightboxIndex = index;
  state.zoomed = false;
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
  el.lbImage.classList.remove("zoomed");
  document.body.style.overflow = "";
}

function navigateLightbox(delta) {
  const total = state.filteredItems.length;
  if (total === 0) return;
  state.lightboxIndex = (state.lightboxIndex + delta + total) % total;
  state.zoomed = false;
  el.lbImage.classList.remove("zoomed");
  renderLightboxItem();
}

function toggleZoom() {
  if (el.lbImage.classList.contains("hidden")) return;
  state.zoomed = !state.zoomed;
  el.lbImage.classList.toggle("zoomed", state.zoomed);
}

function renderLightboxItem() {
  const item = state.filteredItems[state.lightboxIndex];
  if (!item) return;

  el.lightboxCounter.textContent = `${state.lightboxIndex + 1} / ${state.filteredItems.length}`;
  el.lbFilename.textContent = item.name;

  const specParts = [];
  if (item.width && item.height) specParts.push(`${item.width} × ${item.height}`);
  if (item.sizeBytes) specParts.push(formatBytes(item.sizeBytes));
  if (item.camera) specParts.push(item.camera);
  if (item.createdTime) specParts.push(formatDate(item.createdTime));
  specParts.push("100% Original File");
  el.lbSpecs.textContent = specParts.join(" · ");

  el.lbDownloadLabel.textContent = item.sizeBytes
    ? `Download Original (${formatBytes(item.sizeBytes)})`
    : "Download Original";
  el.lbDownloadBtn.disabled = false;

  // Reset stage elements
  el.lbImage.classList.add("hidden");
  el.lbVideo.classList.add("hidden");
  el.lbVideo.pause();
  el.lbVideo.removeAttribute("src");
  el.lbEmbed.classList.add("hidden");
  el.lbEmbed.src = "about:blank";
  el.lbFallback.classList.add("hidden");
  el.lbMediaLoader.classList.remove("hidden");

  if (item.type === "photo") {
    el.lbZoomBtn.classList.remove("hidden");
    const loaderImg = new Image();
    loaderImg.onload = () => {
      el.lbImage.src = item.previewUrl;
      el.lbImage.alt = item.name;
      el.lbMediaLoader.classList.add("hidden");
      el.lbImage.classList.remove("hidden");
    };
    loaderImg.onerror = () => {
      el.lbMediaLoader.classList.add("hidden");
      showLightboxFallback(item, "Couldn't preview this image format in the browser, but you can download the untouched original file.");
    };
    loaderImg.src = item.previewUrl;
  } else {
    el.lbZoomBtn.classList.add("hidden");
    if (item.isEmbedPreview) {
      el.lbEmbed.src = item.previewUrl;
      el.lbEmbed.onload = () => {
        el.lbMediaLoader.classList.add("hidden");
      };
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
      showLightboxFallback(
        item,
        "Your browser can't play this video codec directly (common for iPhone HEVC/MOV), but Download Original saves the untouched video."
      );
    };
  }
}

function showLightboxFallback(item, message) {
  el.lbFallbackMsg.textContent = message;
  el.lbOpenDriveLink.href = item.webViewLink || item.previewUrl;
  el.lbFallback.classList.remove("hidden");
}

/* ---------------- 100% Original Resolution Download ---------------- */

async function downloadOriginal(item, buttonEl = null, labelEl = null) {
  const maxBlobMB =
    (window.MEMORIES_CONFIG && window.MEMORIES_CONFIG.ui && window.MEMORIES_CONFIG.ui.maxInlineBlobDownloadMB) ||
    85;
  const maxBytes = maxBlobMB * 1024 * 1024;

  // Demo data URLs or small CORS-capable API media downloads stream to Blob so exact filename is preserved
  if (item.canFetchBlob && (!item.sizeBytes || item.sizeBytes <= maxBytes)) {
    const originalLabel = labelEl ? labelEl.textContent : "";
    if (buttonEl) buttonEl.disabled = true;
    if (labelEl) labelEl.textContent = "Preparing original…";

    try {
      const response = await fetch(item.downloadUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      let blob;
      if (response.body && response.headers.get("Content-Length") && labelEl) {
        const total = Number(response.headers.get("Content-Length"));
        const reader = response.body.getReader();
        const chunks = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.length;
          if (total > 0) {
            const pct = Math.min(100, Math.round((received / total) * 100));
            labelEl.textContent = `Downloading ${pct}%`;
          }
        }
        blob = new Blob(chunks, { type: item.mimeType || "application/octet-stream" });
      } else {
        blob = await response.blob();
      }

      const blobUrl = URL.createObjectURL(blob);
      triggerBrowserDownload(blobUrl, item.name);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
      showToast(`Saved ${item.name} (100% original)`);
      return;
    } catch {
      // Fallback to Google Drive's native attachment download URL
    } finally {
      if (buttonEl) buttonEl.disabled = false;
      if (labelEl && originalLabel) labelEl.textContent = originalLabel;
    }
  }

  // Direct native browser download for large videos (>85 MB) or Apps Script mode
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

/* ---------------- Setup Modal ---------------- */

function openSetupModal() {
  const cfg = getEffectiveDriveConfig();
  el.modalFolderId.textContent = cfg.folderId || "(not set)";
  el.inputFolderId.value = cfg.folderId;
  el.inputApiKey.value = cfg.apiKey;
  el.inputAppsScriptUrl.value = cfg.appsScriptUrl;
  el.setupModal.classList.remove("hidden");
}

function closeSetupModal() {
  el.setupModal.classList.add("hidden");
}

/* ---------------- Utilities ---------------- */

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
