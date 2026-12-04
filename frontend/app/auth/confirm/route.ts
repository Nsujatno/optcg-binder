import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/config";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const credential = code || (searchParams.get("type") === "email" && searchParams.get("token_hash"));
  const errorType = code || searchParams.has("error") || searchParams.has("error_code") ? "sign_in" : "confirmation";
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  const failure = new NextResponse(null, { status: 303, headers: { ...headers, Location: `/login?error=${errorType}` } });
  const unavailable = new NextResponse(null, {
    status: 303,
    headers: { ...headers, Location: `/login?error=${errorType}_unavailable` },
  });

  if (!credential) return failure;
  if (!supabaseUrl || !supabasePublishableKey) return unavailable;

  const success = new NextResponse(null, { status: 303, headers: { ...headers, Location: "/" } });

  try {
    const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
      cookieOptions: { secure: request.nextUrl.protocol === "https:" },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, cookieHeaders) {
          for (const { name, value, options } of cookiesToSet) {
            success.cookies.set(name, value, options);
          }
          for (const [name, value] of Object.entries(cookieHeaders)) {
            success.headers.set(name, value);
          }
        },
      },
    });
    const { data, error } = code
      ? await supabase.auth.exchangeCodeForSession(credential)
      : await supabase.auth.verifyOtp({ token_hash: credential, type: "email" });

    if (error?.name === "AuthRetryableFetchError" || (error?.status ?? 0) >= 500) return unavailable;
    return error || !data.session ? failure : success;
  } catch {
    return unavailable;
  }
}
