// Apply for leave (V5LApply, V5LApplyT, V5LApplyDesk): phone = whole-screen sheet, tablet = centred
// modal, desktop = side sheet inside the frame. From → To on a blue card with a day strip, what the
// dates cover (POST /api/leaves/preview), Full day / First half / Second half, reason, an optional
// document link, who it goes to, Send request.
import { useEffect, useId, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import OutlinedInput from "@mui/material/OutlinedInput";
import Typography from "@mui/material/Typography";
import { ArrowRight, Link2, UserRound } from "lucide-react";
import Sheet from "../../ui/Sheet";
import { SegTabs } from "../../ui/Controls";
import { Icon, IconSquare } from "../../ui/bits";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { addDays, nice, parseIso } from "../../lib/dates";
import { approversPhrase } from "./shared";

const HOW_LONG = [
  { value: "FULL", label: "Full day" },
  { value: "FIRST_HALF", label: "First half" },
  { value: "SECOND_HALF", label: "Second half" },
];
const LETTER = ["S", "M", "T", "W", "T", "F", "S"];

/** What the chosen dates cover, from the server (class days, or why it can't be applied). */
function Preview({ type, from, to }) {
  const [state, setState] = useState(null);
  const seq = useRef(0);
  useEffect(() => {
    if (!from || !to || to < from) {
      setState(null);
      return undefined;
    }
    const id = ++seq.current;
    const timer = setTimeout(() => {
      api("/api/leaves/preview", { method: "POST", body: { leave_type: type, from_date: from, to_date: to }, quiet: true })
        .then((r) => id === seq.current && setState(r))
        .catch((e) => id === seq.current && setState({ ok: false, problem: e.message }));
    }, 250);
    return () => clearTimeout(timer);
  }, [type, from, to]);
  if (!state) return <Box sx={{ minHeight: 20 }} />;
  if (!state.ok) {
    return (
      <Typography role="status" sx={{ fontSize: 13, color: "warnText", fontWeight: 500, minHeight: 20 }}>
        {state.problem}
      </Typography>
    );
  }
  const n = state.class_day_count;
  return (
    <Typography role="status" sx={{ fontSize: 13, color: "muted2", minHeight: 20, textWrap: "pretty" }}>
      {n ? (
        <>
          Covers{" "}
          <Box component="b" sx={{ color: "ink", fontWeight: 700 }}>
            {n} class {n === 1 ? "day" : "days"}
          </Box>
          {" · "}
          {state.class_days.slice(0, 6).map((d) => nice(d, { weekday: "short", day: "numeric", month: "short" })).join(", ")}
          {state.class_days.length > 6 ? "…" : ""}
        </>
      ) : (
        "No class days in these dates"
      )}
    </Typography>
  );
}

/** "From Fri 18 December": a big date that opens the native date picker. */
function DateBlock({ label, value, onChange, min, align = "left", disabled }) {
  const input = useRef(null);
  const d = parseIso(value);
  return (
    <Box sx={{ position: "relative", minWidth: 0, textAlign: align }}>
      <ButtonBase
        disabled={disabled}
        aria-label={`${label}: ${nice(value, { weekday: "long", day: "numeric", month: "long" })}. Change`}
        onClick={() => {
          try {
            input.current?.showPicker();
          } catch {
            input.current?.focus();
          }
        }}
        sx={(t) => ({
          display: "block",
          textAlign: align,
          borderRadius: "12px",
          px: 1,
          mx: -1,
          "&:focus-visible": { outline: `2px solid ${t.colors.ink}` },
          "&.Mui-disabled": { opacity: 1 },
        })}
      >
        <Typography component="span" sx={{ display: "block", fontSize: 12, color: "muted2" }}>
          {label}
        </Typography>
        <Typography component="span" sx={{ display: "block", fontSize: { xs: 26, lg: 26 }, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.2 }}>
          {d.toLocaleDateString("en-IN", { weekday: "short" })} {d.getDate()}
        </Typography>
        <Typography component="span" sx={{ display: "block", fontSize: 12, color: "muted2" }}>
          {d.toLocaleDateString("en-IN", { month: "long" })}
        </Typography>
      </ButtonBase>
      <Box
        component="input"
        ref={input}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={value}
        min={min}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        sx={{ position: "absolute", inset: 0, opacity: 0, pointerEvents: "none", width: "100%", border: 0 }}
      />
    </Box>
  );
}

/** Seven days from the Monday of the From week (Sundays left out); tap to set the range. */
function DayStrip({ from, to, onPick }) {
  const start = addDays(from, -((parseIso(from).getDay() + 6) % 7));
  const days = [];
  for (let i = 0; days.length < 7; i += 1) {
    const d = addDays(start, i);
    if (parseIso(d).getDay() !== 0) days.push(d);
  }
  return (
    <Box role="group" aria-label="Pick days" sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: { xs: 1.5, lg: 1.5 } }}>
      {days.map((d) => {
        const on = d >= from && d <= to;
        const dt = parseIso(d);
        return (
          <ButtonBase
            key={d}
            onClick={() => onPick(d)}
            aria-pressed={on}
            aria-label={nice(d, { weekday: "long", day: "numeric", month: "long" })}
            sx={(t) => ({
              position: "relative",
              height: 46,
              borderRadius: "10px",
              "@media (pointer: coarse)": { "&::after": { content: '""', position: "absolute", inset: "0 -3px" } },
              bgcolor: on ? "ink" : "paper",
              color: on ? "paper" : "ink",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 0,
              "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 2 },
            })}
          >
            <Box component="span" sx={{ fontSize: 10, lineHeight: 1.1, opacity: on ? 0.7 : 1, color: on ? "inherit" : "muted" }}>
              {LETTER[dt.getDay()]}
            </Box>
            <Box component="span" sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.2 }}>
              {dt.getDate()}
            </Box>
          </ButtonBase>
        );
      })}
    </Box>
  );
}

function Field({ label, error, children, id }) {
  return (
    <Box>
      <Typography component="label" htmlFor={id} sx={{ display: "block", fontSize: 15, fontWeight: 700, mb: 2.5 }}>
        {label}
      </Typography>
      {children}
      {error && (
        <Typography id={`${id}-err`} role="alert" sx={{ fontSize: 13, color: "warnText", mt: 1.5 }}>
          {error}
        </Typography>
      )}
    </Box>
  );
}

const inputSx = (t) => ({
  borderRadius: `${t.radii.field}px`,
  alignItems: "flex-start",
  "& textarea": { lineHeight: 1.5 },
});

/**
 * open / onClose; today: the server's date; approvers + trainers: who sees the request;
 * onSent(leave): after the server accepted it.
 */
export default function ApplyLeave({ open, onClose, today, approvers, trainers, onSent }) {
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [howLong, setHowLong] = useState("FULL");
  const [reason, setReason] = useState("");
  const [doc, setDoc] = useState("");
  const [showDoc, setShowDoc] = useState(false);
  const [errors, setErrors] = useState({});
  const { busy, run } = useAction();
  const ids = { reason: useId(), doc: useId() };

  useEffect(() => {
    if (!open) return;
    setFrom(today);
    setTo(today);
    setHowLong("FULL");
    setReason("");
    setDoc("");
    setShowDoc(false);
    setErrors({});
  }, [open, today]);

  const half = howLong !== "FULL";
  const end = half ? from : to;
  const type = half ? "HALF_DAY" : "FULL_DAY";
  const { who } = approversPhrase(approvers, trainers);
  const [first, ...rest] = who.split(" and ");

  const pickFrom = (d) => {
    setFrom(d);
    if (to < d) setTo(d);
  };
  const pickStrip = (d) => {
    if (half || from !== to || d < from) {
      setFrom(d);
      setTo(d);
    } else setTo(d);
  };

  const submit = async () => {
    const e = {};
    if (!from) e.from = "Pick the first day.";
    if (!half && to < from) e.to = "The last day can't be before the first.";
    if (reason.trim().length < 5) e.reason = "Give a short reason (at least 5 characters).";
    if (doc.trim() && !/^https?:\/\//i.test(doc.trim())) e.doc = "Paste a full link starting with https://";
    setErrors(e);
    if (Object.keys(e).length) return;
    const res = await run(() =>
      api("/api/leaves", {
        method: "POST",
        body: {
          leave_type: type,
          half: half ? howLong : null,
          from_date: from,
          to_date: end,
          reason: reason.trim(),
          document_url: doc.trim() || null,
        },
      }),
    );
    if (res.ok) onSent(res.data);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Apply for leave"
      desk="side"
      full
      width={440}
      actions={
        <Button size="large" onClick={submit} disabled={busy} fullWidth>
          {busy ? "Sending…" : "Send request"}
        </Button>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5.5 }}>
        <Box>
          <Box sx={(t) => ({ bgcolor: "blue", borderRadius: `${t.radii.card}px`, p: { xs: "18px 18px", sm: "20px 18px" } })}>
            <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto minmax(0,1fr)", alignItems: "center", gap: 2 }}>
              <DateBlock label="From" value={from} onChange={pickFrom} />
              <Box aria-hidden sx={{ width: 36, height: 36, borderRadius: "50%", bgcolor: "paper", display: "grid", placeItems: "center" }}>
                <Icon as={ArrowRight} size={16} />
              </Box>
              <DateBlock label="To" value={end} onChange={setTo} min={from} align="right" disabled={half} />
            </Box>
            <Box sx={(t) => ({ borderTop: `1px solid ${t.colors.blueLine}`, mt: 3.5, pt: 3.5 })}>
              <DayStrip from={from} to={end} onPick={pickStrip} />
            </Box>
          </Box>
          {(errors.from || errors.to) && (
            <Typography role="alert" sx={{ fontSize: 13, color: "warnText", mt: 1.5 }}>
              {errors.from || errors.to}
            </Typography>
          )}
          <Box sx={{ mt: 2.5 }}>
            <Preview type={type} from={from} to={end} />
          </Box>
        </Box>

        <Box>
          <Typography component="h3" sx={{ fontSize: 15, fontWeight: 700, mb: 2.5 }}>
            How long?
          </Typography>
          <SegTabs label="How long" value={howLong} onChange={setHowLong} options={HOW_LONG} fill />
          {half && (
            <Typography sx={{ fontSize: 12, color: "muted", mt: 2 }}>
              A half day doesn&apos;t change that day&apos;s mark. Your trainer still marks you.
            </Typography>
          )}
        </Box>

        <Field label="Reason" id={ids.reason} error={errors.reason}>
          <OutlinedInput
            id={ids.reason}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            multiline
            minRows={3}
            fullWidth
            placeholder="A short reason"
            error={Boolean(errors.reason)}
            inputProps={{ maxLength: 1000, "aria-describedby": errors.reason ? `${ids.reason}-err` : undefined }}
            sx={inputSx}
          />
        </Field>

        {showDoc ? (
          <Field label="Document link (optional)" id={ids.doc} error={errors.doc}>
            <OutlinedInput
              id={ids.doc}
              value={doc}
              onChange={(e) => setDoc(e.target.value)}
              fullWidth
              autoFocus
              placeholder="https://"
              error={Boolean(errors.doc)}
              inputProps={{ inputMode: "url", autoCapitalize: "none", spellCheck: false, "aria-describedby": errors.doc ? `${ids.doc}-err` : undefined }}
              sx={(t) => ({ borderRadius: `${t.radii.field}px` })}
            />
          </Field>
        ) : (
          <ButtonBase
            onClick={() => setShowDoc(true)}
            sx={(t) => ({ alignSelf: "flex-start", gap: 2, fontSize: 13, color: "muted2", minHeight: 32, borderRadius: 2, mt: -2, "@media (pointer: coarse)": { minHeight: 44, mt: -3 }, "&:focus-visible": { outline: `2px solid ${t.colors.ink}` } })}
          >
            <Icon as={Link2} size={16} />
            Add a document link (optional)
          </ButtonBase>
        )}

        <Box sx={{ display: "flex", alignItems: "center", gap: 3 }}>
          <IconSquare icon={UserRound} size={38} />
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 14, fontWeight: 600 }}>Goes to {first}</Typography>
            {rest.length > 0 && <Typography sx={{ fontSize: 12, color: "muted" }}>and {rest.join(" and ")}</Typography>}
          </Box>
        </Box>
      </Box>
    </Sheet>
  );
}
