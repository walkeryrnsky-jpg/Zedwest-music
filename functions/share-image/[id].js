const RELEASE_ID = "9c45a6a8-0358-473c-bf47-153c7007f6da";
const SOURCE_IMAGE = "https://xclnkxwnqkwjdftlpdcy.supabase.co/storage/v1/object/public/music-media/0df63490-692b-4fff-9d78-38c509eb448c/1798135750005-17b5cd12-693c-432e-a535-502969fe9c70-photostudio_1798044453601.png";

export async function onRequest({ params }) {
  if (String(params.id || "").toLowerCase() !== RELEASE_ID) {
    return new Response("Image not found", { status: 404 });
  }

  try {
    const upstream = await fetch(SOURCE_IMAGE, {
      headers: { "Accept": "image/png,image/*;q=0.9,*/*;q=0.8" }
    });
    if (!upstream.ok || !upstream.body) {
      return new Response("Cover artwork unavailable", {
        status: 502,
        headers: { "Cache-Control": "no-store" }
      });
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
        "Access-Control-Allow-Origin": "*",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch {
    return new Response("Cover artwork temporarily unavailable", {
      status: 502,
      headers: { "Cache-Control": "no-store" }
    });
  }
}