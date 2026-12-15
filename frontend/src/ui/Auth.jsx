// The sign-in family (DESIGN.md §1 exception): a big green fluid-gradient card with a white form, in
// Host Grotesk. Phone/tablet portrait: the card on top, the form under it. Desktop and phone landscape:
// the card on the left, the form centred on the right.
import { useEffect, useId, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import InputBase from "@mui/material/InputBase";
import Typography from "@mui/material/Typography";
import CircularProgress from "@mui/material/CircularProgress";
import { Check, ChevronLeft } from "lucide-react";
import fluidDesk from "../assets/fluid-desk.jpg";
import fluidPhone from "../assets/fluid-phone.jpg";
import logoW from "../assets/logo-lockup-w.png";
import { AUTH_FONT } from "../theme";
import { Icon } from "./bits";

// Split (card left, form right) from 1024px, and on any landscape screen 600px+ wide.
// The one small factual line on the green card (no slogan).
const BRAND_LINE = "Calibo AI Academy · Attendance & Leave";
const SPLIT = "@media (min-width:1024px), (min-width:600px) and (orientation: landscape)";

/**
 * headline: the big words on the green card on phone ("Reset your\npassword"); none → the factual line.
 * title/sub: the form's heading. Shown beside the card when split; on phone the card's headline carries it
 *   (the h1 stays for screen readers) unless `phoneTitle`, which shows it under the card (sign in).
 * back: a path → a translucent back circle on the card.
 */
export function AuthFrame({ headline, title, sub, back, children, docTitle, topLink, phoneTitle, phoneSub = true }) {
  const navigate = useNavigate();
  useEffect(() => {
    document.title = `${docTitle || title || "Sign in"} · Calibo Attendance`;
  }, [docTitle, title]);

  return (
    <Box
      sx={{
        position: "relative",
        fontFamily: AUTH_FONT,
        bgcolor: "authGround",
        minHeight: "100dvh",
        color: "ink",
        display: "flow-root",
        overflowX: "clip",
        "& *": { fontFamily: "inherit" },
        [SPLIT]: { display: "grid", gridTemplateColumns: "minmax(300px, 50%) minmax(0, 1fr)", gap: 0 },
      }}
    >
      {/* "Need help?" comes first in the tab order and shows at every width. */}
      {topLink && (
        <Box
          sx={{
            position: "absolute",
            zIndex: 2,
            right: 22,
            top: "calc(max(10px, env(safe-area-inset-top)) + 44px)",
            "& a": { color: "paper", bgcolor: "onImage", borderRadius: 999, px: 3.5, minHeight: 40, textDecoration: "none", fontSize: 14, "&:hover": { color: "paper", bgcolor: "rgba(255,255,255,.28)" } },
            "@media (min-width:600px) and (orientation: portrait)": { top: 48, right: "max(36px, calc((100% - 680px) / 2 + 16px))" },
            [SPLIT]: { right: 52, top: 35, "& a": { color: "authMuted", bgcolor: "transparent", px: 1, minHeight: 44, "&:hover": { color: "ink", bgcolor: "transparent" } } },
          }}
        >
          <AuthLink to={topLink.to} plain>
            {topLink.label}
          </AuthLink>
        </Box>
      )}
      <Box
        component="section"
        aria-label="Calibo AI Academy"
        sx={{
          position: "relative",
          overflow: "hidden",
          color: "paper",
          bgcolor: "authGreen",
          // The fluid image sits on a layer of its own so the filter deepens the green without touching the logo or type.
          "&::before": {
            content: '""',
            position: "absolute",
            inset: 0,
            backgroundImage: `url(${fluidPhone})`,
            backgroundPosition: "50% 0",
            backgroundSize: "cover",
            filter: "saturate(1.15) contrast(1.05) brightness(.95)",
          },
          mx: "10px",
          mt: "max(10px, env(safe-area-inset-top))",
          borderRadius: "36px 36px 32px 32px",
          height: "clamp(220px, 40dvh, 360px)",
          "@media (min-width:600px) and (orientation: portrait)": { maxWidth: 680, mx: "auto", mt: 5, width: "calc(100% - 48px)" },
          [SPLIT]: {
            "&::before": { backgroundImage: `url(${fluidDesk})`, backgroundPosition: "30% 10%" },
            position: "sticky",
            top: 20,
            m: "20px",
            mr: 0,
            height: "calc(100dvh - 40px)",
            minHeight: 340,
            borderRadius: "32px",
            maxWidth: "none",
            width: "auto",
          },
        }}
      >
        {back && (
          <ButtonBase
            onClick={() => (back === true ? navigate(-1) : navigate(back))}
            aria-label="Back"
            sx={{ position: "absolute", left: 18, top: { xs: 52, sm: 24 }, width: 40, height: 40, borderRadius: "50%", bgcolor: "onImage", color: "paper", "@media (pointer: coarse)": { width: 44, height: 44 }, [SPLIT]: { left: 40, top: 36 } }}
          >
            <Icon as={ChevronLeft} size={20} />
          </ButtonBase>
        )}
        <Box
          component="img"
          src={logoW}
          alt="Calibo AI Academy"
          sx={{
            position: "absolute",
            height: 33,
            width: "auto",
            opacity: 0.9,
            top: { xs: 58, sm: 30 },
            ...(back ? { right: 22 } : { left: 22 }),
            // Desktop: with Back shown the logo sits to its right, so Back is never covered.
            [SPLIT]: { height: 35, top: back ? 38 : 42, left: back ? 96 : 48, right: "auto" },
          }}
        />
        {headline && (
          <Typography
            component="p"
            aria-hidden={Boolean(title)}
            sx={{
              position: "absolute",
              left: 22,
              right: 20,
              bottom: 28,
              fontWeight: 500,
              fontSize: "clamp(34px, 10.8vw, 42px)",
              lineHeight: 1,
              letterSpacing: "-0.045em",
              whiteSpace: "pre-line",
              textWrap: "balance",
              [SPLIT]: { display: "none" },
            }}
          >
            {headline}
          </Typography>
        )}
        <Typography
          component="p"
          sx={{
            position: "absolute",
            left: 22,
            bottom: 22,
            fontSize: 13,
            fontWeight: 400,
            color: "rgba(255,255,255,.7)",
            display: headline ? "none" : "block",
            [SPLIT]: { display: "block", left: 48, bottom: 40, fontSize: 14 },
          }}
        >
          {BRAND_LINE}
        </Typography>
      </Box>

      <Box sx={{ position: "relative", [SPLIT]: { display: "grid", placeItems: "center", pt: 16, pb: 10, px: 6, minHeight: "100dvh", minWidth: 0 } }}>
        <Box
          component="main"
          sx={{
            px: 6,
            pt: 5.5,
            pb: "calc(32px + env(safe-area-inset-bottom))",
            maxWidth: 520,
            mx: "auto",
            [SPLIT]: { p: 0, width: "100%", maxWidth: 400, mx: 0 },
          }}
        >
          {title && (
            <Box sx={{ display: "none", [SPLIT]: { display: "block", mb: "33px" } }}>
              <Typography component="h1" sx={{ fontWeight: 400, fontSize: "clamp(32px, 2.78vw, 40px)", letterSpacing: "-0.035em", lineHeight: 1.1 }}>
                {title}
              </Typography>
              {sub && <Typography sx={{ mt: "16px", fontSize: 15, color: "authMuted", textWrap: "pretty" }}>{sub}</Typography>}
            </Box>
          )}
          {title && (
            <Box sx={{ [SPLIT]: { display: "none" } }}>
              <Typography
                component="h1"
                sx={phoneTitle ? { fontWeight: 400, fontSize: 30, letterSpacing: "-0.035em", lineHeight: 1.1, mx: 1, mb: sub && phoneSub ? 1.5 : 5 } : visuallyHidden}
              >
                {title}
              </Typography>
              {sub && phoneSub && (
                <Typography sx={{ fontSize: phoneTitle ? 14 : 15, color: "authMuted", mb: 5, mx: 1, lineHeight: 1.45, textWrap: "pretty" }}>{sub}</Typography>
              )}
            </Box>
          )}
          {children}
        </Box>
      </Box>
    </Box>
  );
}

const labelSx = { fontSize: 13, lineHeight: "19px", color: "authMuted", mb: "8px", ml: 1.5 };

const visuallyHidden = { position: "absolute", width: "1px", height: "1px", m: "-1px", p: 0, border: 0, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" };

/** A pill field with its label above it at every width. */
export function AuthField({ label, error, end, showLabel = true, id: idProp, ...input }) {
  const auto = useId();
  const id = idProp || auto;
  const errId = `${id}-err`;
  return (
    <Box sx={{ mb: 3, [SPLIT]: { mb: "16px" } }}>
      <Box component="label" htmlFor={id} sx={showLabel ? { ...labelSx, display: "block" } : visuallyHidden}>
        {label}
      </Box>
      <Box
        sx={(t) => ({
          height: 52,
          borderRadius: 999,
          bgcolor: "paper",
          border: `1px solid ${error ? t.colors.warnBorder : t.colors.authField}`,
          display: "flex",
          alignItems: "center",
          pl: 5.5,
          pr: end ? 1.5 : 5.5,
          "&:focus-within": { borderColor: error ? t.colors.warnBorder : t.colors.ink, boxShadow: `0 0 0 1px ${error ? t.colors.warnBorder : t.colors.ink}` },
        })}
      >
        <InputBase
          id={id}
          fullWidth
          {...input}
          inputProps={{ "aria-invalid": Boolean(error) || undefined, "aria-describedby": error ? errId : undefined, ...input.inputProps }}
          placeholder={input.placeholder ?? label}
          sx={(t) => ({ alignSelf: "stretch", fontSize: 16, "@media (min-width:600px)": { fontSize: 15 }, "& input": { height: "100%", py: 0 }, "& input::placeholder": { color: t.colors.placeholder, opacity: 1 } })}
        />
        {end}
      </Box>
      {error && (
        <Typography id={errId} sx={{ fontSize: 13, color: "warnText", mt: 1.5, ml: 1.5 }}>
          {error}
        </Typography>
      )}
    </Box>
  );
}

export function AuthPassword({ label = "Password", note, ...rest }) {
  const [show, setShow] = useState(false);
  return (
    <AuthField
      label={label}
      type={show ? "text" : "password"}
      {...rest}
      end={
        note ?? (
          <ButtonBase
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-pressed={show}
            aria-label={show ? "Hide password" : "Show password"}
            sx={{ height: 44, px: 3.5, borderRadius: 999, fontSize: 13, color: "awayText", flex: "none" }}
          >
            {show ? "Hide" : "Show"}
          </ButtonBase>
        )
      }
    />
  );
}

/**
 * The form's main button: a plain full-width ink button with centred text (a click, nothing to swipe).
 * busy → a small spinner and the busy label; disabled → greyed. `to` = an in-app link, `href` = mailto: etc.
 */
export function GoButton({ children, busy, disabled, type = "submit", onClick, href, to, sx }) {
  const link = to ? { component: RouterLink, to } : href ? { component: "a", href } : {};
  return (
    <ButtonBase
      type={href || to ? undefined : type}
      onClick={onClick}
      disabled={busy || disabled}
      aria-busy={busy || undefined}
      {...link}
      sx={[
        (t) => ({
          position: "relative",
          width: "100%",
          height: 54,
          mt: 1,
          [SPLIT]: { mt: "1px" },
          borderRadius: 999,
          bgcolor: "ink",
          color: "paper",
          fontSize: 16,
          fontWeight: 500,
          px: 6,
          gap: 2.5,
          justifyContent: "center",
          "&:hover": { bgcolor: "inkHover" },
          "&.Mui-disabled": { bgcolor: busy ? "inkHover" : "darkDisabled", color: busy ? "paper" : "railIcon" },
          "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 3 },
          "@media (prefers-reduced-motion: no-preference)": { transition: "transform 120ms", "&:active": { transform: "scale(.98)" } },
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {busy && <CircularProgress size={18} thickness={5} sx={{ color: "paper" }} aria-hidden />}
      {children}
    </ButtonBase>
  );
}

/** Underlined grey link, centred ("Forgot password?"). */
export function AuthLink({ to, onClick, children, plain }) {
  return (
    <ButtonBase
      {...(to ? { component: RouterLink, to } : { onClick, type: "button" })}
      sx={(t) => ({
        fontSize: plain ? 15 : 14,
        color: "authMuted",
        minHeight: 44,
        px: 1,
        textDecoration: plain ? "none" : "underline",
        textUnderlineOffset: "4px",
        textDecorationColor: t.colors.authUnderline,
        "&:hover": { color: "ink" },
        "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, borderRadius: 2 },
      })}
    >
      {children}
    </ButtonBase>
  );
}

export function AuthLinks({ children }) {
  return <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", mt: "7px", fontSize: 14, color: "authMuted", textAlign: "center" }}>{children}</Box>;
}

export function AuthError({ children }) {
  if (!children) return null;
  return (
    <Typography role="alert" sx={{ fontSize: 14, color: "warnText", mb: 4, mx: 1.5, textWrap: "pretty" }}>
      {children}
    </Typography>
  );
}

/** A white rounded note (Check your email): icon tile + title + sub. */
export function AuthNote({ icon, title, sub }) {
  return (
    <Box sx={{ bgcolor: "paper", borderRadius: "24px", p: 5, display: "flex", gap: 3.5, alignItems: "center", mb: 4 }}>
      <Box aria-hidden sx={{ width: 44, height: 44, borderRadius: "12px", bgcolor: "mint", display: "grid", placeItems: "center", flex: "none" }}>
        <Icon as={icon} size={18} />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 15, fontWeight: 500, overflowWrap: "anywhere" }}>{title}</Typography>
        {sub && <Typography sx={{ fontSize: 13, color: "authMuted", mt: 0.5 }}>{sub}</Typography>}
      </Box>
    </Box>
  );
}

/** The rule checklist under a new password: ink tick when met, grey ring when not. */
export function RuleList({ rules }) {
  return (
    <Box component="ul" aria-label="Password rules" sx={{ listStyle: "none", p: 0, m: 0, mx: 1.5, mt: -1, mb: 5 }}>
      {rules.map((r) => (
        <Box component="li" key={r.label} sx={{ display: "flex", gap: 2.5, alignItems: "center", fontSize: 14, color: r.ok ? "ink" : "awayText", mt: 2 }}>
          <Box
            aria-hidden
            sx={(t) => ({ width: 20, height: 20, borderRadius: "50%", bgcolor: r.ok ? "ink" : "transparent", border: r.ok ? 0 : `1.5px solid ${t.colors.field}`, color: "paper", display: "grid", placeItems: "center", flex: "none" })}
          >
            {r.ok && <Check size={12} strokeWidth={2.6} />}
          </Box>
          {r.label}
          <Box component="span" sx={visuallyHidden}>
            {r.ok ? " (done)" : " (not yet)"}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

export { visuallyHidden };
