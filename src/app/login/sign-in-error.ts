import { GOOGLE_EMAIL_NOT_VERIFIED_CODE } from "@/lib/auth/google-email-not-verified";
import {
  LIMITED_ADVICE,
  LIMITED_CODE,
  LIMITED_TITLE,
} from "@/lib/auth/limited";
import { NOT_A_PLAYER_CODE } from "@/lib/auth/not-a-player";

export type SignInError = { title: string; description: string };

const NO_PLAYER_ERRORS = new Set([
  NOT_A_PLAYER_CODE,
  "signup_disabled",
  "new_user_signup_disabled",
]);

export function describeSignInError(
  error: string,
  rejectedEmail: string | undefined,
): SignInError {
  if (error === "INVALID_TOKEN") {
    return {
      title: "That sign-in link no longer works",
      description:
        "Each link works once, and only for a limited time. Enter your email below to get a code instead.",
    };
  }
  if (error === LIMITED_CODE) {
    return { title: LIMITED_TITLE, description: LIMITED_ADVICE };
  }
  if (error === GOOGLE_EMAIL_NOT_VERIFIED_CODE) {
    return {
      title: `Google hasn't verified ${rejectedEmail || "your email"}`,
      description: "Enter your email below to get a code instead.",
    };
  }
  if (NO_PLAYER_ERRORS.has(error)) {
    return {
      title: rejectedEmail
        ? `No account found for ${rejectedEmail}`
        : "No account found",
      description:
        "Try another email, or ask the person who runs your club to add you.",
    };
  }
  return {
    title: "We couldn't sign you in",
    description: "Something went wrong on our end. Please try again.",
  };
}
