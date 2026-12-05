// Same limits as the API (8–72 characters; bcrypt reads at most 72 bytes).
export function checkNewPassword(pw, confirm) {
  const fe = {};
  if (pw.length < 8) fe.pw = "Use at least 8 characters.";
  else if (new TextEncoder().encode(pw).length > 72) fe.pw = "Use at most 72 characters.";
  if (!fe.pw && confirm !== pw) fe.confirm = "The two passwords don't match.";
  return fe;
}
