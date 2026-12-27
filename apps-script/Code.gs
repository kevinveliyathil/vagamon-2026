/**
 * Google Apps Script Bridge (Optional — Use if you don't want a Google Cloud API Key)
 *
 * Setup (60 seconds):
 * 1. Go to https://script.google.com -> New project
 * 2. Paste this entire file into Code.gs
 * 3. Click Deploy -> New deployment -> Select type: "Web app"
 *    - Execute as: "Me"
 *    - Who has access: "Anyone"
 * 4. Authorize Drive read access and copy the Web App URL into `config.js` -> `googleDrive.appsScriptUrl`.
 */

const DEFAULT_FOLDER_ID = "1toIukf68pDOnyPGSZJMU91Yrb5V3ORJA";

function doGet(e) {
  const folderId = (e && e.parameter && e.parameter.folderId) ? e.parameter.folderId : DEFAULT_FOLDER_ID;
  try {
    const rootFolder = DriveApp.getFolderById(folderId);
    const chapters = [];

    // 1. Collect subfolders as Trip Chapters
    const subFolders = rootFolder.getFolders();
    while (subFolders.hasNext()) {
      const sub = subFolders.next();
      const items = collectMediaInFolder(sub);
      if (items.length > 0) {
        chapters.push({
          id: sub.getId(),
          name: sub.getName(),
          createdTime: sub.getDateCreated().toISOString(),
          items: items
        });
      }
    }

    // 2. Collect any root-level media items as a chapter
    const rootItems = collectDirectMedia(rootFolder);
    if (rootItems.length > 0) {
      chapters.unshift({
        id: rootFolder.getId(),
        name: "__ROOT__",
        createdTime: rootFolder.getDateCreated().toISOString(),
        items: rootItems
      });
    }

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, folderId: folderId, chapters: chapters }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function collectMediaInFolder(folder) {
  let items = collectDirectMedia(folder);
  const nested = folder.getFolders();
  while (nested.hasNext()) {
    items = items.concat(collectMediaInFolder(nested.next()));
  }
  return items;
}

function collectDirectMedia(folder) {
  const items = [];
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    const mime = file.getMimeType() || "";
    if (!mime.startsWith("image/") && !mime.startsWith("video/")) continue;

    const id = file.getId();
    items.push({
      id: id,
      name: file.getName(),
      mimeType: mime,
      size: file.getSize(),
      createdTime: file.getDateCreated().toISOString(),
      modifiedTime: file.getLastUpdated().toISOString(),
      thumbnailUrl: "https://lh3.googleusercontent.com/d/" + id + "=w800",
      previewUrl: mime.startsWith("image/")
        ? "https://lh3.googleusercontent.com/d/" + id + "=s0"
        : "https://drive.google.com/file/d/" + id + "/preview",
      downloadUrl: "https://drive.usercontent.google.com/download?id=" + id + "&export=download&confirm=t",
      webViewLink: file.getUrl()
    });
  }
  return items;
}
