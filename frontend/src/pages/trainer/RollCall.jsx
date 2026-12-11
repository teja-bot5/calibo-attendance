// Trainer · Roll call ("Exceptions only"). Everyone in class counts as present; the trainer taps only
// the people who aren't (once = late, twice = absent), then holds to sign the register.
// /trainer/roll-call/:batchId?date=YYYY-MM-DD (date defaults to today). Without a batch: pick one.
import { useEffect, useRef, useState } from "react";
import { Link as RouterLink, Navigate, useParams, useSearchParams } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { Lock } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import StatusChip from "../../components/StatusChip";
import AvatarStack from "../../components/AvatarStack";
import { BatchLabel, MetaChip } from "../../components/Chips";
import PenTick from "../../components/PenTick";
import HoldToConfirm from "../../components/HoldToConfirm";
import RollingNumber from "../../components/RollingNumber";
import EmptyState from "../../components/EmptyState";
import { ErrorState, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import { useTheme } from "@mui/material/styles";
import FullListSheet from "./FullListSheet";
import { useRollCall } from "./useRollCall";
import { useApi } from "../../lib/useApi";
import { nice, todayIso, todayLongIst } from "../../lib/dates";

const SUFFIX = { late: "Late", absent: "Absent", leave: "On leave" };
const STATUS_WORD = { present: "present", late: "late", absent: "absent", leave: "on leave" };
const MAX_WIDTH = 720;

const visuallyHidden = {
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
};

// "9 present · 1 late · 1 on leave": present always, the rest only when there are some.
const countsLine = (c) =>
  [`${c.present} present`, c.late && `${c.late} late`, c.absent && `${c.absent} absent`, c.leave && `${c.leave} on leave`]
    .filter(Boolean)
    .join(" · ");

// A chip sits on a 1px darker base; pressing moves it down 1px onto the base. Locked chips are flat.
const Dot = () => (
  <Box component="span" sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: "currentColor", flexShrink: 0 }} />
);


function NameChip({ learner, status, locked, onTap }) {
  const tinted = status !== "present";
  const flat = locked || learner.onLeave;
  return (
    <ButtonBase
      disabled={flat}
      onClick={onTap}
      aria-label={`${learner.name}, ${tinted ? SUFFIX[status] : "Present"}${learner.onLeave ? ", approved leave, locked" : ""}`}
      sx={(t) => {
        const s = tinted ? t.palette.status[status] : null;
        const ring = tinted ? null : `inset 0 0 0 1px ${locked ? t.tokens.hairline : t.tokens.fieldBorder}`;
        const base = `0 1px 0 0 ${tinted ? alpha(s.ink, 0.35) : t.tokens.chipBase}`;
        return {
          display: "inline-flex",
          alignItems: "center",
          gap: 1.5,
          minHeight: 44,
          maxWidth: "100%",
          px: 3.5,
          borderRadius: `${t.radius.round}px`,
          fontSize: 15,
          fontWeight: tinted ? 500 : 400,
          color: tinted ? s.ink : "text.primary",
          bgcolor: tinted ? s.tint : "background.paper",
          boxShadow: [ring, flat ? null : base].filter(Boolean).join(", ") || "none",
          // Colour change only (120ms). The press itself is instant: no transform transition.
          transition: `background-color 120ms ${t.motion.ease}, color 120ms ${t.motion.ease}`,
          "&:active:not(.Mui-disabled)": {
            transform: "translateY(1px)",
            boxShadow: ring || "none",
          },
          "&.Mui-disabled": { opacity: 1, color: tinted ? s.ink : "text.primary" },
        };
      }}
    >
      {learner.onLeave && <Lock size={14} strokeWidth={1.5} aria-hidden />}
      {tinted && !learner.onLeave && <Dot />}
      {/* A very long name ends in an ellipsis; the full name is in the aria-label. */}
      <Box component="span" sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {tinted ? `${learner.name} · ${SUFFIX[status]}` : learner.name}
      </Box>
    </ButtonBase>
  );
}

function SignBar({ rc, batchName, batchId, date }) {
  const statusRef = useRef(null);
  const holdRef = useRef(null);
  const reduce = useReducedMotion();
  const wasSigned = useRef(rc.signed);
  // The control under focus unmounts when the state flips, so put focus on what replaced it.
  useEffect(() => {
    if (rc.signed !== wasSigned.current) (rc.signed ? statusRef.current : holdRef.current)?.focus();
    wasSigned.current = rc.signed;
  }, [rc.signed]);

  const deadline = nice(rc.roster.trainer_edit_deadline, { weekday: "short", day: "numeric", month: "short" });
  const signature = rc.signedNow
    ? `Signed by ${rc.signedNow.by} · ${rc.signedNow.at}`
    : `Signed${rc.savedAt ? ` at ${rc.savedAt}` : ""}`;

  return (
    <>
      {rc.editing && (
        <Typography variant="body2" sx={{ fontWeight: 500, mt: 6, maxWidth: MAX_WIDTH, textWrap: "pretty" }}>
          {signature}. Hold again to save your changes, or{" "}
          <Link component="button" type="button" variant="body2" underline="always" onClick={rc.cancelEdit} sx={{ verticalAlign: "baseline", fontWeight: 500, minHeight: 24 }}>
            keep it as it was
          </Link>
          .
        </Typography>
      )}
    <Box
      data-floating
      sx={(t) => ({
        // The same floating glass as the phone nav: 64 tall, 12 above the edge, the same blur, edge and shadow.
        position: "fixed",
        left: "50%",
        transform: "translateX(-50%)",
        bottom: `calc(${t.layout.bottomNavGap}px + env(safe-area-inset-bottom))`,
        width: `calc(100% - ${t.layout.edgePhone * 2}px)`,
        maxWidth: 440,
        zIndex: t.zIndex.appBar,
        minHeight: t.layout.bottomNav,
        p: 1.5,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        borderRadius: `${t.layout.bottomNav / 2}px`,
        bgcolor: t.tokens.navGlass.fill,
        backdropFilter: t.tokens.navGlass.blur,
        WebkitBackdropFilter: t.tokens.navGlass.blur,
        border: `1px solid ${t.tokens.navGlass.edge}`,
        boxShadow: t.tokens.navGlass.shadow,
        "@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))": {
          bgcolor: t.tokens.surface,
        },
        // Desktop: it rides along the bottom of the register column instead of the window.
        [t.breakpoints.up("lg")]: {
          position: "sticky",
          left: "auto",
          transform: "none",
          bottom: 24,
          width: "auto",
          maxWidth: MAX_WIDTH,
          mt: 8,
        },
      })}
    >

      {rc.signed ? (
        <Box
          ref={statusRef}
          tabIndex={-1}
          role="status"
          component={motion.div}
          // The one moment on this screen: the signature slides up once, right after signing.
          initial={rc.signedNow && !reduce ? { y: 8, opacity: 0 } : false}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
          sx={{ outline: "none", display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 4, rowGap: 0, minHeight: 52, pl: 4, pr: 2 }}
        >
          {/* The signature never breaks; on a narrow phone the edit link drops under it instead. */}
          <Box sx={{ display: "flex", alignItems: "center", gap: 2.5, flex: "1 0 auto" }}>
            <PenTick size={22} draw={Boolean(rc.signedNow)} />
            <Typography variant="body1" sx={{ fontWeight: 500, whiteSpace: "nowrap" }}>
              {signature}
            </Typography>
          </Box>
          {rc.canEdit ? (
            <Link component="button" type="button" variant="body2" underline="always" color="text.secondary" onClick={rc.reopen} sx={{ minHeight: 44, ml: "auto" }}>
              Edit until {deadline}
            </Link>
          ) : (
            <Link
              component={RouterLink}
              to={`/trainer/requests?batch=${batchId}&date=${date}`}
              variant="body2"
              underline="always"
              color="text.secondary"
              sx={{ minHeight: 44, display: "inline-flex", alignItems: "center", ml: "auto" }}
            >
              Closed for edits. Ask the admin to change it
            </Link>
          )}
        </Box>
      ) : (
        <HoldToConfirm
          ref={holdRef}
          label={rc.saving ? "Saving…" : rc.editing ? "Hold to sign your changes" : "Hold to sign the register"}
          tapLabel={rc.editing ? "Sign your changes" : "Sign the register"}
          onConfirm={rc.sign}
          disabled={rc.saving}
          confirmTitle={`Sign the register for ${batchName}?`}
          confirmBody={`${countsLine(rc.counts)}. You can change marks until ${deadline}.`}
          confirmLabel="Sign the register"
        />
      )}
    </Box>
    </>
  );
}

/** No batch in the URL: today's class-day batches. One batch → straight to it. */
function PickBatch() {
  const state = useApi("/api/dashboard/trainer");
  useEffect(() => {
    document.title = "Roll call · Calibo Attendance";
  }, []);
  const header = <PageHeader title="Which batch is in class?" subline={todayLongIst()} />;
  if (state.error) return <>{header}<ErrorState error={state.error} onRetry={state.reload} /></>;
  if (!state.data) return <>{header}<LoadingRows rows={2} /></>;
  const today = state.data.today.filter((b) => b.is_class_day);
  if (today.length === 1) return <Navigate to={`/trainer/roll-call/${today[0].batch_id}`} replace />;
  return (
    <>
      {header}
      {today.length ? (
        <ListCard>
          {today.map((b) => (
            <Row
              key={b.batch_id}
              to={`/trainer/roll-call/${b.batch_id}`}
              primary={
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  <BatchLabel batchId={b.batch_id} name={b.name} />
                </Typography>
              }
              secondary={b.fully_marked ? "Signed" : `${b.counts.expected} learners, not marked yet`}
            />
          ))}
        </ListCard>
      ) : (
        <EmptyState action={{ label: "See my batches", component: RouterLink, to: "/trainer/batches" }}>
          None of your batches has class today.
        </EmptyState>
      )}
    </>
  );
}

// The headline asks the trainer's one question. Another day: "Who was missing on Mon, 7 Dec?"
function Header({ name, batchId, date }) {
  const isToday = date === todayIso();
  return (
    <PageHeader
      title={isToday ? "Who's missing today?" : `Who was missing on ${nice(date)}?`}
      meta={name ? <MetaChip label={name} batchId={batchId} /> : undefined}
      subline={isToday ? todayLongIst() : undefined}
    />
  );
}

export default function RollCall() {
  const batchId = useParams()["*"]?.split("/")[0] || "";
  const [params] = useSearchParams();
  const date = params.get("date") || todayIso();
  if (!batchId) return <PickBatch />;
  return <Register key={`${batchId}-${date}`} batchId={batchId} date={date} />;
}

function Register({ batchId, date }) {
  const theme = useTheme();
  const rc = useRollCall(batchId, date);
  const [listOpen, setListOpen] = useState(false);
  // The last tap, for the screen-reader line: "David Iyer late. 10 present, 1 late."
  const [lastTap, setLastTap] = useState(null);
  const roster = rc.roster;

  useEffect(() => {
    document.title = `Roll call${roster ? ` · ${roster.batch_name}` : ""} · Calibo Attendance`;
  }, [roster]);

  if (rc.error) {
    return (
      <>
        <Header date={date} batchId={batchId} />
        <ErrorState error={rc.error} onRetry={rc.error.status === 404 ? undefined : rc.reload}>
          {rc.error.status === 404 ? "This batch isn't one of yours." : undefined}
        </ErrorState>
      </>
    );
  }
  if (!roster) {
    return (
      <>
        <Header date={date} batchId={batchId} />
        <LoadingRows rows={6} height={52} label="Loading the register" />
      </>
    );
  }

  const back = { label: "Back to today", component: RouterLink, to: "/trainer" };
  if (roster.is_future || !roster.is_working_day) {
    return (
      <>
        <Header name={roster.batch_name} batchId={batchId} date={date} />
        <EmptyState action={back}>
          {roster.is_future
            ? "This day hasn't happened yet. Roll call opens on the day."
            : "This isn't a class day for this batch, so there's nothing to mark."}
        </EmptyState>
      </>
    );
  }
  if (!rc.learners.length) {
    return (
      <>
        <Header name={roster.batch_name} batchId={batchId} date={date} />
        <EmptyState action={back}>No active learners were in this batch on this day.</EmptyState>
      </>
    );
  }

  const { present, late, absent } = rc.counts;
  const onLeave = rc.learners.filter((l) => l.onLeave);
  const pending = rc.learners.filter((l) => l.leavePending && !l.onLeave);
  const half = rc.learners.filter((l) => l.halfDay);
  const exceptions = [late && `${late} late`, absent && `${absent} absent`].filter(Boolean).join(" · ");
  const names = (ls) => ls.map((l) => l.name).join(", ");
  const leaveTone = theme.palette.status.leave;

  return (
    // Phone: the sign bar floats over the bottom edge, so the list keeps room for it underneath.
    <Box sx={(t) => ({ display: "flex", flexDirection: "column", [t.breakpoints.down("lg")]: { pb: t.layout.clearNav } })}>
      <Header name={roster.batch_name} batchId={batchId} date={date} />

      <Box sx={{ maxWidth: MAX_WIDTH }}>
        {/* The tally: present as a figure with the tick, exceptions as status chips beside it.
            One row with a fixed height, so the name chips below never move under the thumb. */}
        <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 3, rowGap: 2, minHeight: 36 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 2, mr: 1 }}>
            <PenTick size={24} />
            <Typography variant="h2" component="p" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
              <RollingNumber value={present} /> present
            </Typography>
          </Box>
          {late > 0 && <StatusChip status="late" label={`${late} late`} />}
          {absent > 0 && <StatusChip status="absent" label={`${absent} absent`} />}
          {!late && !absent && (
            <Typography variant="body2" color="text.secondary">
              No one late or absent
            </Typography>
          )}
        </Box>
        <Box component="span" aria-live="polite" sx={visuallyHidden}>
          {lastTap && rc.marks[lastTap] ? `${rc.learners.find((l) => l.id === lastTap)?.name} ${STATUS_WORD[rc.marks[lastTap]]}. ` : ""}
          {present} present{exceptions ? `, ${exceptions}` : ""}
        </Box>

        {onLeave.length > 0 && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 3, mt: 4 }}>
            <AvatarStack people={onLeave} tint={leaveTone} />
            <Typography variant="body2" color="text.secondary" sx={{ textWrap: "pretty" }}>
              On approved leave: {names(onLeave)}
            </Typography>
          </Box>
        )}
        {(half.length > 0 || pending.length > 0) && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2, textWrap: "pretty" }}>
            {half.length > 0 && `Half-day leave: ${names(half)}.`}
            {half.length > 0 && pending.length > 0 && " "}
            {pending.length > 0 && `Leave waiting for a decision: ${names(pending)}.`}
          </Typography>
        )}

        <Box sx={{ display: "flex", alignItems: "center", gap: 3, mt: 8, mb: 3 }}>
          <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
            {rc.signed ? "The register is signed." : "Tap a name once for late, twice for absent, again to clear."}
          </Typography>
          <Button onClick={() => setListOpen(true)} sx={{ mr: -3, minHeight: 44, color: "text.secondary", fontWeight: 500 }}>
            A to Z list
          </Button>
        </Box>

        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2 }}>
          {rc.learners.map((l) => (
            <NameChip key={l.id} learner={l} status={rc.marks[l.id]} locked={rc.signed || rc.saving} onTap={() => {
                rc.cycle(l.id);
                setLastTap(l.id);
              }} />
          ))}
        </Box>
      </Box>

      <SignBar rc={rc} batchName={roster.batch_name} batchId={batchId} date={date} />
      <FullListSheet open={listOpen} onClose={() => setListOpen(false)} learners={rc.learners} marks={rc.marks} />
    </Box>
  );
}
