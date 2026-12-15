// Admin · Holidays & class days (V5AHolidays). A month calendar (holiday for all or one batch, extra
// class day), the "Add a day" card (Holiday / Extra class, date, applies to, name) and the warning when
// a holiday would stop marked days from counting (409 requires_confirm → "Confirm holiday").
// Tap an empty day to pick it; tap an entry to remove it.
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import InputBase from "@mui/material/InputBase";
import Typography from "@mui/material/Typography";
import { TriangleAlert } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import { SegTabs } from "../../ui/Controls";
import { DatePill, DropdownPill, Icon } from "../../ui/bits";
import { ErrorState, TableSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { iso, monthLabel, nice, parseIso, shiftMonth, thisMonth, todayIso } from "../../lib/dates";
import ConfirmSheet from "./_parts/ConfirmSheet";
import { plural } from "./_parts/bits";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const longDate = (s) => nice(s, { weekday: "short", day: "numeric", month: "short", year: "numeric" }).replace(",", "");

/** Weeks of the month, Monday first: [[null, "2026-12-01", ...], ...]. */
function weeks(ym) {
  const first = parseIso(`${ym}-01`);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => iso(new Date(first.getFullYear(), first.getMonth(), i + 1)))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

function Legend() {
  const dot = (bg, border) => <Box component="span" sx={(t) => ({ width: 10, height: 10, borderRadius: "50%", bgcolor: bg, border: border ? `1px solid ${t.colors.field}` : 0, display: "inline-block" })} />;
  return (
    <Box sx={{ display: "flex", gap: 3, fontSize: 12, color: "muted2", flexWrap: "wrap" }}>
      {[["errorTile"], ["blue"], ["paper", true]].map(([bg, b], i) => (
        <Box key={i} component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1.25 }}>
          {dot(bg, b)}
          {["Holiday", "Extra class day", "Class day"][i]}
        </Box>
      ))}
    </Box>
  );
}

function Row({ label, children }) {
  return (
    <Box sx={(t) => ({ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 3, minHeight: 44, borderTop: `1px solid ${t.colors.blueLine}` })}>
      <Typography component="span" sx={{ fontSize: 13, color: "muted2", flex: "none" }}>
        {label}
      </Typography>
      <Box sx={{ minWidth: 0, display: "flex", justifyContent: "flex-end", flex: 1 }}>{children}</Box>
    </Box>
  );
}

export default function AdminHolidays() {
  const mode = useMode();
  const phone = mode === "phone";
  const [params, setParams] = useSearchParams();
  const month = params.get("month") || thisMonth();
  const [kind, setKind] = useState("OFF");
  const [date, setDate] = useState(todayIso());
  const [batch, setBatch] = useState("");
  const [name, setName] = useState("");
  const [warn, setWarn] = useState(null);
  const [error, setError] = useState(null);
  const [removing, setRemoving] = useState(null);
  const { busy, run } = useAction();
  const list = useApi("/api/holidays", { year: month.slice(0, 4) });
  const batchesState = useApi("/api/batches", { status: "ACTIVE" });
  const batches = useMemo(() => batchesState.data || [], [batchesState.data]);

  const entries = useMemo(() => {
    const m = {};
    (list.data || []).forEach((h) => (m[h.date] = [...(m[h.date] || []), h]));
    return m;
  }, [list.data]);
  // A weekday is a class day if any active batch meets that day.
  const classDow = useMemo(() => new Set(batches.flatMap((b) => b.weekdays_today || [])), [batches]);
  const batchName = (id) => batches.find((b) => b.id === Number(id))?.name;

  const reset = () => {
    setWarn(null);
    setError(null);
  };
  const pick = (d) => {
    setDate(d);
    reset();
  };
  const submit = async (confirm = false) => {
    if (name.trim().length < 2) return setError(kind === "OFF" ? "Give the day a short name, like Republic Day." : "Give the class a short name, like Saturday workshop.");
    if (!date) return setError("Pick the date.");
    reset();
    const res = await run(
      () => api("/api/holidays", { method: "POST", quiet: true, body: { date, name: name.trim(), kind, batch_id: batch ? Number(batch) : null, confirm } }),
      kind === "EXTRA_CLASS" ? "Extra class day added" : "Holiday added",
    );
    if (res.ok) {
      setName("");
      list.reload();
    } else if (res.error.status === 409 && res.error.details?.requires_confirm) setWarn(res.error.details.impacted_marks);
    else setError(res.error.message);
  };
  const remove = async () => {
    const res = await run(() => api(`/api/holidays/${removing.id}`, { method: "DELETE" }), `${removing.name} removed`);
    if (res.ok) {
      setRemoving(null);
      list.reload();
    }
  };

  const months = Array.from({ length: 15 }, (_, i) => shiftMonth(thisMonth(), i - 3)).map((m) => ({ value: m, label: monthLabel(m) }));
  const monthPill = <DropdownPill label="Month" value={month} onChange={(m) => setParams(m === thisMonth() ? {} : { month: m }, { replace: true })} options={months} />;
  const cellH = phone ? 56 : 78;

  const calendar = (
    <Box component="section" aria-labelledby="cal-h" sx={{ minWidth: 0 }}>
      <Box component="h2" id="cal-h" sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", m: "-1px", p: 0, border: 0 }}>
        {monthLabel(month)}
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: phone ? "flex-start" : "flex-end", minHeight: 36, mb: { xs: 3, lg: 4 } }}>{phone ? monthPill : <Legend />}</Box>
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <TableSkeleton rows={5} />
      ) : (
        <Box sx={(t) => ({ border: { sm: `1px solid ${t.colors.line}` }, borderRadius: `${t.radii.card}px`, p: { xs: 0, sm: 4 } })}>
          <Box role="grid" aria-label={`${monthLabel(month)} calendar`}>
            <Box role="row" sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0,1fr))", gap: { xs: 1, sm: 1.5 }, mb: 1.5 }}>
              {DOW.map((d) => (
                <Typography key={d} role="columnheader" sx={{ fontSize: 12, color: "muted", textAlign: "center" }}>
                  {phone ? d[0] : d}
                </Typography>
              ))}
            </Box>
            {weeks(month).map((w, i) => (
              <Box role="row" key={i} sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0,1fr))", gap: { xs: 1, sm: 1.5 }, mb: { xs: 1, sm: 1.5 } }}>
                {w.map((d, j) => {
                  if (!d) return <Box key={j} role="gridcell" />;
                  const es = entries[d] || [];
                  const off = es.find((e) => e.kind === "OFF");
                  const extra = es.find((e) => e.kind === "EXTRA_CLASS");
                  const e = off || extra;
                  const isClass = classDow.has(j) || Boolean(extra);
                  const draft = !e && d === date;
                  const label = e ? `${nice(d)}: ${es.map((x) => `${x.name}, ${x.batch_name || "all batches"}`).join("; ")}` : `${nice(d)}${isClass ? "" : ", no class"}`;
                  return (
                    <ButtonBase
                      key={j}
                      role="gridcell"
                      aria-label={label}
                      aria-selected={d === date}
                      onClick={() => (e ? setRemoving(e) : pick(d))}
                      sx={(t) => ({
                        height: cellH,
                        borderRadius: { xs: "10px", sm: "14px" },
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-start",
                        justifyContent: "flex-start",
                        textAlign: "left",
                        p: { xs: 1.25, sm: 2.5 },
                        minWidth: 0,
                        overflow: "hidden",
                        bgcolor: off ? "errorTile" : extra ? "blue" : draft ? "warnFill" : "paper",
                        border: draft ? `1.5px dashed ${t.colors.warnBorder}` : e || !isClass ? "1px solid transparent" : `1px solid ${t.colors.line}`,
                        outline: d === todayIso() ? `2px solid ${t.colors.ink}` : "none",
                        outlineOffset: -1,
                        "&:hover": { borderColor: e ? undefined : t.colors.field },
                        "&:focus-visible": { outline: `2px solid ${t.colors.ink}` },
                      })}
                    >
                      <Typography component="span" sx={{ fontSize: { xs: 12, sm: 14 }, fontWeight: 600, color: isClass || e ? "ink" : "placeholder" }}>
                        {Number(d.slice(8))}
                      </Typography>
                      {(e || draft) && !phone && (
                        <Box sx={{ mt: "auto", minWidth: 0, width: "100%" }}>
                          <Typography noWrap title={e ? e.name : undefined} sx={{ fontSize: 11, fontWeight: 600, color: off || draft ? "warnText" : "ink" }}>
                            {draft ? (kind === "OFF" ? "New holiday" : "New class day") : extra && !off ? `Extra class · ${extra.batch_name || "all"}` : e.name}
                          </Typography>
                          <Typography noWrap sx={{ fontSize: 10, color: off || draft ? "warnText" : "muted2", opacity: 0.85 }}>
                            {draft ? (batch ? batchName(batch) : "All batches") : off ? (off.batch_name ? `${off.batch_name} only` : "All batches") : extra.name}
                          </Typography>
                        </Box>
                      )}
                      {e && phone && <Box aria-hidden sx={{ mt: "auto", width: 6, height: 6, borderRadius: "50%", bgcolor: off ? "warnBorder" : "chartLine" }} />}
                    </ButtonBase>
                  );
                })}
              </Box>
            ))}
          </Box>
          {phone && <Box sx={{ mt: 2 }}><Legend /></Box>}
        </Box>
      )}
    </Box>
  );

  const input = { fontSize: 13, fontWeight: 600, textAlign: "right", minHeight: { xs: 44, lg: "auto" }, "& input": { textAlign: "right", p: 0 } };
  const form = (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
      <Box sx={(t) => ({ bgcolor: "blue", borderRadius: `${t.radii.card}px`, p: 5.5 })}>
        <Typography component="h2" sx={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", mb: 4 }}>
          Add a day
        </Typography>
        <SegTabs
          fill
          label="Kind of day"
          value={kind}
          onChange={(k) => {
            setKind(k);
            reset();
          }}
          options={[
            { value: "OFF", label: "Holiday" },
            { value: "EXTRA_CLASS", label: "Extra class" },
          ]}
          sx={{ bgcolor: "paper", mb: 3, "& [aria-checked=true]": { bgcolor: "ink", color: "paper" } }}
        />
        <Row label="Date">
          <DatePill value={date} onChange={pick} display={longDate(date)} height={32} sx={{ "& .MuiButtonBase-root": { border: 0, bgcolor: "transparent", fontWeight: 600, px: 0, "&:hover": { bgcolor: "transparent" } } }} />
        </Row>
        <Row label="Applies to">
          <DropdownPill
            label="Applies to"
            value={batch}
            onChange={(v) => {
              setBatch(v);
              reset();
            }}
            options={[{ value: "", label: "All batches" }, ...batches.map((b) => ({ value: String(b.id), label: b.name }))]}
            height={32}
            sx={{ border: 0, bgcolor: "transparent", fontWeight: 600, px: 0, maxWidth: 220 }}
          />
        </Row>
        <Row label="Name">
          <InputBase value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "OFF" ? "e.g. Campus maintenance" : "e.g. Saturday workshop"} inputProps={{ "aria-label": "Name", maxLength: 120 }} sx={{ ...input, width: "100%" }} />
        </Row>
        {error && (
          <Typography role="alert" sx={{ color: "warnText", fontSize: 13, mt: 2 }}>
            {error}
          </Typography>
        )}
        {warn == null && (
          <Button fullWidth disabled={busy} onClick={() => submit(false)} sx={{ mt: 4 }}>
            {busy ? "Saving…" : kind === "OFF" ? "Add holiday" : "Add extra class"}
          </Button>
        )}
      </Box>
      {warn != null && (
        <Box role="alert" sx={(t) => ({ bgcolor: "warnFill", border: `1px solid ${t.colors.warnBorder}`, borderRadius: `${t.radii.card}px`, p: 5 })}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 2.5 }}>
            <Box sx={{ width: 32, height: 32, borderRadius: "9px", bgcolor: "warnBorder", color: "paper", display: "grid", placeItems: "center", flex: "none" }}>
              <Icon as={TriangleAlert} size={16} />
            </Box>
            <Typography sx={{ fontSize: 16, fontWeight: 700 }}>This affects {plural(warn, "mark")}</Typography>
          </Box>
          <Typography sx={{ fontSize: 13, color: "muted2", mt: 2.5, textWrap: "pretty" }}>
            Those marks stop counting until you remove it.
          </Typography>
          <Box sx={{ display: "flex", gap: 2, mt: 4, "& > *": { flex: 1 } }}>
            <Button disabled={busy} onClick={() => submit(true)}>
              {busy ? "Saving…" : "Confirm holiday"}
            </Button>
            <Button variant="outlined" onClick={() => setWarn(null)}>
              Cancel
            </Button>
          </Box>
        </Box>
      )}
    </Box>
  );

  return (
    <>
      <PageHeader title={phone ? "Calendar" : "Holidays & class days"} pills={phone ? null : monthPill} />
      <Box sx={{ display: "grid", gap: { xs: 6, lg: 7 }, alignItems: "start", gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 1000px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(340px, 0.5fr)" } }}>
        {calendar}
        {form}
      </Box>
      <ConfirmSheet
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title={`Remove ${removing?.name}?`}
        body={
          removing &&
          `${nice(removing.date)} · ${removing.kind === "OFF" ? "marks on it count again" : "marks on it stop counting"}`
        }
        confirmLabel="Remove"
        busy={busy}
        onConfirm={remove}
      />
    </>
  );
}
