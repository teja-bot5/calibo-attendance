// ProfileCard, the "Olivia" card (DESIGN.md §1): a green gradient banner (146px on phone), an avatar
// overlapping it, name + handle, a role pill and a bell, a stats row, and a "Contact" bar with an arrow circle.
import { Link as RouterLink } from "react-router-dom";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { ArrowRight, Bell, ChevronRight } from "lucide-react";
import fluid from "../assets/fluid-phone.jpg";
import { Icon, initials } from "./bits";

export default function ProfileCard({ name, handle, role, bellTo, stats = [], contact }) {
  return (
    <Box sx={(t) => ({ border: `1px solid ${t.colors.line}`, borderRadius: "28px", p: 3, position: "relative", minWidth: 0 })}>
      <Box aria-hidden sx={{ height: { xs: 146, sm: 170 }, borderRadius: "20px", background: `url(${fluid}) center 30%/cover` }} />
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          left: 32,
          top: { xs: 122, sm: 146 },
          width: 92,
          height: 92,
          borderRadius: "50%",
          bgcolor: "butter",
          border: "5px solid",
          borderColor: "paper",
          display: "grid",
          placeItems: "center",
          fontWeight: 800,
          fontSize: 30,
        }}
      >
        {initials(name)}
      </Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, mt: "66px", mx: 1.5, flexWrap: "wrap" }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" sx={{ fontSize: 20, fontWeight: 700, letterSpacing: "-0.02em", overflowWrap: "anywhere" }}>
            {name}
          </Typography>
          {handle && (
            <Typography variant="caption" component="p" sx={{ fontSize: 13, mt: 0.5, overflowWrap: "anywhere" }}>
              {handle}
            </Typography>
          )}
        </Box>
        <Box sx={{ display: "flex", gap: 1.5, alignItems: "center" }}>
          <Box component="span" sx={{ height: 36, px: 4, borderRadius: 999, bgcolor: "ink", color: "paper", display: "inline-flex", alignItems: "center", fontSize: 13, fontWeight: 600 }}>
            {role}
          </Box>
          {bellTo && (
            <ButtonBase
              component={RouterLink}
              to={bellTo}
              aria-label="Notifications"
              sx={(t) => ({ width: 36, height: 36, borderRadius: "50%", border: `1px solid ${t.colors.field}`, display: "grid", placeItems: "center", position: "relative", "@media (pointer: coarse)": { "&::after": { content: '""', position: "absolute", inset: -5 } } })}
            >
              <Icon as={Bell} size={16} />
            </ButtonBase>
          )}
        </Box>
      </Box>
      {stats.length > 0 && (
        <Box sx={(t) => ({ borderTop: `1px solid ${t.colors.line}`, mt: 4, mx: 1.5, pt: 4, display: "flex", textAlign: "center" })}>
          {stats.map((s) => (
            <Box key={s.label} sx={{ flex: 1, minWidth: 0 }}>
              <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 1.5 }}>
                {s.icon && <Icon as={s.icon} size={18} />}
                <Typography component="span" sx={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>
                  {s.value}
                </Typography>
              </Box>
              <Typography variant="caption" component="p" sx={{ mt: 1 }}>
                {s.label}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
      {contact && (
        <ButtonBase
          {...(contact.to ? { component: RouterLink, to: contact.to } : contact.href ? { component: "a", href: contact.href } : { onClick: contact.onClick })}
          sx={(t) => ({
            position: "relative",
            mt: 4,
            width: "100%",
            height: 54,
            borderRadius: 999,
            background: `linear-gradient(90deg, ${t.colors.ink} 55%, ${t.colors.muted3})`,
            color: "paper",
            fontSize: 15,
            fontWeight: 600,
            px: 15,
            "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 2 },
            "@media (prefers-reduced-motion: no-preference)": { transition: "transform 120ms", "&:active": { transform: "scale(.98)" } },
          })}
        >
          <Box component="i" aria-hidden sx={{ position: "absolute", left: 5, top: 5, width: 44, height: 44, borderRadius: "50%", bgcolor: "paper", color: "ink", display: "grid", placeItems: "center" }}>
            <Icon as={ArrowRight} size={18} />
          </Box>
          <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {contact.label}
          </Box>
        </ButtonBase>
      )}
    </Box>
  );
}

/** The list under the profile card: icon square + label + optional count + chevron. */
export function ProfileLinks({ items }) {
  return (
    <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, mt: 3 }}>
      {items.map((it) => (
        <Box component="li" key={it.label}>
          <ButtonBase
            {...(it.to ? { component: RouterLink, to: it.to } : { onClick: it.onClick })}
            sx={(t) => ({
              width: "100%",
              display: "flex",
              alignItems: "center",
              gap: 3,
              minHeight: 50,
              borderRadius: "12px",
              textAlign: "left",
              "&:hover": { bgcolor: "well" },
              "&:focus-visible": { outline: `2px solid ${t.colors.ink}` },
            })}
          >
            <Box aria-hidden sx={{ width: 36, height: 36, borderRadius: "10px", bgcolor: "ink", color: "paper", display: "grid", placeItems: "center", flex: "none" }}>
              <Icon as={it.icon} size={18} />
            </Box>
            <Typography sx={{ flex: 1, fontSize: 14, fontWeight: 600 }}>{it.label}</Typography>
            {it.count != null && <Typography variant="caption" sx={{ fontSize: 13 }}>{it.count}</Typography>}
            <Box sx={{ color: "awayText", display: "flex" }}>
              <Icon as={ChevronRight} size={16} />
            </Box>
          </ButtonBase>
        </Box>
      ))}
    </Box>
  );
}
