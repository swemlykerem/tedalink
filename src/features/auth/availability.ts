/** Read on the server for both the form and the corresponding Better Auth endpoints. */
export function signupEnabled() {
  return process.env.NODE_ENV !== "production" || process.env.SIGNUP_ENABLED === "true";
}
