// Admin · Requests. "Which trainer edit requests or password resets are waiting?"
// Waiting first; resolving a password reset shows the temporary password once in a sheet.
import { useEffect, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import EmptyState from "../../components/EmptyState";
import Sheet from "../../components/Sheet";
import Tag, { REQUEST_TONE } from "../../components/Tag";
import { Async, LoadingRows } from "../../components/States";
import DataTable, { CellStack } from "../../components/DataTable";
import TempPasswordSheet from "../../components/TempPasswordSheet";
import { BatchLabel } from "../../components/Chips";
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
      title={isReset ? "Password reset" : "Change a closed class day"}
      subline={`Asked ${whenIst(req.created_at)}`}
      actions={
        pending ? (
          <>
            <Button variant="contained" disabled={busy} onClick={() => act("resolve")}>
              {isReset ? "Issue temporary password" : "Mark done"}
            </Button>
            <Button variant="outlined" disabled={busy} onClick={() => act("dismiss")}>
              Dismiss
            </Button>
          </>
        ) : null
      }
    >
      <Box sx={{ display: "flex", flexDirection: "column", gap: 5 }}>
        {!pending && (
          <Box>
            <Tag tone={REQUEST_TONE[req.status]} label={REQUEST_STATUS[req.status]} />
          </Box>
        )}
        <Box>
          <Typography variant="body2" color="text.secondary">
            {isReset ? "Account" : "Batch and class day"}
          </Typography>
          <Typography variant="body1" sx={{ mt: 0.5, fontWeight: 500 }}>
            {isReset ? (
              req.target_user_name || req.login_tried || "An account we couldn't match"
            ) : (
              <>
                <BatchLabel batchId={req.batch_id} name={req.batch_name || "Batch"} />
                {req.target_date ? ` · ${nice(req.target_date)}` : ""}
              </>
            )}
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
            label={isReset ? "Note (optional)" : "Note to the trainer (optional)"}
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

export default function AdminRequests() {
  const [params, setParams] = useSearchParams();
  const view = params.get("view") || "waiting";
  const [openId, setOpenId] = useState(null);
  const [tempInfo, setTempInfo] = useState(null);
  const state = useApi("/api/requests", { status: view === "waiting" ? "PENDING" : undefined });

  useEffect(() => {
    document.title = "Requests · Calibo Attendance";
  }, []);

  const setView = (v) => setParams(v === "waiting" ? {} : { view: v }, { replace: true });
  const rows = state.data || [];
  const open = rows.find((r) => r.id === openId) || null;
  const waiting = view === "waiting" ? rows.length : rows.filter((r) => r.status === "PENDING").length;
  const title =
    !state.data || view !== "waiting" ? "Requests" : waiting ? `${waiting} ${waiting === 1 ? "request needs" : "requests need"} you.` : "No requests waiting.";

  const what = (r) =>
    r.type === "PASSWORD_RESET" ? (
      <CellStack primary={`Password reset · ${r.target_user_name || r.login_tried || "Unknown account"}`} secondary={r.target_user_email || "No email on file"} />
    ) : (
      <CellStack
        primary={
          <>
            <BatchLabel batchId={r.batch_id} name={r.batch_name || "Batch"} />
            {r.target_date ? ` · ${nice(r.target_date)}` : ""}
          </>
        }
        secondary={r.note ? `“${r.note}”` : undefined}
      />
    );

  return (
    <>
      <PageHeader title={title} subline="Trainers asking to change a closed class day, and password resets" />
      <FilterBar>
        <Segmented
          label="Show"
          value={view}
          onChange={setView}
          options={[
            { value: "waiting", label: "Waiting" },
            { value: "all", label: "All" },
          ]}
        />
      </FilterBar>
      <Async state={state} loading={<LoadingRows rows={4} height={64} label="Loading requests" />}>
        {() =>
          rows.length ? (
            <DataTable
              label="Requests"
              rows={rows}
              rowKey={(r) => r.id}
              onRowClick={(r) => setOpenId(r.id)}
              columns={[
                { key: "what", label: "Request", render: what },
                { key: "who", label: "Asked by", render: (r) => r.requested_by_name || (r.type === "PASSWORD_RESET" ? "Sign-in screen" : "–") },
                { key: "when", label: "Asked", nowrap: true, render: (r) => whenIst(r.created_at) },
                ...(view === "all" ? [{ key: "status", label: "Status", render: (r) => <Tag tone={REQUEST_TONE[r.status]} label={REQUEST_STATUS[r.status]} /> }] : []),
              ]}
              card={(r) => {
                const isReset = r.type === "PASSWORD_RESET";
                return {
                  primary: isReset ? (
                    `Password reset · ${r.target_user_name || r.login_tried || "Unknown account"}`
                  ) : (
                    <Typography variant="body1" sx={{ fontWeight: 500 }}>
                      <BatchLabel batchId={r.batch_id} name={r.batch_name || "Batch"} />
                      {r.target_date ? ` · ${nice(r.target_date)}` : ""}
                    </Typography>
                  ),
                  secondary: (
                    <>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {isReset ? r.target_user_email || "No email on file" : `Asked by ${r.requested_by_name}`} · {whenIst(r.created_at)}
                      </Typography>
                      {r.note && (
                        <Typography variant="body2" color="text.secondary" noWrap>
                          “{r.note}”
                        </Typography>
                      )}
                    </>
                  ),
                  end: view === "all" && r.status !== "PENDING" ? <Tag tone={REQUEST_TONE[r.status]} label={REQUEST_STATUS[r.status]} /> : undefined,
                };
              }}
            />
          ) : view === "waiting" ? (
            <EmptyState action={{ label: "See past requests", onClick: () => setView("all") }}>
              When a trainer asks to change a closed class day, or someone can't sign in, it will appear here.
            </EmptyState>
          ) : (
            <EmptyState>Requests from trainers and password resets will appear here.</EmptyState>
          )
        }
      </Async>
      {open && (
        <RequestSheet
          req={open}
          onClose={() => setOpenId(null)}
          onDone={(res) => {
            setOpenId(null);
            if (res?.temp_password) {
              setTempInfo({ full_name: open.target_user_name || open.login_tried || "", email: open.target_user_email || "", temp_password: res.temp_password });
            }
            state.reload();
          }}
        />
      )}
      <TempPasswordSheet info={tempInfo} onClose={() => setTempInfo(null)} />
    </>
  );
}
