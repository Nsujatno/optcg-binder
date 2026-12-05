import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/config";
import type { BinderMutation } from "@/lib/binder-cloud-types";
import { BINDER_TEMPLATES } from "@/lib/types";

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function authenticate(request: Request) {
  if (!supabaseUrl || !supabasePublishableKey) return reply({ error: "Cloud saves are unavailable." }, 503);

  const cookieStore = await cookies();
  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookieOptions: { secure: new URL(request.url).protocol === "https:" },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(values) {
        for (const { name, value, options } of values) cookieStore.set(name, value, options);
      },
    },
  });
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error?.name === "AuthRetryableFetchError" || (error?.status ?? 0) >= 500) {
    return reply({ error: "Cloud saves are unavailable." }, 503);
  }
  if (!user || user.id !== request.headers.get("X-Binder-Owner")) {
    return reply({ error: "Sign in again to access these binders." }, 401);
  }
  return { supabase, owner: user.id };
}

function isMutation(input: unknown): input is BinderMutation {
  if (!input || typeof input !== "object") return false;
  const mutation = input as BinderMutation;
  if (typeof mutation.id !== "string" || !mutation.id.length || mutation.id.length > 180) return false;
  if (mutation.revision !== null && (!Number.isInteger(mutation.revision) || mutation.revision < 1)) return false;
  if (mutation.action === "delete") return mutation.revision !== null;
  if (mutation.action !== "save" && mutation.action !== "import") return false;
  if (mutation.action === "import" && (mutation.revision !== null || !/^browser-[a-f0-9]{64}$/.test(mutation.id))) return false;

  const { document } = mutation;
  return typeof mutation.name === "string" && Boolean(mutation.name.trim()) && !!document
    && BINDER_TEMPLATES.some(({ id }) => id === document.templateId)
    && Number.isInteger(document.schemaVersion) && !!document.theme
    && typeof document.createdAt === "string" && Array.isArray(document.cardSnapshots)
    && Array.isArray(document.assets) && document.assets.every((asset) => (
      !!asset && typeof asset === "object" && !("src" in asset)
      && typeof asset.storageKey === "string" && /^[a-f0-9]{64}$/.test(asset.storageKey)
      && typeof asset.id === "string" && typeof asset.name === "string"
      && Number.isFinite(asset.width) && asset.width > 0 && Number.isFinite(asset.height) && asset.height > 0
    ))
    && Array.isArray(document.pages) && document.pages.length > 0 && document.pages.every((page) => (
      !!page && typeof page.id === "string" && !!page.placements && !Array.isArray(page.placements)
      && typeof page.placements === "object" && Object.values(page.placements).every((id) => typeof id === "string")
      && Array.isArray(page.artRegions) && page.artRegions.every((region) => (
        !!region && document.assets.some((asset) => asset.id === region.assetId)
      ))
    ));
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  const query = () => auth.supabase.from("binders").select("id, name, document, revision, updated_at")
    .eq("owner_id", auth.owner).order("created_at").order("id");
  const binders = [];
  const batchSize = 100;
  for (let offset = 0; ; offset += batchSize) {
    const { data, error } = await query().range(offset, offset + batchSize - 1);
    if (error) return reply({ error: "Your binders could not be loaded." }, 503);
    binders.push(...data);
    if (data.length < batchSize) return reply(binders);
  }
}

export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  const mutation: unknown = await request.json().catch(() => null);
  if (!isMutation(mutation)) return reply({ error: "This binder could not be read." }, 400);

  const { data, error } = await auth.supabase.rpc("mutate_binder", {
    expected_owner: auth.owner,
    binder_id: mutation.id,
    expected_revision: mutation.revision,
    action: mutation.action,
    binder_name: mutation.action === "delete" ? null : mutation.name,
    binder_document: mutation.action === "delete" ? null : mutation.document,
  });
  if (error?.code === "22023") return reply({ error: "A binder image could not be saved. Please retry." }, 422);
  if (error) return reply({ error: "This binder could not be saved." }, 503);
  if (data.conflict) return reply({ error: "This binder changed on another device or tab." }, 409);
  return reply(data);
}
