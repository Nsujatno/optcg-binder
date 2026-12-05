import type { BinderLayout, CardRecord, UploadedAsset } from "@/lib/types";

export const BINDER_ART_BUCKET = "binder-art";

export type CloudAsset = Omit<UploadedAsset, "src" | "storageKey"> & { storageKey: string };

export type BinderDocument = Omit<BinderLayout, "id" | "name" | "updatedAt" | "assets"> & {
  assets: CloudAsset[];
  cardSnapshots: CardRecord[];
};

export type CloudBinder = {
  id: string;
  name: string;
  document: BinderDocument;
  revision: number;
  updated_at: string;
};

export type BinderMutation =
  | { action: "save" | "import"; id: string; revision: number | null; name: string; document: BinderDocument }
  | { action: "delete"; id: string; revision: number };

export type BinderMutationResult = { binder?: CloudBinder | null; unusedKeys?: string[] };
