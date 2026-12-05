# ZEDWESTMUSIC share preview service

This is a separate Node.js web service. It does not replace the existing Render Static Site.

## Render setup

Create a new **Web Service** from the existing GitHub repository `walkeryrnsky-jpg/Zedwest-music`.

Set:
- Root Directory: `share-server`
- Runtime: `Node`
- Build Command: `npm install`
- Start Command: `npm start`

Add these environment variables in the new Web Service:
- `SUPABASE_URL` = `https://xclnkxwnqkwjdftlpdcy.supabase.co`
- `SUPABASE_ANON_KEY` = your existing Supabase `sb_publishable_...` browser/publishable key
- `WEBSITE_URL` = `https://zed-west-music.onrender.com`

Do not use a Supabase service_role or secret key.

After deployment, test `/health`. A release share link has this format:
`https://YOUR-NEW-RENDER-SERVICE.onrender.com/share/RELEASE-UUID`

Only published releases are returned. The page supplies Open Graph/Twitter metadata and then opens the release on the existing website.

## Important
The existing website Share buttons still need a small update to use the new service URL after the Web Service is deployed. Do not change them until the new service URL is known.
