const http = require("node:http");

const PORT = process.env.PORT || 3000;
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || "";
const WEBSITE_URL = (process.env.WEBSITE_URL || "https://zedwest-music.onrender.com").replace(/\/$/, "");
const SITE_NAME = "ZEDWESTMUSIC.COM";

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function publicStorageUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;

  const safePath = String(path)
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");

  return `${SUPABASE_URL}/storage/v1/object/public/music-media/${safePath}`;
}

async function getRelease(releaseId) {
  const releaseEndpoint =
    `${SUPABASE_URL}/rest/v1/music_releases` +
    `?select=id,title,release_type,category,media_path,cover_image_path,artist_id,publication_status` +
    `&id=eq.${encodeURIComponent(releaseId)}` +
    `&publication_status=eq.published&limit=1`;

  const releaseResponse = await fetch(releaseEndpoint, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`
    }
  });

  if (!releaseResponse.ok) {
    throw new Error(`Supabase release request failed: ${releaseResponse.status}`);
  }

  const releases = await releaseResponse.json();
  if (!Array.isArray(releases) || releases.length === 0) return null;

  const release = releases[0];
  let artistName = "Independent artist";

  if (release.artist_id) {
    const artistEndpoint =
      `${SUPABASE_URL}/rest/v1/artist_profiles` +
      `?select=stage_name&id=eq.${encodeURIComponent(release.artist_id)}&limit=1`;

    const artistResponse = await fetch(artistEndpoint, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`
      }
    });

    if (artistResponse.ok) {
      const artists = await artistResponse.json();
      if (Array.isArray(artists) && artists[0]?.stage_name) {
        artistName = artists[0].stage_name;
      }
    } else {
      console.error("ARTIST_LOOKUP_FAILED", artistResponse.status);
    }
  }

  return { ...release, artistName };
}

function sendText(res, statusCode, body, contentType = "text/plain; charset=utf-8") {
  res.writeHead(statusCode, {
    "Content-Type": contentType,
    "Cache-Control": "public, max-age=60",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}

function sendHtml(res, statusCode, html) {
  sendText(res, statusCode, html, "text/html; charset=utf-8");
}

function createRobotsTxt() {
  return [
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
}

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url || "/", "http://localhost");
  const requestPath = requestUrl.pathname;
  const userAgent = req.headers["user-agent"] || "none";
  const isPreviewCrawler = /facebookexternalhit|facebot|twitterbot|whatsapp|telegrambot|slackbot|discordbot|linkedinbot|googlebot|bingbot/i.test(userAgent);

  // Log every request and its final response status for crawler diagnosis.
  console.log("INCOMING REQUEST", {
    time: new Date().toISOString(),
    method: req.method,
    path: requestPath,
    userAgent,
    range: req.headers.range || "none",
    remoteAddress: req.socket.remoteAddress || "unknown"
  });

  res.on("finish", () => {
    console.log("REQUEST COMPLETE", {
      method: req.method,
      path: requestPath,
      status: res.statusCode,
      userAgent
    });
  });

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return sendText(res, 405, "Method Not Allowed");
  }

  if (requestPath === "/robots.txt") {
    res.writeHead(200, {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff"
    });
    return res.end(req.method === "HEAD" ? undefined : createRobotsTxt());
  }

  if (requestPath === "/health") {
    return sendText(
      res,
      200,
      "ZEDWESTMUSIC share service is running"
    );
  }

  const match = requestPath.match(/^\/share\/([0-9a-f-]{36})\/?$/i);

  if (!match) {
    res.writeHead(302, { Location: WEBSITE_URL + "/", "Cache-Control": "no-store" });
    return res.end();
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ZEDWESTMUSIC Sharing</title>
</head>
<body>
<h1>ZEDWESTMUSIC sharing service</h1>
<p>Use a valid release sharing link.</p>
</body>
</html>`;
    return sendHtml(res, 200, html);
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    res.writeHead(302, { Location: WEBSITE_URL + "/", "Cache-Control": "no-store" });
    return res.end();
  }

  try {
    const release = await getRelease(match[1]);

    if (!release) {
      const notFoundHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Release not found | ${SITE_NAME}</title>
</head>
<body>
<h1>Release not found</h1>
<p>This release may not be published or may no longer be available.</p>
<p><a href="${escapeHtml(WEBSITE_URL)}">Visit ${SITE_NAME}</a></p>
</body>
</html>`;
      res.writeHead(302, { Location: WEBSITE_URL + "/", "Cache-Control": "no-store" });
      return res.end();
    }

    const title = `${release.title || "Untitled release"} | ${release.artistName} — ${SITE_NAME}`;
    const description =
      `Stream and download ${release.title || "this release"} by ${release.artistName} on ${SITE_NAME}. Discover more music from ZEDWESTMUSIC.`;

    const image =
      publicStorageUrl(release.cover_image_path) ||
      `${WEBSITE_URL}/zedwestmusic-logo.jpg`;

    const destination =
      `${WEBSITE_URL}/?release=${encodeURIComponent(release.id)}`;

    const shareUrl =
      `https://${req.headers.host || "zedwestmusic-share.onrender.com"}${requestPath}`;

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
<meta property="og:image:secure_url" content="${escapeHtml(image)}">
<meta property="og:image:alt" content="${escapeHtml(title)} cover artwork">
<meta property="og:locale" content="en_US">

<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${escapeHtml(image)}">
</head>
<body>
<main style="max-width:680px;margin:32px auto;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#171717;text-align:center">
<h1>${escapeHtml(title)}</h1>
<p>${escapeHtml(description)}</p>
<p><img src="${escapeHtml(image)}" alt="${escapeHtml(title)} cover artwork" style="max-width:420px;width:100%;height:auto;border-radius:14px"></p>
<p><a href="${escapeHtml(destination)}" style="display:inline-block;padding:14px 24px;border-radius:999px;background:#e8bd62;color:#17120a;font-weight:800;text-decoration:none">STREAM / DOWNLOAD NOW</a></p>
<p>Discover more music at <a href="${escapeHtml(WEBSITE_URL)}">${SITE_NAME}</a>.</p>
</main>
</body>
</html>`;

    if (!isPreviewCrawler) {
      res.writeHead(302, { Location: destination, "Cache-Control": "no-store" });
      return res.end();
    }

    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=60",
      "X-Content-Type-Options": "nosniff"
    });

    return res.end(req.method === "HEAD" ? undefined : html);
  } catch (error) {
    console.error("SHARE_ROUTE_ERROR", {
      path: requestPath,
      message: error.message,
      userAgent
    });

    const errorHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Sharing temporarily unavailable | ${SITE_NAME}</title>
</head>
<body>
<h1>Sharing temporarily unavailable</h1>
<p>Please try sharing this release again shortly.</p>
</body>
</html>`;

    res.writeHead(302, { Location: WEBSITE_URL + "/", "Cache-Control": "no-store" });
    return res.end();
  }
});

// Render requires web services to bind to 0.0.0.0 on the assigned PORT.
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.requestTimeout = 30000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`ZEDWESTMUSIC share service listening on 0.0.0.0:${PORT}`);
});
      
