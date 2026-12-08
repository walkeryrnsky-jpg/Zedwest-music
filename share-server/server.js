const http = require("node:http");

const PORT = process.env.PORT || 3000;
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || "";
const WEBSITE_URL = (process.env.WEBSITE_URL || "https://zedwest-music.onrender.com").replace(/\/$/, "");
const SITE_NAME = "ZEDWESTMUSIC.COM";

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function publicStorageUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return SUPABASE_URL + "/storage/v1/object/public/music-media/" +
    String(path).split("/").map(encodeURIComponent).join("/");
}

async function getRelease(id) {
  const endpoint = SUPABASE_URL + "/rest/v1/music_releases" +
    "?select=id,title,release_type,category,media_path,cover_image_path,artist_id,publication_status" +
    "&id=eq." + encodeURIComponent(id) +
    "&publication_status=eq.published&limit=1";

  const response = await fetch(endpoint, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY }
  });
  if (!response.ok) throw new Error("Could not retrieve release");

  const rows = await response.json();
  if (!rows.length) return null;
  const release = rows[0];

  const artistUrl = SUPABASE_URL + "/rest/v1/artist_profiles" +
    "?select=stage_name&id=eq." + encodeURIComponent(release.artist_id) + "&limit=1";
  const artistResponse = await fetch(artistUrl, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY }
  });

  let artistName = "Independent artist";
  if (artistResponse.ok) {
    const artists = await artistResponse.json();
    if (artists[0] && artists[0].stage_name) artistName = artists[0].stage_name;
  }
  return { ...release, artistName };
}

function send(res, status, html) {
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "public, max-age=60",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(html);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  // Explicitly allow public pages to be crawled for social sharing previews.
  if (url.pathname === "/robots.txt") {
    const robots = [
      "User-agent: *",
      "Allow: /",
      "",
      "User-agent: facebookexternalhit",
      "Allow: /",
      "",
      "User-agent: Facebot",
      "Allow: /",
      "",
      "User-agent: meta-externalfetcher",
      "Allow: /",
      "",
      "Sitemap: " + WEBSITE_URL + "/sitemap.xml",
      ""
    ].join("\n");
    res.writeHead(200, {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff"
    });
    return res.end(robots);
  }

  if (url.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("ZEDWESTMUSIC share service is running");
  }

  const match = url.pathname.match(/^\/share\/([0-9a-f-]{36})\/?$/i);
  if (!match) {
    return send(res, 200,
      "<!doctype html><html><head><meta charset=\"utf-8\"><title>ZEDWESTMUSIC Sharing</title></head><body><h1>ZEDWESTMUSIC sharing service</h1><p>Use a valid release sharing link.</p></body></html>");
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return send(res, 503,
      "<!doctype html><html><body><h1>Sharing service needs configuration</h1><p>Please set the Supabase environment variables in Render.</p></body></html>");
  }

  try {
    const release = await getRelease(match[1]);
    if (!release) {
      return send(res, 404,
        "<!doctype html><html><head><meta charset=\"utf-8\"><title>Release not found | ZEDWESTMUSIC</title></head><body><h1>Release not found</h1><p>This release may not be published or may no longer be available.</p><a href=\"" +
        escapeHtml(WEBSITE_URL) + "\">Visit ZEDWESTMUSIC</a></body></html>");
    }

    const title = release.title + " by " + release.artistName;
    const description = "Listen to " + release.title + " by " +
      release.artistName + " on " + SITE_NAME + ".";
    const image = publicStorageUrl(release.cover_image_path) ||
      WEBSITE_URL + "/zedwestmusic-logo.jpg";
    const destination = WEBSITE_URL + "/?release=" + encodeURIComponent(release.id);
    const shareUrl = "https://" + req.headers.host + url.pathname;

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} | ${SITE_NAME}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta name="robots" content="index,follow">
<link rel="canonical" href="${escapeHtml(shareUrl)}">
<meta property="og:type" content="music.song">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(shareUrl)}">
<meta property="og:image" content="${escapeHtml(image)}">
<meta property="og:image:alt" content="${escapeHtml(title)} cover artwork">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${escapeHtml(image)}">
</head>
<body>
<main>
<h1>${escapeHtml(title)}</h1>
<p>${escapeHtml(description)}</p>
${image ? `<p><img src="${escapeHtml(image)}" alt="${escapeHtml(title)} cover artwork" style="max-width:320px;width:100%;height:auto"></p>` : ""}
<p><a href="${escapeHtml(destination)}">Listen Now on ${SITE_NAME}</a></p>
</main>
</body>
</html>`;
    return send(res, 200, html);
  } catch (error) {
    console.error("Share route error:", error);
    return send(res, 500,
      "<!doctype html><html><body><h1>Temporarily unavailable</h1><p>Please try sharing this release again shortly.</p></body></html>");
  }
});

server.listen(PORT, () => {
  console.log("ZEDWESTMUSIC share service listening on " + PORT);
});
      
