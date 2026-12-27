# Our Travel Vault — Full-Resolution Google Drive Gallery

A fast, mobile-friendly website for your travel photos & videos stored on **Google Drive**, designed to host on **GitHub Pages** or **Vercel** with **zero compression** on downloads.

- **Trip Chapters & Cover Cards:** Every subfolder in your Google Drive folder automatically becomes a Trip Chapter card (and root files automatically group into *All Trip Memories*).
- **Tap-to-View Lightbox:** Full-screen viewer with photo zoom, swipe/arrow navigation, video playback, and EXIF resolution/camera specs.
- **1-Tap Full-Resolution Download:** Thumbnails load fast for smooth scrolling, while **Download Original** fetches the untouched original photo or video from Google Drive.

---

## Step 1: Share Your Google Drive Folder

Your folder ID (`1toIukf68pDOnyPGSZJMU91Yrb5V3ORJA`) is already set in `config.js`.

1. Open your folder on Google Drive: `https://drive.google.com/drive/u/0/folders/1toIukf68pDOnyPGSZJMU91Yrb5V3ORJA`
2. Click **Share** → **General access** → change to **Anyone with the link** (**Viewer**).
3. *(Recommended)* Create subfolders inside it for each trip (e.g., `Goa 2025`, `Manali Roadtrip`). Each subfolder becomes a **Trip Chapter**. Put a photo starting with `cover` (like `cover.jpg`) inside a subfolder if you want to choose its exact cover image.

---

## Step 2: Connect Your Website to Drive (Pick Option A or Option B)

### Option A: Google Drive API Key (Recommended — Fastest & Full Video/EXIF Support)
1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create a project.
2. Go to **APIs & Services → Library**, search for **Google Drive API**, and click **Enable**.
3. Go to **APIs & Services → Credentials → Create Credentials → API key**.
4. Click the new key → **Edit**:
   - **Application restrictions:** HTTP referrers → add `https://<your-github-username>.github.io/*` (and `http://localhost:*/*` for local testing).
   - **API restrictions:** Restrict key → select **Google Drive API**.
5. Open `config.js` and paste the key into `googleDrive.apiKey`.

### Option B: Google Apps Script (Zero Google Cloud Setup)
1. Go to [script.google.com](https://script.google.com/) → **New project**.
2. Copy the code from `apps-script/Code.gs` and paste it into the editor.
3. Click **Deploy → New deployment → Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
4. Authorize Drive read access and copy the generated `/exec` URL.
5. Open `config.js` and paste the URL into `googleDrive.appsScriptUrl`.

---

## Step 3: Publish Your Link via GitHub Pages (Free)

1. Create a new repository on GitHub and push all files in this folder:
   ```bash
   git init
   git add .
   git commit -m "Initial travel memories gallery"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<repo-name>.git
   git push -u origin main
   ```
2. On GitHub, open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**, pick `main` / `/ (root)`, and click **Save**.
4. Your live shareable link will be ready at `https://<your-username>.github.io/<repo-name>/`!

---

## Customizing Trip Stories & Titles

In `config.js`, you can add custom dates, locations, and stories under `tripOverrides` matching your exact Drive subfolder names:

```js
tripOverrides: {
  "Goa 2025": {
    title: "Goa Sunsets & Scooters",
    date: "Dec 2025",
    location: "North Goa",
    story: "Four days of beach shacks and zero alarms."
  }
}
```
