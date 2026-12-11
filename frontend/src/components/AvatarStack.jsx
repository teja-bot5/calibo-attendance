// A group of people as overlapping initials (DESIGN.md v2 "Avatar stacks"). No photos.
// people: [{ id, name }]. Shows up to `max`, then "+N". The names are always written out
// beside the stack by the caller; the stack itself is decorative (aria-hidden).
import Box from "@mui/material/Box";

export const initials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export default function AvatarStack({ people = [], max = 4, size = 28, tint, sx }) {
  if (!people.length) return null;
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  const disc = (t) => ({
    width: size,
    height: size,
    borderRadius: "50%",
    display: "grid",
    placeItems: "center",
    fontSize: size <= 28 ? 11 : 12,
    fontWeight: 600,
    lineHeight: 1,
    boxShadow: `0 0 0 2px ${t.tokens.bg}`,
    flexShrink: 0,
    "& + &": { ml: `${-Math.round((size * 0.3) / 4) * 4}px` },
  });
  return (
    <Box aria-hidden sx={[{ display: "inline-flex", alignItems: "center" }, ...(Array.isArray(sx) ? sx : [sx])]}>
      {shown.map((p) => (
        <Box
          key={p.id ?? p.name}
          sx={(t) => ({ ...disc(t), bgcolor: tint?.tint ?? t.tokens.sunken, color: tint?.ink ?? t.tokens.text })}
        >
          {initials(p.name)}
        </Box>
      ))}
      {rest > 0 && <Box sx={(t) => ({ ...disc(t), bgcolor: t.tokens.ink, color: t.tokens.onInk })}>+{rest}</Box>}
    </Box>
  );
}
