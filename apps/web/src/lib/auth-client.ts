"use client";

import { emailOTPClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Better Auth's browser client on this site's /api/auth. */
export const authClient = createAuthClient({ plugins: [emailOTPClient()] });
