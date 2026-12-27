/**
 * Drive Data Layer
 * Supports:
 *  1. Google Drive API v3 (apiKey) — full EXIF dimensions, fast thumbnails, direct CORS media & download
 *  2. Google Apps Script Web App (appsScriptUrl) — zero API key needed
 *  3. Local manifest.json — pre-indexed Drive folder with zero API key needed
 *  4. Local Sample Gallery — fallback preview when none of the above are configured yet
 */

(() => {
const STORAGE_KEY = "travel_vault_drive_override_v1";
const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3/files";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const NATIVE_BROWSER_IMAGES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/svg+xml"
]);

function getEffectiveDriveConfig() {
  const base = (window.MEMORIES_CONFIG && window.MEMORIES_CONFIG.googleDrive) || {};
  let saved = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) saved = JSON.parse(raw);
  } catch {
    saved = {};
  }

  return {
    folderId: (saved.folderId || base.folderId || "").trim(),
    apiKey: (saved.apiKey !== undefined ? saved.apiKey : base.apiKey || "").trim(),
    appsScriptUrl: (saved.appsScriptUrl !== undefined ? saved.appsScriptUrl : base.appsScriptUrl || "").trim(),
    rootTripTitle: base.rootTripTitle || "All Trip Memories",
    rootTripSubtitle: base.rootTripSubtitle || "Shared moments straight from the camera roll",
    hasLocalOverride: Boolean(saved.folderId || saved.apiKey || saved.appsScriptUrl)
  };
}

function saveLocalDriveOverride(override) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(override));
}

function clearLocalDriveOverride() {
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Loads chapters and media items from the configured provider.
 * @returns {Promise<{mode: 'apiKey'|'appsScript'|'demo', chapters: Array}>}
 */
async function loadMemories({ forceDemo = false } = {}) {
  if (forceDemo) {
    return { mode: "demo", chapters: buildDemoChapters() };
  }

  const cfg = getEffectiveDriveConfig();

  if (cfg.apiKey && cfg.folderId) {
    try {
      const chapters = await loadViaDriveApi(cfg);
      return { mode: "apiKey", chapters };
    } catch (err) {
      const fallback = await loadViaManifest(cfg);
      if (fallback && fallback.length > 0) return { mode: "manifest", chapters: fallback };
      throw err;
    }
  }

  if (cfg.appsScriptUrl && cfg.folderId) {
    try {
      const chapters = await loadViaAppsScript(cfg);
      return { mode: "appsScript", chapters };
    } catch (err) {
      const fallback = await loadViaManifest(cfg);
      if (fallback && fallback.length > 0) return { mode: "manifest", chapters: fallback };
      throw err;
    }
  }

  const manifestChapters = await loadViaManifest(cfg);
  if (manifestChapters && manifestChapters.length > 0) {
    return { mode: "manifest", chapters: manifestChapters };
  }

  return { mode: "demo", chapters: buildDemoChapters() };
}

async function listDriveChildren(folderId, apiKey) {
  const allFiles = [];
  let pageToken = "";

  const fields =
    "nextPageToken,files(id,name,mimeType,size,createdTime,modifiedTime,thumbnailLink,webContentLink,webViewLink,imageMediaMetadata(width,height,time,cameraMake,cameraModel),videoMediaMetadata(width,height,durationMillis))";

  do {
    const params = new URLSearchParams({
      q: `'${folderId}' in parents and trashed = false`,
      fields,
      pageSize: "1000",
      orderBy: "folder,createdTime desc",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
      key: apiKey
    });
    if (pageToken) params.set("pageToken", pageToken);

    const res = await fetch(`${DRIVE_API_BASE}?${params.toString()}`);
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const msg = errData?.error?.message || `Google Drive API error (${res.status})`;
      throw new Error(msg);
    }

    const data = await res.json();
    if (Array.isArray(data.files)) {
      allFiles.push(...data.files);
    }
    pageToken = data.nextPageToken || "";
  } while (pageToken);

  return allFiles;
}

async function collectFolderTreeMedia(folderId, apiKey) {
  const children = await listDriveChildren(folderId, apiKey);
  const media = [];
  const subFolders = [];

  for (const entry of children) {
    if (entry.mimeType === FOLDER_MIME) {
      subFolders.push(entry);
    } else if (entry.mimeType?.startsWith("image/") || entry.mimeType?.startsWith("video/")) {
      media.push(normalizeDriveApiFile(entry, apiKey));
    }
  }

  if (subFolders.length > 0) {
    const nestedLists = await Promise.all(
      subFolders.map((sub) => collectFolderTreeMedia(sub.id, apiKey))
    );
    for (const list of nestedLists) media.push(...list);
  }

  return media;
}

async function loadViaDriveApi(cfg) {
  const rootChildren = await listDriveChildren(cfg.folderId, cfg.apiKey);
  const folders = rootChildren.filter((f) => f.mimeType === FOLDER_MIME);
  const rootMedia = rootChildren
    .filter((f) => f.mimeType?.startsWith("image/") || f.mimeType?.startsWith("video/"))
    .map((f) => normalizeDriveApiFile(f, cfg.apiKey));

  const chapters = [];

  // Load each subfolder as a Trip Chapter in parallel
  const folderResults = await Promise.all(
    folders.map(async (folder) => {
      const items = await collectFolderTreeMedia(folder.id, cfg.apiKey);
      return { folder, items };
    })
  );

  for (const { folder, items } of folderResults) {
    if (items.length === 0) continue;
    chapters.push(buildChapter(folder.id, folder.name, folder.createdTime, items));
  }

  if (rootMedia.length > 0) {
    chapters.unshift(
      buildChapter(cfg.folderId, cfg.rootTripTitle, new Date().toISOString(), rootMedia, {
        subtitle: cfg.rootTripSubtitle
      })
    );
  }

  return chapters;
}

function normalizeDriveApiFile(file, apiKey) {
  const isVideo = file.mimeType.startsWith("video/");
  const isNativeImage = NATIVE_BROWSER_IMAGES.has(file.mimeType.toLowerCase());
  const rawThumb = file.thumbnailLink
    ? file.thumbnailLink.replace(/=s\d+$/, "=w720")
    : `https://lh3.googleusercontent.com/d/${file.id}=w720`;

  const altMediaUrl = `${DRIVE_API_BASE}/${file.id}?alt=media&key=${encodeURIComponent(apiKey)}`;
  const fallbackDownloadUrl =
    file.webContentLink ||
    `https://drive.usercontent.google.com/download?id=${file.id}&export=download&confirm=t`;

  let previewUrl = altMediaUrl;
  let previewIsRender = false;
  if (!isVideo && !isNativeImage) {
    // Browser cannot natively render HEIC/RAW in <img>, so display Drive's high-res JPEG render while downloading untouched original
    previewUrl = file.thumbnailLink
      ? file.thumbnailLink.replace(/=s\d+$/, "=s2048")
      : `https://lh3.googleusercontent.com/d/${file.id}=s2048`;
    previewIsRender = true;
  }

  const imgMeta = file.imageMediaMetadata || {};
  const vidMeta = file.videoMediaMetadata || {};
  const width = imgMeta.width || vidMeta.width || 0;
  const height = imgMeta.height || vidMeta.height || 0;

  return {
    id: file.id,
    name: file.name,
    type: isVideo ? "video" : "photo",
    mimeType: file.mimeType,
    sizeBytes: Number(file.size || 0),
    width,
    height,
    durationMs: Number(vidMeta.durationMillis || 0),
    createdTime: imgMeta.time || file.createdTime || file.modifiedTime,
    camera: [imgMeta.cameraMake, imgMeta.cameraModel].filter(Boolean).join(" "),
    thumbnailUrl: rawThumb,
    previewUrl,
    previewIsRender,
    downloadUrl: altMediaUrl,
    fallbackDownloadUrl,
    canFetchBlob: true,
    webViewLink: file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`
  };
}

async function loadViaAppsScript(cfg) {
  const url = `${cfg.appsScriptUrl}?folderId=${encodeURIComponent(cfg.folderId)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Apps Script request failed (${res.status})`);
  }
  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error || "Apps Script returned an error");
  }
  return normalizeExternalChapters(data.chapters || [], cfg);
}

async function loadViaManifest(cfg) {
  try {
    const res = await fetch("./manifest.json", { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !Array.isArray(data.chapters)) return null;
    return normalizeExternalChapters(data.chapters, cfg);
  } catch {
    return null;
  }
}

function normalizeExternalChapters(rawChapters, cfg) {
  const chapters = [];
  for (const ch of rawChapters) {
    const isRoot = ch.name === "__ROOT__";
    const title = isRoot ? cfg.rootTripTitle : ch.name;
    const normalizedItems = (ch.items || []).map((item) => {
      const id = item.id;
      const mime = item.mimeType || "";
      const isVideo = mime.startsWith("video/");
      return {
        id,
        name: item.name,
        type: isVideo ? "video" : "photo",
        mimeType: mime,
        sizeBytes: Number(item.size || 0),
        width: Number(item.width || 0),
        height: Number(item.height || 0),
        durationMs: Number(item.durationMillis || 0),
        createdTime: item.createdTime || item.modifiedTime,
        camera: "",
        thumbnailUrl: item.thumbnailUrl || `https://lh3.googleusercontent.com/d/${id}=w800`,
        previewUrl:
          item.previewUrl ||
          (isVideo
            ? `https://drive.google.com/file/d/${id}/preview`
            : `https://lh3.googleusercontent.com/d/${id}=s0`),
        previewIsRender: false,
        downloadUrl:
          item.downloadUrl ||
          `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`,
        fallbackDownloadUrl:
          item.downloadUrl ||
          `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`,
        canFetchBlob: false,
        isEmbedPreview: isVideo,
        webViewLink: item.webViewLink || `https://drive.google.com/file/d/${id}/view`
      };
    });

    if (normalizedItems.length > 0) {
      chapters.push(
        buildChapter(
          ch.id,
          title,
          ch.createdTime,
          normalizedItems,
          isRoot ? { subtitle: cfg.rootTripSubtitle } : {}
        )
      );
    }
  }
  return chapters;
}

function buildChapter(id, rawName, createdTime, items, defaults = {}) {
  const overrides = (window.MEMORIES_CONFIG && window.MEMORIES_CONFIG.tripOverrides) || {};
  const custom = overrides[rawName] || {};

  // Sort chronologically by capture date/time (oldest -> newest by default)
  const sorted = [...items].sort((a, b) => compareByTimeAndDate(a, b));

  // Pick a file starting with "cover" if present, else the first photo, else first item
  const coverItem =
    sorted.find((item) => /^cover\b/i.test(item.name) && item.type === "photo") ||
    sorted.find((item) => item.type === "photo") ||
    sorted[0];

  const photoCount = sorted.filter((i) => i.type === "photo").length;
  const videoCount = sorted.filter((i) => i.type === "video").length;
  const totalBytes = sorted.reduce((acc, i) => acc + (i.sizeBytes || 0), 0);

  return {
    id,
    rawName,
    title: custom.title || rawName,
    date: custom.date || formatMonthYear(sorted[0]?.createdTime || createdTime),
    location: custom.location || "",
    story:
      custom.story ||
      defaults.subtitle ||
      `${photoCount} photo${photoCount === 1 ? "" : "s"}${videoCount ? ` · ${videoCount} video${videoCount === 1 ? "" : "s"}` : ""} in full original resolution`,
    coverUrl: coverItem ? coverItem.thumbnailUrl : "",
    photoCount,
    videoCount,
    totalBytes,
    items: sorted
  };
}

function compareByTimeAndDate(a, b) {
  const ta = extractFilenameTimestamp(a.name);
  const tb = extractFilenameTimestamp(b.name);
  if (ta !== null && tb !== null && ta !== tb) return ta - tb;

  const da = Date.parse(a.createdTime || "") || 0;
  const db = Date.parse(b.createdTime || "") || 0;
  // When Drive upload times are from the same upload window, preserve camera shot sequence
  if (Math.abs(da - db) > 86400000) return da - db;

  return String(a.name || "").localeCompare(String(b.name || ""), undefined, {
    numeric: true,
    sensitivity: "base"
  });
}

function extractFilenameTimestamp(name) {
  if (!name) return null;
  const m = String(name).match(/(20\d{2})[-_]?([01]\d)[-_]?([0-3]\d)[-_ T]?([0-2]\d)([0-5]\d)([0-5]\d)?/);
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || "00"}Z`;
  const ts = Date.parse(iso);
  return Number.isNaN(ts) ? null : ts;
}

function formatMonthYear(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

/* ---------------- Built-in Offline Demo Generator ---------------- */

function makeSvgCard(title, subtitle, palette) {
  const [c1, c2, c3] = palette;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="55%" stop-color="${c2}"/>
        <stop offset="100%" stop-color="${c3}"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="900" fill="url(#g)"/>
    <circle cx="920" cy="210" r="110" fill="rgba(255,245,220,0.28)"/>
    <path d="M0 640 Q280 510 580 610 T1200 540 L1200 900 L0 900 Z" fill="rgba(12,14,18,0.34)"/>
    <path d="M0 730 Q350 640 720 710 T1200 680 L1200 900 L0 900 Z" fill="rgba(12,14,18,0.52)"/>
    <text x="72" y="775" fill="#ffffff" font-family="Georgia, serif" font-size="54" font-weight="bold">${title}</text>
    <text x="72" y="830" fill="rgba(255,255,255,0.8)" font-family="sans-serif" font-size="28">${subtitle}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildDemoChapters() {
  const goaItems = [
    {
      id: "demo-1",
      name: "IMG_4821_Sunset_Chapora.JPG",
      type: "photo",
      mimeType: "image/svg+xml",
      sizeBytes: 6420120,
      width: 4032,
      height: 3024,
      durationMs: 0,
      createdTime: "2026-02-14T18:12:00Z",
      camera: "Sample Camera",
      thumbnailUrl: makeSvgCard("Chapora Golden Hour", "4032 × 3024 · Sample Photo", ["#f2994a", "#eb5757", "#2c1e38"]),
      previewUrl: makeSvgCard("Chapora Golden Hour", "4032 × 3024 · Sample Photo", ["#f2994a", "#eb5757", "#2c1e38"]),
      downloadUrl: makeSvgCard("Chapora Golden Hour", "4032 × 3024 · Sample Photo", ["#f2994a", "#eb5757", "#2c1e38"]),
      fallbackDownloadUrl: "",
      canFetchBlob: true,
      isDemo: true
    },
    {
      id: "demo-2",
      name: "IMG_4859_Beach_Shack_Night.JPG",
      type: "photo",
      mimeType: "image/svg+xml",
      sizeBytes: 5180400,
      width: 4032,
      height: 3024,
      durationMs: 0,
      createdTime: "2026-02-14T21:05:00Z",
      camera: "Sample Camera",
      thumbnailUrl: makeSvgCard("Anjuna Bonfire", "4032 × 3024 · Sample Photo", ["#1e3c72", "#2a5298", "#161925"]),
      previewUrl: makeSvgCard("Anjuna Bonfire", "4032 × 3024 · Sample Photo", ["#1e3c72", "#2a5298", "#161925"]),
      downloadUrl: makeSvgCard("Anjuna Bonfire", "4032 × 3024 · Sample Photo", ["#1e3c72", "#2a5298", "#161925"]),
      fallbackDownloadUrl: "",
      canFetchBlob: true,
      isDemo: true
    },
    {
      id: "demo-3",
      name: "IMG_4902_Coastal_Scooter_Ride.JPG",
      type: "photo",
      mimeType: "image/svg+xml",
      sizeBytes: 7240900,
      width: 4032,
      height: 3024,
      durationMs: 0,
      createdTime: "2026-02-15T10:30:00Z",
      camera: "Sample Camera",
      thumbnailUrl: makeSvgCard("Parra Palm Road", "4032 × 3024 · Sample Photo", ["#11998e", "#38ef7d", "#133b32"]),
      previewUrl: makeSvgCard("Parra Palm Road", "4032 × 3024 · Sample Photo", ["#11998e", "#38ef7d", "#133b32"]),
      downloadUrl: makeSvgCard("Parra Palm Road", "4032 × 3024 · Sample Photo", ["#11998e", "#38ef7d", "#133b32"]),
      fallbackDownloadUrl: "",
      canFetchBlob: true,
      isDemo: true
    }
  ];

  const mountainItems = [
    {
      id: "demo-4",
      name: "DSC_1044_Misty_Pass.JPG",
      type: "photo",
      mimeType: "image/svg+xml",
      sizeBytes: 8910200,
      width: 6000,
      height: 4000,
      durationMs: 0,
      createdTime: "2026-05-03T07:45:00Z",
      camera: "Sample Camera",
      thumbnailUrl: makeSvgCard("Sunrise Above Clouds", "6000 × 4000 · Sample Photo", ["#3a6186", "#89253e", "#1d1b2f"]),
      previewUrl: makeSvgCard("Sunrise Above Clouds", "6000 × 4000 · Sample Photo", ["#3a6186", "#89253e", "#1d1b2f"]),
      downloadUrl: makeSvgCard("Sunrise Above Clouds", "6000 × 4000 · Sample Photo", ["#3a6186", "#89253e", "#1d1b2f"]),
      fallbackDownloadUrl: "",
      canFetchBlob: true,
      isDemo: true
    },
    {
      id: "demo-5",
      name: "DSC_1098_Camp_Chai.JPG",
      type: "photo",
      mimeType: "image/svg+xml",
      sizeBytes: 5890000,
      width: 4032,
      height: 3024,
      durationMs: 0,
      createdTime: "2026-05-03T16:20:00Z",
      camera: "Sample Camera",
      thumbnailUrl: makeSvgCard("Riverside Campfire", "4032 × 3024 · Sample Photo", ["#c97b2c", "#783f04", "#1b1410"]),
      previewUrl: makeSvgCard("Riverside Campfire", "4032 × 3024 · Sample Photo", ["#c97b2c", "#783f04", "#1b1410"]),
      downloadUrl: makeSvgCard("Riverside Campfire", "4032 × 3024 · Sample Photo", ["#c97b2c", "#783f04", "#1b1410"]),
      fallbackDownloadUrl: "",
      canFetchBlob: true,
      isDemo: true
    }
  ];

  return [
    buildChapter("demo-goa", "Goa Coastline Escape (Sample)", "2026-02-14T18:12:00Z", goaItems, {
      subtitle: "Sample Trip Chapter — connect your Drive folder to replace with your real trips"
    }),
    buildChapter("demo-hills", "Mountain Roadtrip (Sample)", "2026-05-03T07:45:00Z", mountainItems, {
      subtitle: "Subfolders in your Google Drive automatically become Trip Chapters like this"
    })
  ];
}

window.DriveApi = {
  getEffectiveDriveConfig,
  saveLocalDriveOverride,
  clearLocalDriveOverride,
  loadMemories
};
})();
