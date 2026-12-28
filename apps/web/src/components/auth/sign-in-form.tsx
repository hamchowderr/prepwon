"use client";
import { PRIVACY_HREF, TERMS_HREF } from "@/lib/site";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import {
  afterSignInPath,
  CODE_LENGTH,
  isEmail,
  isWaitlistRefusal,
  joinWaitlist,
  signInErrorMessage,
  type WaitlistAnswers,
  type WaitlistPlace as Standing,
} from "@/lib/sign-in-flow";
import { WaitlistPlace } from "./waitlist-place";
import { normalizeEmail } from "@/lib/sign-in";
import { creditFriend } from "@/lib/share";

type Step = "email" | "code" | "waitlist" | "joined";

const input =
  "min-h-[48px] rounded-[8px] border-[1.5px] border-[#9a96aa] bg-[#16172a] px-[14px] text-[16px] text-[#f3efe7] placeholder:text-[#9a96aa] focus-visible:border-[#f2b89a] focus-visible:ring-[#f2b89a]/25 md:text-[16px]";
const primary = "b bp text-[#1e2033] h-auto min-h-[48px] w-full cursor-pointer rounded-[6px] px-[20px] text-[16px] font-bold";
const errorText = "m-0 text-[14px] font-semibold text-[#f2b89a]";

/**
 * Email, then the 6-digit code. Arriving from the website's start form with an email sends the
 * code straight away, because the person already pressed "Email Me a Sign-In Code" there.
 * prepwon is a closed beta: a new email that was not let in gets no code and
 * is offered the waitlist instead; with `autoJoin` (from prepwon.com's Join the
 * Beta forms, where they already asked to join) it is put on the list at once.
 */
export function SignInForm({
  initialEmail,
  website,
  next = "",
  autoJoin = false,
  referral = "",
  answers = {},
}: {
  initialEmail: string;
  website: string;
  /** The app page to open after sign-in. */
  next?: string;
  autoJoin?: boolean;
  /** A friend's share code from their link. */
  referral?: string;
  /** The beta form's answers from prepwon.com's link. */
  answers?: WaitlistAnswers;
}) {
  const router = useRouter();
  const id = useId();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [standing, setStanding] = useState<Standing | null>(null);
  const autoSent = useRef(false);

  async function sendCode(address: string) {
    const to = normalizeEmail(address);
    if (!isEmail(to)) {
      setError("That doesn't look like an email. Try you@yourcompany.com.");
      return;
    }
    setBusy(true);
    setError("");
    const { error: failed } = await authClient.emailOtp.sendVerificationOtp({ email: to, type: "sign-in" });
    setBusy(false);
    if (isWaitlistRefusal(failed)) {
      setEmail(to);
      setStep("waitlist");
      if (autoJoin) await join(to);
      return;
    }
    if (failed) {
      setError(signInErrorMessage(failed));
      return;
    }
    setEmail(to);
    setCode("");
    setStep("code");
    setNotice(`We sent a 6-digit code to ${to}. It works for 10 minutes.`);
  }

  async function verify(value: string) {
    if (value.length !== CODE_LENGTH || busy) return;
    setBusy(true);
    setError("");
    const { error: failed } = await authClient.signIn.emailOtp({ email, otp: value });
    if (failed) {
      setBusy(false);
      setCode("");
      setError(signInErrorMessage(failed));
      return;
    }
    // Before setup makes their company: after that they no longer count as new.
    await creditFriend(referral);
    router.replace(afterSignInPath(website, next));
    router.refresh();
  }

  useEffect(() => {
    if (autoSent.current || !initialEmail || !isEmail(initialEmail)) return;
    autoSent.current = true;
    void sendCode(initialEmail);
    // Runs once for the email in the link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function join(address = email) {
    setBusy(true);
    setError("");
    const result = await joinWaitlist(address, website, fetch, referral, answers);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const { place, friends, shareUrl } = result;
    setStanding(place !== undefined && shareUrl ? { place, friends: friends ?? 0, shareUrl } : null);
    setStep("joined");
  }

  const differentEmail = (
    <button
      type="button"
      className="cursor-pointer border-0 bg-transparent p-0 text-[14px] font-bold text-[#f2b89a] underline"
      onClick={() => {
        setStep("email");
        setError("");
        setCode("");
      }}
    >
      Use a different email
    </button>
  );

  if (step === "waitlist") {
    return (
      <>
        <h1 className="m-0 font-serif text-[40px] leading-[1.1] font-normal">Join the Beta Waitlist</h1>
        <p className="m-0 text-[16px] text-[#9a96aa]">
          prepwon is in a closed beta, and {email} isn&apos;t in yet. Join the waitlist and we&apos;ll email you when
          your spot opens.
        </p>
        {error && (
          <p role="alert" className={errorText}>
            {error}
          </p>
        )}
        <Button type="button" disabled={busy} className={primary} onClick={() => void join()}>
          {busy ? "Adding you…" : "Join the Waitlist"}
        </Button>
        <div>{differentEmail}</div>
      </>
    );
  }

  if (step === "joined") {
    return (
      <>
        <h1 className="m-0 font-serif text-[40px] leading-[1.1] font-normal">You&apos;re on the List</h1>
        <p className="m-0 text-[16px] text-[#9a96aa]" role="status">
          We&apos;ll email {email} when your spot opens. Then sign in here with the same email.
        </p>
        {standing && <WaitlistPlace {...standing} />}
        <div>{differentEmail}</div>
      </>
    );
  }


  if (step === "email") {
    return (
      <>
        <h1 className="m-0 font-serif text-[40px] leading-[1.1] font-normal">Sign in</h1>
        <p className="m-0 text-[16px] text-[#9a96aa]">We email you a 6-digit code. No password.</p>
        <form
          noValidate
          aria-label="Sign in"
          className="flex flex-col gap-[14px]"
          onSubmit={(event) => {
            event.preventDefault();
            void sendCode(email);
          }}
        >
          <div className="flex flex-col gap-[6px]">
            <Label htmlFor={`${id}-email`} className="text-[14px] font-bold text-[#f3efe7]">
              Work Email
            </Label>
            <Input
              id={`${id}-email`}
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@yourcompany.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              className={input}
            />
          </div>
          {error && (
            <p id={`${id}-error`} role="alert" className={errorText}>
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy} className={primary}>
            {busy ? "Sending…" : "Email Me a Sign-In Code"}
          </Button>
        </form>
        <p className="m-0 text-[13px] text-[#9a96aa]">
          New here? prepwon is in a closed beta, so new emails join the waitlist first. By continuing you agree to the{" "}
          <a href={TERMS_HREF}>Terms</a> and <a href={PRIVACY_HREF}>Privacy policy</a>.
        </p>
      </>
    );
  }

  return (
    <>
      <h1 className="m-0 font-serif text-[40px] leading-[1.1] font-normal">Check Your Email</h1>
      <p className="m-0 text-[16px] text-[#9a96aa]" role="status">
        {notice}
      </p>
      <form
        noValidate
        aria-label="Enter your code"
        className="flex flex-col gap-[14px]"
        onSubmit={(event) => {
          event.preventDefault();
          void verify(code);
        }}
      >
        <Label htmlFor={`${id}-code`} className="text-[14px] font-bold text-[#f3efe7]">
          Sign-In Code
        </Label>
        <InputOTP
          id={`${id}-code`}
          maxLength={CODE_LENGTH}
          value={code}
          onChange={setCode}
          onComplete={(value: string) => void verify(value)}
          autoFocus
          inputMode="numeric"
          pattern="^[0-9]+$"
          autoComplete="one-time-code"
          aria-label="Sign-in code"
          aria-invalid={error ? true : undefined}
          containerClassName="justify-start"
        >
          <InputOTPGroup className="gap-[8px]">
            {Array.from({ length: CODE_LENGTH }, (_, i) => (
              <InputOTPSlot
                key={i}
                index={i}
                className="h-[52px] w-[46px] rounded-[8px] border-[1.5px] border-[#9a96aa] bg-[#16172a] font-mono text-[22px] text-[#f3efe7] first:rounded-[8px] last:rounded-[8px] data-[active=true]:border-[#f2b89a] data-[active=true]:ring-[#f2b89a]/25"
              />
            ))}
          </InputOTPGroup>
        </InputOTP>
        {error && (
          <p role="alert" className={errorText}>
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy || code.length !== CODE_LENGTH} className={primary}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <div className="flex flex-wrap gap-x-[18px] gap-y-[6px] text-[14px]">
        <button
          type="button"
          className="cursor-pointer border-0 bg-transparent p-0 font-bold text-[#f2b89a] underline"
          disabled={busy}
          onClick={() => void sendCode(email)}
        >
          Send a New Code
        </button>
        <button
          type="button"
          className="cursor-pointer border-0 bg-transparent p-0 font-bold text-[#f2b89a] underline"
          onClick={() => {
            setStep("email");
            setError("");
            setCode("");
          }}
        >
          Use a different email
        </button>
      </div>
    </>
  );
}
