// Admin · Requests. "Which trainer edit requests or password resets are waiting?"
// Waiting first; resolving a password reset shows the temporary password once in a sheet.
import { useEffect, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Check, Copy } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Sheet from "../../components/Sheet";
import Tag, { REQUEST_TONE } from "../../components/Tag";
import { Async, LoadingRows } from "../../components/States";
import { ListCard, Row } from "../../components/ListCard";
import { FilterBar, Segmented } from "../../components/Pickers";
import { useApi } from "../../lib/useApi";
import { api } from "../../lib/api";
import { useAction } from "../../lib/toast";
import { nice, whenIst } from "../../lib/dates";
import { REQUEST_STATUS } from "../../lib/labels";

function RequestSheet({ req, onClose, onDone }) {
  const [note, setNote] = useState("");
  const { busy, run } = useAction();

  useEffect(() => {
    setNote("");
  }, [req?.id]);

  if (!req) return <Sheet open={false} onClose={onClose} title="" />;

  const isReset = req.type === "PASSWORD_RESET";
  const pending = req.status === "PENDING";

  const act = async (action) => {
    const res = await run(
      () => api(`/api/requests/${req.id}/${action}`, { method: "POST", body: { note: note.trim() || null } }),
      action === "resolve" ? (isReset ? "Temporary password issued" : "Request marked done") : "Request dismissed",
    );
    if (res.ok) onDone(res.data);
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={isReset ? "Password reset request" : "Attendance correction request"}
      subline={`Asked ${whenIst(req.created_at)}`}
      actions={
        pending ? (
          <>
            <Button variant="contained" disabled={busy} onClick={() => act("resolve")}>
              {isReset ? "Issue temporary password" : "Mark done"}
            </Button>
            <Button variant="outlined" disabled={busy} onClick={() => act("dismiss")} sx={{ minHeight: 48 }}>
              Dismiss
            </Button>
          </>
        ) : null
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <Box>
          <Tag tone={REQUEST_TONE[req.status]} label={REQUEST_STATUS[req.status]} />
        </Box>
        <Box>
          <Typography variant="body2" color="text.secondary">
            {isReset ? "Account" : "Batch and class day"}
          </Typography>
          <Typography variant="body1" sx={{ mt: 0.5, fontWeight: 500 }}>
            {isReset
              ? req.target_user_name || req.login_tried || "Unknown account"
              : `${req.batch_name || "Batch"} · ${req.target_date ? nice(req.target_date) : ""}`}
          </Typography>
          {req.target_user_email && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {req.target_user_email}
            </Typography>
          )}
          {req.requested_by_name && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Requested by {req.requested_by_name}
            </Typography>
          )}
        </Box>
        {req.note && (
          <Box>
            <Typography variant="body2" color="text.secondary">
              Note
            </Typography>
            <Typography variant="body1" sx={{ mt: 0.5, textWrap: "pretty" }}>
              “{req.note}”
            </Typography>
          </Box>
        )}
        {!isReset && req.batch_id && req.target_date && (
          <Button
            variant="outlined"
            component={RouterLink}
            to={`/admin/attendance?batch=${req.batch_id}&date=${req.target_date}`}
            sx={{ alignSelf: "flex-start" }}
          >
            Open register for {nice(req.target_date)}
          </Button>
        )}
        {pending ? (
          <TextField
            label="Resolution note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            multiline
            minRows={2}
            fullWidth
            slotProps={{ htmlInput: { maxLength: 500 } }}
          />
        ) : (
          req.resolution_note && (
            <Box>
              <Typography variant="body2" color="text.secondary">
                {req.resolved_by_name ? `Note from ${req.resolved_by_name}` : "Resolution note"}
              </Typography>
              <Typography variant="body1" sx={{ mt: 0.5 }}>
                “{req.resolution_note}”
              </Typography>
            </Box>
          )
        )}
      </Box>
    </Sheet>
  );
}

function TempPasswordSheet({ info, onClose }) {
  const [copied, setCopied] = useState(false);
  if (!info) return <Sheet open={false} onClose={onClose} title="" />;
  const copy = async () => {
    await navigator.clipboard.writeText(info.temp_password);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Temporary password issued"
      subline="Shown once. Share it with the user so they can sign in and set a new password."
      actions={
        <Button variant="contained" onClick={onClose}>
          Done
        </Button>
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <Box sx={(t) => ({ p: 4, bgcolor: "sunken", borderRadius: `${t.radius.control}px` })}>
          <Typography variant="body2" color="text.secondary">
            {info.email}
          </Typography>
          <Typography variant="figure" component="p" sx={{ mt: 2, userSelect: "all" }}>
            {info.temp_password}
          </Typography>
        </Box>
        <Button
          variant="outlined"
          onClick={copy}
          startIcon={copied ? <Check size={18} strokeWidth={1.5} aria-hidden /> : <Copy size={18} strokeWidth={1.5} aria-hidden />}
          sx={{ alignSelf: "flex-start" }}
        >
          {copied ? "Copied" : "Copy password"}
        </Button>
      </Box>
    </Sheet>
  );
}

export default function AdminRequests() {
  const [params, setParams] = useSearchParams();
  const view = params.get("view") || "waiting";
  const [open, setOpen] = useState(null);
  const [tempInfo, setTempInfo] = useState(null);
  const state = useApi("/api/requests", { status: view === "waiting" ? "PENDING" : undefined });

  useEffect(() => {
    document.title = "Requests · Calibo Attendance";
  }, []);

  const setView = (v) => setParams(v === "waiting" ? {} : { view: v }, { replace: true });

  return (
    <>
      <PageHeader title="Requests" subline="Trainers' requests to change closed days, and account password resets." />
      <FilterBar>
        <Segmented
          label="Filter requests"
          value={view}
          onChange={setView}
          options={[
            { value: "waiting", label: "Waiting" },
            { value: "all", label: "All" },
          ]}
        />
      </FilterBar>
      <Box sx={{ maxWidth: 840 }}>
        <Async state={state} loading={<LoadingRows rows={4} height={72} />}>
          {(rows) =>
            rows.length ? (
              <ListCard>
                {rows.map((r) => {
                  const isReset = r.type === "PASSWORD_RESET";
                  return (
                    <Row
                      key={r.id}
                      onClick={() => setOpen(r)}
                      chevron
                      primary={
                        isReset
                          ? `Password reset · ${r.target_user_name || r.login_tried || "User"}`
                          : `${r.batch_name || "Batch"} · ${r.target_date ? nice(r.target_date) : ""}`
                      }
                      secondary={
                        <>
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                            {isReset ? r.target_user_email || "No email on file" : `Asked by ${r.requested_by_name}`} · {whenIst(r.created_at)}
                          </Typography>
                          {r.note && (
                            <Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: "60ch" }}>
                              “{r.note}”
                            </Typography>
                          )}
                        </>
                      }
                      end={<Tag tone={REQUEST_TONE[r.status]} label={REQUEST_STATUS[r.status]} />}
                    />
                  );
                })}
              </ListCard>
            ) : (
              <EmptyState>
                {view === "waiting"
                  ? "No requests waiting. Trainer correction requests and password resets appear here."
                  : "No requests yet."}
              </EmptyState>
            )
          }
        </Async>
      </Box>
      <RequestSheet
        req={open}
        onClose={() => setOpen(null)}
        onDone={(res) => {
          const email = open?.target_user_email || open?.login_tried || "";
          setOpen(null);
          if (res?.temp_password) setTempInfo({ email, temp_password: res.temp_password });
          state.reload();
        }}
      />
      <TempPasswordSheet info={tempInfo} onClose={() => setTempInfo(null)} />
    </>
  );
}
