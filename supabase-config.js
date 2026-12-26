// QueueFlow Supabase setup. Use your project's Project URL and publishable key.
// Never put a service_role/secret key or database password in browser code.
window.queueflowSupabaseReady = false;
window.queueflowSupabase = null;

const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
const SUPABASE_PUBLISHABLE_KEY = "YOUR_SUPABASE_PUBLISHABLE_KEY";

if (window.supabase &&
    !SUPABASE_URL.startsWith("YOUR_") &&
    !SUPABASE_PUBLISHABLE_KEY.startsWith("YOUR_")) {
  window.queueflowSupabase = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );
  window.queueflowSupabaseReady = true;
} else {
  console.warn("QueueFlow is using local browser storage. Add your Supabase URL and publishable key in supabase-config.js.");
}
