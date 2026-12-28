export const validateSafeRedirectSearch = (
  raw: Record<string, unknown>,
): { redirect?: string } => {
  const value = raw.redirect;
  if (typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) {
    return { redirect: value };
  }
  return {};
};
