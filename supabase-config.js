// ZEDWESTMUSIC.COM Supabase connection
// Publishable key is safe for browser use when Row Level Security is correctly configured.
// Never put a Supabase secret or service_role key in this file.
const ZEDWEST_SUPABASE_URL = "https://xclnkxwnqkwjdftlpdcy.supabase.co";
const ZEDWEST_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_dVQpukdRvq6cYeQGdQAC_A_XFuZYk39";

if (!window.supabase || !window.supabase.createClient) {
  console.error("Supabase JS library did not load. Check your internet connection.");
} else {
  window.zedwestSupabase = window.supabase.createClient(
    ZEDWEST_SUPABASE_URL,
    ZEDWEST_SUPABASE_PUBLISHABLE_KEY
  );
  console.log("ZEDWESTMUSIC Supabase client initialized.");
}
