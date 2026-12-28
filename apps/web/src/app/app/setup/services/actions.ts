"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { approveCompany, type CompanyEdit, type ReadResult, readCompany } from "@/lib/server/company";
import { requireOrg } from "@/lib/server/session";

const cookie = async () => (await headers()).get("cookie");

/** The API refuses anyone who is not an owner. */
export async function readWebsite(): Promise<ReadResult> {
  const { org } = await requireOrg();
  return readCompany(org.id, await cookie());
}

/** Goes on to `next` once saved; otherwise says what went wrong. */
export async function saveCompany(edit: CompanyEdit, next: "industries" | "playbooks"): Promise<string> {
  const { org } = await requireOrg();
  const error = await approveCompany(org.id, await cookie(), edit);
  if (error) return error;
  redirect(next === "industries" ? "/app/setup/industries" : "/app/playbooks");
}
