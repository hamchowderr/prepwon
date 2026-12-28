"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { keepResearch, type Research, researchCompany } from "@/lib/server/company";
import { services } from "@/lib/server/services";
import { requireUser } from "@/lib/server/session";
import { type SetupErrors, setupOrg } from "@/lib/server/setup";

export type SetupState = { errors: SetupErrors & { about?: string }; name: string; summary: string; audience: string };

const cookie = async () => (await headers()).get("cookie");

/** Reads the website someone typed in setup, or with `start` off, says how far that is. */
export async function lookUpCompany(website: string, start: boolean): Promise<Research> {
  await requireUser();
  return researchCompany(website, await cookie(), start);
}

/** Creates the signed-in user's organisation from what they confirmed, then shows the services found on their website. */
export async function createOrganisation(_prev: SetupState, form: FormData): Promise<SetupState> {
  const user = await requireUser();
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const fields = { name: text("name"), summary: text("summary"), audience: text("audience") };
  // Both are only in the form when the website could be read.
  if (form.has("summary") && !(fields.summary && fields.audience)) return { errors: { about: "Say what your company does and who you sell to." }, ...fields };
  const { control } = await services();
  const result = await setupOrg(control, user.id, { name: fields.name, website: text("website") });
  if (!result.ok) return { errors: result.errors, ...fields };
  if (fields.summary) await keepResearch(result.org.id, await cookie(), { summary: fields.summary, audience: fields.audience });
  redirect("/app/setup/services");
}
