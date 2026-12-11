// Notifications · every role. Newest first; unread rows carry a small accent dot.
// Opening one marks it read and goes to what it's about.
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import { Async, LoadingRows } from "../../components/States";
import { GroupTitle, ListCard, Row } from "../../components/ListCard";
import { useAction } from "../../lib/toast";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { timeAgo } from "../../lib/dates";

export default function Notifications({ role }) {
  const state = useApi("/api/notifications");
  const navigate = useNavigate();
  useEffect(() => {
    document.title = "Notifications · Calibo Attendance";
  }, []);

  const open = async (n) => {
    if (!n.is_read) await api(`/api/notifications/${n.id}/read`, { method: "POST", quiet: true }).catch(() => {});
    // Links point at a role's screens; keep only ones inside this role's app.
    if (n.link?.startsWith(`/${role}`)) navigate(n.link.replace(/\/leaves\/\d+$/, "/leaves"));
    else state.reload();
  };
  const { busy, run } = useAction();
  const readAll = async () => {
    await run(() => api("/api/notifications/read-all", { method: "POST" }), "All marked as read");
    state.reload();
  };
  const unread = (state.data || []).filter((n) => !n.is_read).length;

  return (
    <>
      <PageHeader
        title="Notifications"
        titleInTopBar
        subline={state.data ? (unread ? `${unread} unread` : "You're all caught up") : undefined}
        actions={
          unread > 0 ? (
            <Button variant="outlined" onClick={readAll} disabled={busy}>
              Mark all as read
            </Button>
          ) : null
        }
      />
      <Box sx={{ maxWidth: 840 }}>
        <Async state={state} loading={<LoadingRows rows={4} height={72} />}>
          {(rows) => {
            if (!rows.length) {
              return <EmptyState>Leave decisions, reminders and requests will appear here as they happen.</EmptyState>;
            }
            const fresh = rows.filter((n) => !n.is_read);
            const earlier = rows.filter((n) => n.is_read);
            const list = (items) => (
              <ListCard>
                {items.map((n) => (
                  <Row
                    key={n.id}
                    onClick={() => open(n)}
                    chevron={Boolean(n.link)}
                    primary={
                      <Box sx={{ display: "flex", alignItems: "center", gap: 2, minWidth: 0 }}>
                        {!n.is_read && (
                          <Box component="span" aria-label="Unread" role="img" sx={(t) => ({ width: 8, height: 8, borderRadius: "50%", bgcolor: t.tokens.accent, flexShrink: 0 })} />
                        )}
                        <Typography variant="body1" sx={{ fontWeight: n.is_read ? 400 : 500, minWidth: 0, overflowWrap: "anywhere" }}>
                          {n.title}
                        </Typography>
                      </Box>
                    }
                    secondary={`${n.body} · ${timeAgo(/[zZ]|[+-]\d\d:?\d\d$/.test(n.created_at) ? n.created_at : `${n.created_at}Z`)}`}
                  />
                ))}
              </ListCard>
            );
            return (
              <>
                {fresh.length > 0 && (
                  <>
                    <GroupTitle count={fresh.length} countTone="accent" countUnit="unread">
                      New
                    </GroupTitle>
                    {list(fresh)}
                  </>
                )}
                {earlier.length > 0 && (
                  <>
                    <GroupTitle count={earlier.length} countUnit="read">
                      Earlier
                    </GroupTitle>
                    {list(earlier)}
                  </>
                )}
              </>
            );
          }}
        </Async>
      </Box>
    </>
  );
}
