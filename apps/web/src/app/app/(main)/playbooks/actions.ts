"use server";

import { orgLibrary, serviceInput, servicePatch } from "@prepwon/db";
import { PLAYBOOK_TEMPLATES } from "@prepwon/domain";
import { revalidatePath } from "next/cache";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

/** The signed-in owner's library; members only read, as on the API. */
async function ownerLibrary() {
  const { org } = await requireOrg();
  if (org.role !== "owner") return null;
  const { control } = await services();
  return orgLibrary(await control.openOrgDb(org.id));
}

const done = () => revalidatePath("/app/playbooks");

/** Adds a service from the shared list, with no price until the owner sets one. */
export async function addService(form: FormData): Promise<void> {
  const lib = await ownerLibrary();
  const input = serviceInput.safeParse({ templateId: String(form.get("template") ?? "") });
  if (!lib || !input.success) return;
  await lib.addService(input.data);
  done();
}

/** Sets a service's one-time or monthly price; an empty box clears it. */
export async function setServicePrice(form: FormData): Promise<void> {
  const lib = await ownerLibrary();
  const kind = form.has("monthly") ? "monthly" : "price";
  const raw = String(form.get(kind) ?? "").replace(/[$,\s]/g, "");
  const patch = servicePatch.safeParse({ [kind]: raw === "" ? null : Number(raw) });
  if (!lib || !patch.success) return;
  await lib.updateService(String(form.get("service") ?? ""), patch.data);
  done();
}

export async function removeService(form: FormData): Promise<void> {
  const lib = await ownerLibrary();
  if (!lib) return;
  await lib.removeService(String(form.get("service") ?? ""));
  done();
}

/** Adds an industry's usual numbers from the shared list. */
export async function addPlaybook(form: FormData): Promise<void> {
  const lib = await ownerLibrary();
  const templateId = String(form.get("template") ?? "");
  if (!lib || !PLAYBOOK_TEMPLATES.some((t) => t.id === templateId)) return;
  await lib.addPlaybook({ templateId });
  done();
}

export async function removePlaybook(form: FormData): Promise<void> {
  const lib = await ownerLibrary();
  if (!lib) return;
  await lib.removePlaybook(String(form.get("playbook") ?? ""));
  done();
}
