// A class start time as pills: hour (1–12) ⌄ : minutes (5-minute steps) ⌄ [AM | PM].
// value / onChange use "HH:MM" (24 h), the shape the API stores. A stored minute that is not a
// multiple of 5 (set before this picker) stays in the list so it is never silently changed.
import Box from "@mui/material/Box";
import { DropdownPill } from "../../../ui/bits";
import { SegTabs } from "../../../ui/Controls";

const pad = (n) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: String(i + 1) }));
const STEP_MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);

export function splitClock(hhmm = "09:30") {
  const [h, m] = hhmm.split(":").map(Number);
  return { hour: h % 12 || 12, minute: m || 0, pm: h >= 12 };
}

export function joinClock({ hour, minute, pm }) {
  return `${pad((hour % 12) + (pm ? 12 : 0))}:${pad(minute)}`;
}

export default function ClockPicker({ value, onChange, label, changed }) {
  const c = splitClock(value);
  const minutes = STEP_MINUTES.includes(c.minute) ? STEP_MINUTES : [...STEP_MINUTES, c.minute].sort((a, b) => a - b);
  const set = (patch) => onChange(joinClock({ ...c, ...patch }));
  return (
    <Box
      role="group"
      aria-label={label}
      sx={(t) => ({
        display: "inline-flex",
        alignItems: "center",
        gap: 1,
        p: "3px",
        borderRadius: 999,
        border: `1px solid ${changed ? t.colors.ink : t.colors.field}`,
        "& .MuiButtonBase-root": { borderColor: "transparent" },
      })}
    >
      <DropdownPill label="Hour" value={c.hour} options={HOURS} onChange={(hour) => set({ hour })} height={34} sx={{ px: 2.5, minWidth: 0, fontVariantNumeric: "tabular-nums" }} />
      <Box component="span" aria-hidden sx={{ fontWeight: 700, color: "muted" }}>
        :
      </Box>
      <DropdownPill
        label="Minutes"
        value={c.minute}
        options={minutes.map((m) => ({ value: m, label: pad(m) }))}
        onChange={(minute) => set({ minute })}
        height={34}
        sx={{ px: 2.5, minWidth: 0, fontVariantNumeric: "tabular-nums" }}
      />
      <SegTabs
        size="sm"
        label="AM or PM"
        value={c.pm ? "PM" : "AM"}
        onChange={(v) => set({ pm: v === "PM" })}
        options={[
          { value: "AM", label: "AM" },
          { value: "PM", label: "PM" },
        ]}
        sx={{ "& .MuiButtonBase-root": { px: 2.5, height: 30, fontSize: 13 } }}
      />
    </Box>
  );
}
