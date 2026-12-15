// Notifications · every role (V5TNotif). Grouped by day (Today / Yesterday / date), newest first.
// Each row: an ink icon square for the kind, the title (bold while unread), body · time, an orange dot
// when unread. Opening one marks it read and goes to what it's about. "Mark read" clears them all.
// Data: /api/notifications, POST /api/notifications/{id}/read, POST /api/notifications/read-all.
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { Bell, Check, Clock, KeyRound, Leaf, PencilLine } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import { IconSquare, SectionHead } from "../../ui/bits";
import { EmptyState, ErrorState, TableSkeleton } from "../../ui/States";
import { useFrame } from "../../ui/AppFrame";
import { useMode } from "../../ui/useMode";
import { useAction } from "../../lib/toast";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { addDays, dayIst, nice, serverTime, timeIst, todayIso } from "../../lib/dates";
import { touchArea } from "../../theme";

function iconFor(n) {
  if (n.kind === "BATCH_NOT_MARKED") return Clock;
  if (n.kind === "OLD_DAY_MARK_RESOLVED") return Check;
  if (n.kind === "OLD_DAY_MARK_REQUESTED") return PencilLine;
  if (n.kind === "PASSWORD_RESET_REQUESTED") return KeyRound;
  if (n.kind.startsWith("LEAVE") || n.link?.includes("/leaves")) return Leaf;
  return Bell;
}

function Row({ n, onOpen }) {
  const at = serverTime(n.created_at);
  const today = dayIst(n.created_at) === todayIso();
  const when = today ? timeIst(at) : `${nice(dayIst(n.created_at))} · ${timeIst(at)}`;
  return (
    <Box component="li" sx={(t) => ({ borderBottom: `1px solid ${t.colors.line2}` })}>
      <ButtonBase
        onClick={() => onOpen(n)}
        sx={(t) => ({ width: "100%", display: "flex", alignItems: "center", gap: 3.5, py: 2.75, textAlign: "left", borderRadius: "12px", "&:focus-visible": { outline: `2px solid ${t.colors.ink}`, outlineOffset: 2 } })}
      >
        <IconSquare icon={iconFor(n)} size={38} tone="ink" />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontSize: 15, fontWeight: n.is_read ? 500 : 700, overflowWrap: "anywhere" }}>{n.title}</Typography>
          {n.body && (
            <Typography variant="body2" component="p" sx={{ fontSize: 14, color: "muted2", mt: 0.25, overflowWrap: "anywhere" }}>
              {n.body}
            </Typography>
          )}
          <Typography variant="caption" component="p" sx={{ mt: 0.25 }}>
            {when}
          </Typography>
        </Box>
        {!n.is_read && <Box component="span" role="img" aria-label="Unread" sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "warnBorder", flex: "none" }} />}
      </ButtonBase>
    </Box>
  );
}

export default function Notifications() {
  const { role } = useFrame();
  const state = useApi("/api/notifications");
  const navigate = useNavigate();
  const { busy, run } = useAction();

  const open = async (n) => {
    if (!n.is_read) await api(`/api/notifications/${n.id}/read`, { method: "POST", quiet: true }).catch(() => {});
    // Links point at a role's screens ("/leaves/12" is relative to the role); follow only this role's.
    const to = n.link && !/^\/(admin|trainer|learner)(\/|$|\?)/.test(n.link) ? `/${role}${n.link}` : n.link;
    if (to?.startsWith(`/${role}`)) navigate(to);
    else state.reload();
  };
  const readAll = async () => {
    await run(() => api("/api/notifications/read-all", { method: "POST" }), "All marked as read");
    state.reload();
  };

  const groups = useMemo(() => {
    const out = [];
    const yesterday = addDays(todayIso(), -1);
    for (const n of state.data || []) {
      const d = dayIst(n.created_at);
      const label = d === todayIso() ? "Today" : d === yesterday ? "Yesterday" : nice(d, { weekday: "long", day: "numeric", month: "short" });
      if (out.at(-1)?.label !== label) out.push({ label, items: [] });
      out.at(-1).items.push(n);
    }
    return out;
  }, [state.data]);
  const unread = (state.data || []).filter((n) => !n.is_read).length;
  // Phone: the header row has no room for it beside bell + avatar, so it sits by the first group's title.
  const phone = useMode() === "phone";

  const markRead =
    unread > 0 ? (
      <ButtonBase onClick={readAll} disabled={busy} sx={{ ...touchArea, fontSize: 13, fontWeight: 500, color: "muted", px: 1.5, height: 36, borderRadius: 999, "&:hover": { color: "ink" } }}>
        Mark read
      </ButtonBase>
    ) : null;

  let body;
  if (state.error) body = <ErrorState error={state.error} onRetry={state.reload} />;
  else if (!state.data) body = <TableSkeleton rows={5} />;
  else if (!state.data.length) body = <EmptyState title="Nothing yet">Leave decisions, reminders and requests show here as they happen.</EmptyState>;
  else
    body = groups.map((g, i) => (
      <Box component="section" key={g.label} aria-label={g.label} sx={{ mb: 5 }}>
        <SectionHead title={g.label} as="h2" sx={{ mb: 0.5 }}>
          {phone && i === 0 ? markRead : null}
        </SectionHead>
        <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
          {g.items.map((n) => (
            <Row key={n.id} n={n} onOpen={open} />
          ))}
        </Box>
      </Box>
    ));

  return (
    <>
      <PageHeader title="Notifications" action={phone ? null : markRead} />
      <Box sx={{ maxWidth: 840 }}>{body}</Box>
    </>
  );
}
