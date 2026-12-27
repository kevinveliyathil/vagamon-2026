/**
 * Travel Memories — Site & Google Drive Configuration
 *
 * Pre-configured with your Google Drive folder ID.
 * To connect your live Drive photos & videos, fill in EITHER:
 *   1. `googleDrive.apiKey` (recommended — fast, read-only Google Cloud API key), OR
 *   2. `googleDrive.appsScriptUrl` (no API key needed — deploy `apps-script/Code.gs`).
 *
 * See README.md for the 2-minute setup & GitHub Pages deployment guide.
 */
window.MEMORIES_CONFIG = {
  site: {
    title: "Our Travel Vault",
    tagline: "Every frame, untouched. Tap any memory to view and download at 100% original resolution.",
    accentLabel: "Original Quality · Zero Compression",
    footerNote: "Made for the crew · Stored on Google Drive in full resolution"
  },

  googleDrive: {
    // Extracted from: https://drive.google.com/drive/u/0/folders/1toIukf68pDOnyPGSZJMU91Yrb5V3ORJA
    folderId: "1toIukf68pDOnyPGSZJMU91Yrb5V3ORJA",

    // Option A (Recommended): Paste your restricted Google Drive API v3 key here
    apiKey: "",

    // Option B (No API Key): Paste your deployed Google Apps Script Web App URL here
    appsScriptUrl: "",

    // Name used if you place photos/videos directly in the root folder instead of subfolders
    rootTripTitle: "Vagamon 2026",
    rootTripSubtitle: "Shared moments straight from the camera roll"
  },

  /**
   * Optional: Customize how specific Drive subfolder names appear as Trip Chapters.
   * Match the exact folder name in Google Drive as the key.
   */
  tripOverrides: {
    // Example:
    // "Goa 2025": {
    //   title: "Goa Sunsets & Scooters",
    //   date: "Dec 2025",
    //   location: "North Goa, India",
    //   story: "Four days of beach shacks, late-night rides, and zero alarms."
    // }
  },

  ui: {
    defaultTheme: "dark", // "dark" | "light"
    enableMultiSelectDownload: true,
    maxInlineBlobDownloadMB: 85 // Files larger than this stream via native browser download
  }
};
