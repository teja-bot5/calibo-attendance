// Admin · Requests: trainers asking to change a closed class day, and password resets.
// Waiting first; resolving a password reset shows the temporary password once.
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import PageHeader from "../../ui/PageHeader";
import DataTable from "../../ui/DataTable";
import { SegTabs } from "../../ui/Controls";
import { StatusText, Tag } from "../../ui/bits";
import { EmptyState, ErrorState } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { whenIst } from "../../lib/dates";
import RequestSheet, { REQ_KIND, REQ_STATUS, reqSub, reqTitle } from "./_parts/RequestSheet";
import TempPassword from "./_parts/TempPassword";

export default function AdminRequests() {
  const mode = useMode();
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "all" ? "all" : "waiting";
  const [openId, setOpenId] = useState(null);
  const [temp, setTemp] = useState(null);
  const [q, setQ] = useState("");
  const state = useApi("/api/requests", { status: view === "waiting" ? "PENDING" : undefined });
  const needle = q.trim().toLowerCase();
  const rows = (state.data || []).filter((r) => !needle || `${reqTitle(r)} ${reqSub(r)}`.toLowerCase().includes(needle));
  const open = (state.data || []).find((r) => r.id === openId) || null;

  return (
    <>
      <PageHeader title="Requests" search={{ value: q, onChange: setQ, placeholder: "Name, batch or note", label: "Search requests" }} />
      <SegTabs
        label="Show"
        chips
        value={view}
        onChange={(v) => setParams(v === "waiting" ? {} : { view: v }, { replace: true })}
        options={[
          { value: "waiting", label: `Waiting${view === "waiting" && state.data ? ` · ${state.data.length}` : ""}` },
          { value: "all", label: "All" },
        ]}
        sx={{ mb: 4 }}
      />
      {state.error ? (
        <ErrorState error={state.error} onRetry={state.reload} />
      ) : state.data && !rows.length ? (
        <EmptyState title={view === "waiting" ? "Nothing waiting" : "No requests yet"} action={view === "waiting" && !needle ? { label: "See past requests", onClick: () => setParams({ view: "all" }, { replace: true }) } : undefined}>
          {needle ? `No request matches “${q}”.` : "When a trainer asks to change a closed class day, or someone can't reach their email, it shows here."}
        </EmptyState>
      ) : (
        <DataTable
          label="Requests"
          loading={!state.data}
          rows={rows}
          rowKey={(r) => r.id}
          onRowClick={(r) => setOpenId(r.id)}
          lead={(r) => ({ title: reqTitle(r), sub: reqSub(r) })}
          leadLabel="Request"
          leadWidth="2fr"
          trail={mode === "phone" ? "kind" : undefined}
          phoneExtra={(r) => (
            <Box sx={{ pt: 1, fontSize: 12, color: "muted" }}>
              {whenIst(r.created_at)}
              {r.status !== "PENDING" ? ` · ${REQ_STATUS[r.status].word}` : ""}
            </Box>
          )}
          columns={[
            { key: "kind", label: "Type", width: "0.8fr", render: (r) => <Tag tone={REQ_KIND[r.type]?.tone || "stone"}>{REQ_KIND[r.type]?.word || "Request"}</Tag> },
            { key: "when", label: "Asked", width: "0.8fr", render: (r) => <Box component="span" sx={{ fontSize: 13, color: "muted", whiteSpace: "nowrap" }}>{whenIst(r.created_at)}</Box> },
            { key: "status", label: "Status", width: "0.6fr", render: (r) => <StatusText tone={REQ_STATUS[r.status].tone}>{REQ_STATUS[r.status].word}</StatusText> },
          ]}
        />
      )}
      <RequestSheet
        req={open}
        onClose={() => setOpenId(null)}
        onDone={(res) => {
          const r = open;
          setOpenId(null);
          if (res?.temp_password) setTemp([{ full_name: r.target_user_name || r.login_tried || "", email: r.target_user_email || "", temp_password: res.temp_password }]);
          state.reload();
        }}
      />
      {temp && <TempPassword people={temp} title="Temporary password" onClose={() => setTemp(null)} />}
    </>
  );
}
