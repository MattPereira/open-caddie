const SIGN_IN_CODE = /^\d{6}$/;

export function normalizeSignInCode(code: string) {
  return code.replaceAll(/\s/g, "");
}

export function isSignInCode(code: string) {
  return SIGN_IN_CODE.test(code);
}
