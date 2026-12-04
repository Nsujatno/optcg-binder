import { createBrowserClient } from "@supabase/ssr";
import { supabasePublishableKey, supabaseUrl } from "./config";

export function getSupabaseBrowserClient() {
  if (!supabaseUrl || !supabasePublishableKey) return null;

  return createBrowserClient(supabaseUrl, supabasePublishableKey, {
    cookieOptions: { secure: window.location.protocol === "https:" },
  });
}
