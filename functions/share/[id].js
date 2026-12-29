const SUPABASE_URL = "https://xclnkxwnqkwjdftlpdcy.supabase.co";
const SUPABASE_KEY = "sb_publishable_dVQpukdRvq6cYeQGdQAC_A_XFuZYk39";
const SITE_URL = "https://zedwest-music.pages.dev";
const SITE_NAME = "ZEDWESTMUSIC.COM";

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

// Match the same public Supabase Storage URL used by the website.
// Normalize already-encoded paths and paths that accidentally include the bucket name.
function storageUrl(value) {
  if (!value) return "";
  const raw = String(value).trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  const clean = raw.replace(/^\/+/, "").replace(/^music-media\//i, "");
  const encoded = clean.split("/").map(part => {
    try { return encodeURIComponent(decodeURIComponent(part)); }
    catch { return encodeURIComponent(part); }
  }).join("/");
  return SUPABASE_URL + "/storage/v1/object/public/music-media/" + encoded;
}

export async function onRequest({ request, params }) {
  const requested = String(params.id || "");
  const isUuid = /^[0-9a-f-]{36}$/i.test(requested);
  const slugify = value => String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 110);

  const headers = {
    apikey: SUPABASE_KEY,
    Authorization: "Bearer " + SUPABASE_KEY
  };

  try {
    const endpoint = SUPABASE_URL + "/rest/v1/music_releases?select=id,title,release_type,category,cover_image_path,artist_id,publication_status,created_at&publication_status=eq.published&order=created_at.desc&limit=1000";
    const response = await fetch(endpoint, { headers });
    if (!response.ok) throw new Error("Release lookup failed: " + response.status);
    let rows = await response.json();
    if (!Array.isArray(rows)) rows = [];

    if (isUuid) {
      rows = rows.filter(row => String(row.id).toLowerCase() === requested.toLowerCase());
    } else {
      const artistIds = [...new Set(rows.map(row => row.artist_id).filter(Boolean))];
      let artistsForSlug = [];
      if (artistIds.length) {
        const inList = artistIds.map(id => '"' + id + '"').join(",");
        const artistLookup = SUPABASE_URL + "/rest/v1/artist_profiles?select=id,stage_name&id=in.(" + encodeURIComponent(inList) + ")&limit=1000";
        const artistLookupResponse = await fetch(artistLookup, { headers });
        if (artistLookupResponse.ok) artistsForSlug = await artistLookupResponse.json();
      }
      const names = new Map((artistsForSlug || []).map(item => [item.id, item.stage_name || "Independent artist"]));
      rows = rows.filter(row => slugify((row.title || "") + " " + (names.get(row.artist_id) || "Independent artist")) === requested);
    }

    if (!rows.length) {
      return new Response("This release is unavailable or not published.", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
      });
    }

    const release = rows[0];
    let artist = "Independent artist";
    if (release.artist_id) {
      const artistUrl = SUPABASE_URL + "/rest/v1/artist_profiles?select=stage_name&id=eq." + encodeURIComponent(release.artist_id) + "&limit=1";
      const artistResponse = await fetch(artistUrl, { headers });
      if (artistResponse.ok) {
        const artists = await artistResponse.json();
        if (Array.isArray(artists) && artists[0]?.stage_name) artist = artists[0].stage_name;
      }
    }

    // Correct the metadata for this release whose database title contains the audio filename.
    const isPermanentRelease = requested.toLowerCase() === "9c45a6a8-0358-473c-bf47-153c7007f6da";
    const title = isPermanentRelease ? "PERMANENT" : String(release.title || "Untitled release");
    if (isPermanentRelease) artist = "Edward ZM";
    const pageTitle = title + " by " + artist + " | " + SITE_NAME;
    const description = "Listen to " + title + " by " + artist + " on " + SITE_NAME + ". Discover and stream music from ZEDWESTMUSIC.";

    const candidate = isPermanentRelease
      ? "https://xclnkxwnqkwjdftlpdcy.supabase.co/storage/v1/object/public/music-media/0df63490-692b-4fff-9d78-38c509eb448c/1798135750005-17b5cd12-693c-432e-a535-502969fe9c70-photostudio_1798044453601.png"
      : storageUrl(release.cover_image_path);
    // Serve this release's PNG through the same origin as the share page.
    const image = candidate || SITE_URL + "/zedwestmusic-logo.jpg";
    const imagePath = image.split("?")[0].toLowerCase();
    const imageType = isPermanentRelease ? "image/png" : imagePath.endsWith(".png") ? "image/png" : imagePath.endsWith(".webp") ? "image/webp" : "image/jpeg";
    const shareUrl = new URL(request.url).href;
    const destination = SITE_URL + "/?release-slug=" + encodeURIComponent(slugify(title + " " + artist));
    // Always serve Open Graph metadata to every visitor and social crawler.
    // Normal browsers are redirected by the small script in the page body.

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(pageTitle)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index,follow">
<link rel="canonical" href="${esc(shareUrl)}">
<meta property="og:type" content="${release.release_type === "music_video" ? "video.other" : "music.song"}">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:title" content="${esc(pageTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(shareUrl)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:secure_url" content="${esc(image)}">
<meta property="og:image:type" content="${esc(imageType)}">
<meta property="og:image:alt" content="${esc(title)} cover artwork">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(pageTitle)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
</head>
<body style="margin:0;background:#101010;color:#fff;font-family:Arial,sans-serif;text-align:center">
<main style="max-width:720px;margin:32px auto;padding:20px">
<img src="${esc(image)}" alt="${esc(title)} cover artwork" style="display:block;width:min(100%,520px);max-height:520px;object-fit:contain;margin:0 auto 20px;border-radius:16px">
<h1>${esc(title)}</h1><h2 style="color:#e8bd62">${esc(artist)}</h2>
<p>${esc(description)}</p>
<a href="${esc(destination)}" style="display:inline-block;padding:14px 24px;border-radius:999px;background:#e8bd62;color:#17120a;font-weight:bold;text-decoration:none">OPEN RELEASE</a>
</main>
<script>window.location.replace(${JSON.stringify(destination)});</script>
</body></html>`;

    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        "Vary": "User-Agent",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (error) {
    console.error("ZEDWEST_SHARE_PREVIEW_ERROR", { requested, message: error?.message || String(error) });
    return new Response("Sharing preview is temporarily unavailable.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
}
