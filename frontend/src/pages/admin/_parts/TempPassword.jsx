// The temporary password, shown once (V5ATrainers modal): a blue box with the password and Copy, the
// sign-in name under it, and "I've shared it". Several people (bulk reset): one row each + Copy all.
// people: [{ full_name, email, temp_password }] or null.
import { useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { Lock } from "lucide-react";
import Sheet from "../../../ui/Sheet";
import { Icon, Pill } from "../../../ui/bits";
import { firstName } from "./bits";

function CopyPill({ text, label = "Copy" }) {
  const [done, setDone] = useState(false);
  return (
    <Pill
      height={34}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        } catch {
          /* clipboard blocked: the password is selectable */
        }
      }}
      sx={{ bgcolor: "paper", borderColor: "line" }}
    >
      {done ? "Copied" : label}
    </Pill>
  );
}

const mono = { fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace', fontWeight: 700, letterSpacing: "0.08em", userSelect: "all", overflowWrap: "anywhere" };

export default function TempPassword({ people, title, onClose }) {
  const list = people || [];
  const one = list.length === 1 ? list[0] : null;
  return (
    <Sheet
      open={list.length > 0}
      onClose={onClose}
      title={title || (one ? "Temporary password" : `${list.length} temporary passwords`)}
      width={460}
      actions={<Button onClick={onClose}>I&apos;ve shared it</Button>}
    >
      {one ? (
        <>
          <Typography sx={{ fontSize: 13, color: "muted2", mt: -2, textWrap: "pretty" }}>
            Share this temporary password with <b>{one.full_name}</b>. It is shown only once; {firstName(one.full_name)} sets a new one at first sign-in.
          </Typography>
          <Box sx={(t) => ({ mt: 4, bgcolor: "blue", borderRadius: `${t.radii.banner}px`, px: 4.5, py: 3.5, display: "flex", alignItems: "center", gap: 3 })}>
            <Typography sx={{ ...mono, flex: 1, fontSize: { xs: 20, sm: 24 } }}>{one.temp_password}</Typography>
            <CopyPill text={one.temp_password} />
          </Box>
          <Typography sx={{ mt: 3, fontSize: 12, color: "muted", display: "flex", alignItems: "center", gap: 1.5, overflowWrap: "anywhere" }}>
            <Icon as={Lock} size={13} />
            Signs in with {one.email}
          </Typography>
        </>
      ) : (
        <>
          <Typography sx={{ fontSize: 13, color: "muted2", mt: -2 }}>Shown only once. Each person sets a new one at first sign-in.</Typography>
          <Box sx={{ mt: 3 }}>
            {list.map((p) => (
              <Box key={p.email} sx={(t) => ({ display: "flex", alignItems: "center", gap: 3, py: 2.5, borderBottom: `1px solid ${t.colors.line2}` })}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontSize: 14, fontWeight: 600 }} noWrap>
                    {p.full_name}
                  </Typography>
                  <Typography sx={{ ...mono, fontSize: 15, mt: 0.5 }}>{p.temp_password}</Typography>
                </Box>
                <CopyPill text={p.temp_password} />
              </Box>
            ))}
          </Box>
          <Box sx={{ mt: 3 }}>
            <CopyPill label="Copy all" text={list.map((p) => `${p.full_name}, ${p.email}, ${p.temp_password}`).join("\n")} />
          </Box>
        </>
      )}
    </Sheet>
  );
}
