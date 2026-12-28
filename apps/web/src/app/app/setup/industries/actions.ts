"use server";

import { orgLibrary } from "@prepwon/db";
import { redirect } from "next/navigation";
import { addPlaybooks } from "@/lib/server/setup";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

/** Adds a playbook for each industry picked, then goes on to the calendar. */
export async function addIndustries(form: FormData): Promise<void> {
  const { org } = await requireOrg();
  if (org.role !== "owner") redirect("/app");
  const { control } = await services();
  await addPlaybooks(orgLibrary(await control.openOrgDb(org.id)), form.getAll("template").map(String));
  redirect("/app/setup/calendar");
}
