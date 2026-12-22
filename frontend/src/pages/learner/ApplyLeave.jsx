// Apply for leave (V5LApply, V5LApplyT, V5LApplyDesk): phone = whole-screen sheet, tablet = centred
// modal, desktop = side sheet inside the frame. From → To on a blue card with a day strip, what the
// dates cover (POST /api/leaves/preview), Full day / First half / Second half, reason, an optional
// document link, who it goes to, Send request. Days further back than the academy's backdated-leave
// setting (past_leave_days_allowed, GET /api/settings) are greyed out; the API rejects them too (422).
import { useEffect, useId, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import OutlinedInput from "@mui/material/OutlinedInput";
import Typography from "@mui/material/Typography";
import { ArrowRight, CalendarDays, Link2, UserRound } from "lucide-react";
import Sheet from "../../ui/Sheet";
import { SegTabs } from "../../ui/Controls";
import { Icon, IconSquare } from "../../ui/bits";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { addDays, nice, parseIso } from "../../lib/dates";
import { approversPhrase, dayRange } from "./shared";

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
          <Box component="b" sx={{ color: "ink", fontWeight: 700 }}>
            {n} class {n === 1 ? "day" : "days"}
          </Box>
          {" · "}
          {dayRange(state.class_days[0], state.class_days[state.class_days.length - 1])}
        </>
      ) : (
        "No class days in these dates"
      )}
    </Typography>
  );
}

/** "From Fri 18 December": a big date that opens the native date picker. */
function DateBlock({ label, value, onChange, min, align = "left", disabled, inputRef }) {
  const own = useRef(null);
  const input = inputRef || own;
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
function DayStrip({ from, to, onPick, min }) {
  const start = addDays(from, -((parseIso(from).getDay() + 6) % 7));
  const days = [];
  for (let i = 0; days.length < 7; i += 1) {
    const d = addDays(start, i);
    if (parseIso(d).getDay() !== 0) days.push(d);
  }
  // Which of these days are class days for the learner's batch (others look quiet but can still be in a range).
  const [classDays, setClassDays] = useState(null);
  const first = min && days[0] < min ? min : days[0];
  const last = days[days.length - 1];
  useEffect(() => {
    let live = true;
    if (first > last) return undefined;
    api("/api/leaves/preview", { method: "POST", body: { leave_type: "FULL_DAY", from_date: first, to_date: last }, quiet: true })
      .then((r) => live && setClassDays(new Set(r.class_days || [])))
      .catch(() => live && setClassDays(null));
    return () => {
      live = false;
    };
  }, [first, last]);
  return (
    <Box role="group" aria-label="Pick days" sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: { xs: 1.5, lg: 1.5 } }}>
      {days.map((d) => {
        const on = d >= from && d <= to;
        const dt = parseIso(d);
        const off = Boolean(min) && d < min;
        const noClass = !off && classDays != null && !classDays.has(d);
        return (
          <ButtonBase
            key={d}
            onClick={() => onPick(d)}
            disabled={off}
            aria-pressed={on}
            aria-label={`${nice(d, { weekday: "long", day: "numeric", month: "long" })}${noClass ? ", no class" : ""}`}
            sx={(t) => ({
              position: "relative",
              height: 46,
              borderRadius: "10px",
              "@media (pointer: coarse)": { "&::after": { content: '""', position: "absolute", inset: "0 -3px" } },
              bgcolor: on ? "ink" : noClass ? "transparent" : "paper",
              color: on ? "paper" : noClass ? "muted2" : "ink",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 0,
              "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 2 },
              "&.Mui-disabled": { bgcolor: "transparent", color: "placeholder" },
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
  const [sendError, setSendError] = useState(null);
  const [pastDays, setPastDays] = useState(0);
  const fromInput = useRef(null);
  const { busy, run } = useAction();
  const ids = { reason: useId(), doc: useId() };
  // Backdated leave (BRD 5.4): how many days back the academy allows; older days are greyed out.
  useEffect(() => {
    if (!open) return;
    api("/api/settings", { quiet: true })
      .then((s) => setPastDays(Number(s.past_leave_days_allowed) || 0))
      .catch(() => setPastDays(0));
  }, [open]);
  const minDay = addDays(today, -pastDays);

  useEffect(() => {
    if (!open) return;
    setFrom(today);
    setTo(today);
    setHowLong("FULL");
    setReason("");
    setDoc("");
    setShowDoc(false);
    setErrors({});
    setSendError(null);
  }, [open, today]);

  const half = howLong !== "FULL";
  const end = half ? from : to;
  const type = half ? "HALF_DAY" : "FULL_DAY";
  const { who } = approversPhrase(approvers, trainers);
  const [first, ...rest] = who.split(" and ");

  const pickFrom = (d) => {
    setSendError(null);
    if (d < minDay) {
      setErrors((e) => ({ ...e, from: pastDays ? `Leave can start at most ${pastDays} ${pastDays === 1 ? "day" : "days"} back.` : "Leave can't start in the past." }));
      return;
    }
    setErrors((e) => ({ ...e, from: undefined }));
    setFrom(d);
    if (to < d) setTo(d);
  };
  const pickStrip = (d) => {
    setSendError(null);
    if (half || from !== to || d < from) {
      setFrom(d);
      setTo(d);
    } else setTo(d);
  };

  const submit = async () => {
    const e = {};
    if (!from) e.from = "Pick the first day.";
    else if (from < minDay) e.from = pastDays ? `Leave can start at most ${pastDays} ${pastDays === 1 ? "day" : "days"} back.` : "Leave can't start in the past.";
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
        quiet: true,
      }),
    );
    if (res.ok) onSent(res.data);
    else setSendError(res.error?.message || "The request couldn't be sent. Try again.");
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
              <DateBlock label="From" value={from} onChange={pickFrom} min={minDay} inputRef={fromInput} />
              <Box aria-hidden sx={{ width: 36, height: 36, borderRadius: "50%", bgcolor: "paper", display: "grid", placeItems: "center" }}>
                <Icon as={ArrowRight} size={16} />
              </Box>
              <DateBlock label="To" value={end} onChange={setTo} min={from} align="right" disabled={half} />
            </Box>
            <Box sx={(t) => ({ borderTop: `1px solid ${t.colors.blueLine}`, mt: 3.5, pt: 3.5 })}>
              <DayStrip from={from} to={end} onPick={pickStrip} min={minDay} />
              <ButtonBase
                onClick={() => {
                  try {
                    fromInput.current?.showPicker();
                  } catch {
                    fromInput.current?.focus();
                  }
                }}
                sx={(t) => ({ mt: 3, gap: 2, fontSize: 13, fontWeight: 600, minHeight: 36, px: 3, borderRadius: 999, bgcolor: "paper", "@media (pointer: coarse)": { minHeight: 44 }, "&:focus-visible": { outline: `2px solid ${t.colors.ink}` } })}
              >
                <Icon as={CalendarDays} size={16} />
                Pick on calendar
              </ButtonBase>
            </Box>
          </Box>
          {(errors.from || errors.to || sendError) && (
            <Typography role="alert" sx={{ fontSize: 13, color: "warnText", mt: 1.5 }}>
              {errors.from || errors.to || sendError}
            </Typography>
          )}
          <Box sx={{ mt: 2.5 }}>
            <Preview type={type} from={from} to={end} />
          </Box>
        </Box>

        <Box>
          <Typography component="h3" sx={{ fontSize: 15, fontWeight: 700, mb: 2.5 }}>
            Length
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
            onChange={(e) => {
              setReason(e.target.value);
              if (errors.reason) setErrors((x) => ({ ...x, reason: undefined }));
            }}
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
              onChange={(e) => {
                setDoc(e.target.value);
                if (errors.doc) setErrors((x) => ({ ...x, doc: undefined }));
              }}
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
