"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInHref, validateStart, type StartErrors } from "@/lib/sign-in";
import { cn } from "@/lib/utils";
import type { Tone } from "./logo";

/**
 * Company website, plus the work email unless `askEmail` is false. On submit
 * it goes to /sign-in with what was typed; with an email the sign-in page
 * sends the code at once, without one it asks for the email there.
 */
export function StartForm({
  tone,
  className,
  askEmail = true,
}: {
  tone: Tone;
  className?: string;
  askEmail?: boolean;
}) {
  const router = useRouter();
  const id = useId();
  const [errors, setErrors] = useState<StartErrors>({});
  const night = tone === "night";

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = {
      website: String(data.get("website") ?? ""),
      email: String(data.get("email") ?? ""),
    };
    const found = validateStart(fields, { email: askEmail });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    router.push(signInHref(fields));
  }

  const input = night
    ? "min-h-[48px] rounded-[10px] border-[rgba(241,236,246,.10)] bg-[rgba(255,255,255,.03)] px-[14px] text-[16px] text-[#f3efe7] placeholder:text-[#9a96aa]/70 focus-visible:ring-[#f2b89a]/40 md:text-[16px]"
    : "min-h-[48px] rounded-[8px] border-[1.5px] border-[#858396] bg-[#fffefa] px-[14px] text-[16px] text-[#1e2033] placeholder:text-[#858396] focus-visible:border-[#b64a1d] focus-visible:ring-[#b64a1d]/25 md:text-[16px]";
  const label = night
    ? "text-[13px] font-normal text-[#9a96aa]"
    : "text-[14px] font-bold text-[#1e2033]";
  const error = night
    ? "text-[13px] text-[#f2b89a]"
    : "text-[13px] font-semibold text-[#b64a1d]";

  return (
    <form
      noValidate
      aria-label="Start free"
      onSubmit={onSubmit}
      className={cn(
        "flex flex-col gap-[14px]",
        night && "pn max-w-[560px] rounded-[16px] p-[16px]",
        className,
      )}
    >
      <div
        className={cn(
          "grid gap-[10px]",
          night ? askEmail && "sm:grid-cols-2" : "gap-[16px]",
        )}
      >
        <div className="flex flex-col gap-[6px]">
          <Label htmlFor={`${id}-website`} className={label}>
            Your company&apos;s website
          </Label>
          <Input
            id={`${id}-website`}
            name="website"
            type="text"
            inputMode="url"
            autoComplete="url"
            placeholder="yourcompany.com"
            aria-invalid={errors.website ? true : undefined}
            aria-describedby={
              errors.website ? `${id}-website-error` : undefined
            }
            className={input}
          />
          {errors.website && (
            <p id={`${id}-website-error`} className={error}>
              {errors.website}
            </p>
          )}
        </div>
        {askEmail && (
          <div className="flex flex-col gap-[6px]">
            <Label htmlFor={`${id}-email`} className={label}>
              Work email
            </Label>
            <Input
              id={`${id}-email`}
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@yourcompany.com"
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? `${id}-email-error` : undefined}
              className={input}
            />
            {errors.email && (
              <p id={`${id}-email-error`} className={error}>
                {errors.email}
              </p>
            )}
          </div>
        )}
      </div>
      <Button
        type="submit"
        className={cn(
          "h-auto w-full cursor-pointer font-bold",
          night
            ? "b bp rounded-[10px] px-[22px] text-[15px] hover:bg-transparent"
            : "btn pri min-h-[48px] rounded-[6px] px-[20px] text-[16px]",
        )}
      >
        {askEmail ? "Email me a sign-in code" : "Start free"}{" "}
        {night && <span aria-hidden="true">→</span>}
      </Button>
    </form>
  );
}
