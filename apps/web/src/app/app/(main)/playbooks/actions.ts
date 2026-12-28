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

const TEXT_TERMS = ["runningNote"];
const AMOUNT_TERMS = ["price", "monthly", "runningLimit"];

/** Sets one of a service's prices or running costs; an empty box clears it. */
export async function setServiceTerm(form: FormData): Promise<void> {
  const lib = await ownerLibrary();
  const term = [...TEXT_TERMS, ...AMOUNT_TERMS].find((t) => form.has(t));
  if (!lib || !term) return;
  const typed = String(form.get(term) ?? "");
  const amount = typed.replace(/[$,\s]/g, "");
  const patch = servicePatch.safeParse({ [term]: TEXT_TERMS.includes(term) ? typed : amount === "" ? null : Number(amount) });
  if (!patch.success) return;
  await lib.updateService(String(form.get("service") ?? ""), patch.data);
  done();
}

/** Sets a service's paid trial. Every field is needed, so half a trial is never offered. */
export async function saveTrial(form: FormData): Promise<void> {
  const lib = await ownerLibrary();
  const typed = (name: string) => String(form.get(name) ?? "");
  const patch = servicePatch.safeParse({ trial: form.has("remove") ? null : { price: Number(typed("price").replace(/[$,\s]/g, "") || NaN), days: Number(typed("days")), works: typed("works"), after: typed("after") } });
  if (!lib || !patch.success) return;
  await lib.updateService(typed("service"), patch.data);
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
