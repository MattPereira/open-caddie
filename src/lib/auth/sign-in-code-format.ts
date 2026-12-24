const SIGN_IN_CODE = /^\d{6}$/;

export function typedSignInCode(typed: string) {
  return typed.replaceAll(/\s/g, "");
}

export function isSignInCode(code: string) {
  return SIGN_IN_CODE.test(code);
}
