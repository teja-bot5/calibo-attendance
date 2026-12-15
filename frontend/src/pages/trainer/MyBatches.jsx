// Trainer · Batches (V5TBatch). "How is this batch doing this month, and who is in it?"
// /trainer/batches lists the trainer's batches (a single batch opens straight away);
// /trainer/batches/{id} is one batch: this month's % on mint, class details, and each learner's %.
// Data: /api/batches, /api/batches/{id}, /api/reports/monthly?batch_id (percentages from attendance_calc).
import { useMemo, useState } from "react";
import { Link as RouterLink, useNavigate, useParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import { Mail, MoreVertical, Phone, Users } from "lucide-react";
import PageHeader from "../../ui/PageHeader";
import DataTable from "../../ui/DataTable";
import PhaseMark from "../../ui/PhaseMark";
import { CircleButton, DropdownPill, Icon, Pill, SectionHead, StatusText, Tag } from "../../ui/bits";
import { EmptyState, ErrorState, HeroSkeleton, TableSkeleton } from "../../ui/States";
import { useMode } from "../../ui/useMode";
import { useApi } from "../../lib/useApi";
import { clockLabel, monthLabel, nice, thisMonth, weekdaysLabel } from "../../lib/dates";
import { pct } from "../../lib/labels";

const STATUS = { COMPLETED: "Completed", INACTIVE: "Inactive" };
const when = (b) => [weekdaysLabel(b.weekdays_today), clockLabel(b.class_start_time)].filter(Boolean).join(" ");

function BatchList({ rows }) {
  const navigate = useNavigate();
  const phone = useMode() === "phone";
  return (
    <>
      <PageHeader title="Batches" />
      <DataTable
        label="Your batches"
        rows={rows}
        onRowClick={(b) => navigate(`/trainer/batches/${b.id}`)}
        lead={(b) => ({ icon: Users, tone: "stone", title: b.name, sub: phone ? b.code : `${b.code} · ${b.course_name}` })}
        leadLabel="Batch"
        trail="learners"
        columns={[
          { key: "days", label: "Class days", width: "1.2fr", render: (b) => when(b) || "No class days" },
          { key: "trainers", label: "Trainers", width: "1.3fr", hide: "hybrid", render: (b) => b.trainers.map((t) => t.full_name).join(", ") || "—" },
          { key: "learners", label: "Learners", width: "0.6fr", render: (b) => `${b.learner_count} learners` },
          { key: "status", label: "", width: "0.6fr", align: "right", render: (b) => (STATUS[b.status] ? <Tag>{STATUS[b.status]}</Tag> : null) },
        ]}
      />
    </>
  );
}

function BatchMenu({ id }) {
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState(null);
  const go = (to) => {
    setAnchor(null);
    navigate(to);
  };
  return (
    <>
      <CircleButton icon={MoreVertical} label="Batch actions" onClick={(e) => setAnchor(e.currentTarget)} aria-haspopup="menu" />
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        <MenuItem onClick={() => go(`/trainer/roll-call/${id}`)}>Take roll call</MenuItem>
        <MenuItem onClick={() => go(`/trainer/history?batch=${id}`)}>History</MenuItem>
        <MenuItem onClick={() => go(`/trainer/reports?batch=${id}`)}>Reports</MenuItem>
      </Menu>
    </>
  );
}

function MonthHero({ batch, total, learners }) {
  return (
    <Box sx={(t) => ({ bgcolor: "mint", borderRadius: `${t.radii.card}px`, p: { xs: "18px 18px", lg: "24px 24px" }, display: "flex", alignItems: "center", gap: 3 })}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ color: "ink2" }}>
          {monthLabel(thisMonth()).split(" ")[0]} so far
        </Typography>
        <Typography sx={{ fontSize: { xs: 34, lg: 44 }, fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.02em", my: 0.5 }}>{pct(total?.percentage)}</Typography>
        <Typography variant="caption" component="p" sx={{ color: "ink2" }}>
          {[`${learners} learners`, when(batch)].filter(Boolean).join(" · ")}
        </Typography>
      </Box>
      <Box sx={{ width: 44, height: 44, borderRadius: "12px", bgcolor: "paper", display: "grid", placeItems: "center", flex: "none" }}>
        <PhaseMark kind="present" />
      </Box>
    </Box>
  );
}

function Facts({ b }) {
  const rows = [
    ["Class days", weekdaysLabel(b.weekdays_today) || "No class days set"],
    ["Class starts", clockLabel(b.class_start_time)],
    ["Runs", `${nice(b.start_date, { day: "numeric", month: "short", year: "numeric" })} – ${nice(b.end_date, { day: "numeric", month: "short", year: "numeric" })}`],
    ["Trainers", b.trainers.map((t) => t.full_name).join(", ") || "No trainer yet"],
    ["Course", b.course_name],
  ];
  return (
    <Box component="dl" sx={(t) => ({ m: 0, border: `1px solid ${t.colors.line}`, borderRadius: `${t.radii.card}px`, p: 5, display: "grid", gap: 3 })}>
      {rows.map(([k, v]) => (
        <Box key={k} sx={{ display: "flex", justifyContent: "space-between", gap: 4 }}>
          <Typography component="dt" variant="body2">
            {k}
          </Typography>
          <Typography component="dd" sx={{ m: 0, fontSize: 14, fontWeight: 500, textAlign: "right", overflowWrap: "anywhere" }}>
            {v}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

const SORTS = [
  { value: "az", label: "A–Z" },
  { value: "low", label: "Lowest first" },
  { value: "high", label: "Highest first" },
];

/** Email and mobile as links: tap to mail or call. */
function Contact({ p, sx }) {
  if (!p) return null;
  const link = { color: "ink", textDecoration: "none", fontSize: 13, display: "inline-flex", alignItems: "center", gap: 1, minHeight: 32, "&:hover": { textDecoration: "underline" }, "@media (pointer: coarse)": { minHeight: 44 } };
  return (
    <Box sx={[{ display: "flex", flexDirection: "column", minWidth: 0, "@container (max-width: 599px)": { flexDirection: "row", gap: 4, flexWrap: "wrap" } }, ...(Array.isArray(sx) ? sx : [sx])]} onClick={(e) => e.stopPropagation()}>
      <Box component="a" href={`mailto:${p.email}`} title={p.email} sx={{ ...link, minWidth: 0 }}>
        <Icon as={Mail} size={14} />
        <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.email}</Box>
      </Box>
      {p.mobile && (
        <Box component="a" href={`tel:${p.mobile}`} sx={link}>
          <Icon as={Phone} size={14} />
          {p.mobile}
        </Box>
      )}
    </Box>
  );
}

function BatchDetail({ id, back }) {
  const mode = useMode();
  const batch = useApi(`/api/batches/${id}`);
  const report = useApi("/api/reports/monthly", { batch_id: id, month: thisMonth() });
  // BRD 4.3: each learner's email and mobile (tap to mail or call).
  const people = useApi("/api/learners", { batch_id: id });
  const contact = useMemo(() => Object.fromEntries((people.data || []).map((p) => [p.learner_id, p])), [people.data]);
  const [sort, setSort] = useState("az");
  const [q, setQ] = useState("");
  const b = batch.data;

  const rows = useMemo(() => {
    const list = (report.data?.learners || []).filter((l) => !q || l.full_name.toLowerCase().includes(q.toLowerCase()) || l.learner_code.toLowerCase().includes(q.toLowerCase()));
    const p = (l) => l.summary.percentage ?? -1;
    if (sort === "low") return [...list].sort((a, z) => p(a) - p(z) || a.full_name.localeCompare(z.full_name));
    if (sort === "high") return [...list].sort((a, z) => p(z) - p(a) || a.full_name.localeCompare(z.full_name));
    return [...list].sort((a, z) => a.full_name.localeCompare(z.full_name));
  }, [report.data, sort, q]);

  const header = (
    <PageHeader
      title={b?.name || "Batch"}
      back={back}
      action={mode === "phone" ? <BatchMenu id={id} /> : <Pill dark component={RouterLink} to={`/trainer/roll-call/${id}`}>Take roll call</Pill>}
      search={mode === "phone" ? undefined : { value: q, onChange: setQ, placeholder: "Search learner", label: "Search learners" }}
    />
  );
  if (batch.error) return <>{header}<ErrorState error={batch.error} onRetry={batch.reload} /></>;

  const active = report.data ? report.data.learners.filter((l) => l.is_active).length : b?.learner_count;
  const hero = b && report.data ? <MonthHero batch={b} total={report.data.totals} learners={active} /> : <HeroSkeleton height={130} />;

  const table = report.error ? (
    <ErrorState error={report.error} onRetry={report.reload} />
  ) : !report.data ? (
    <TableSkeleton rows={6} />
  ) : !rows.length ? (
    <EmptyState title={q ? "No match" : "No learners yet"}>{q ? `No learner matches “${q}”.` : "The admin adds learners here."}</EmptyState>
  ) : (
    <DataTable
      label="Learners"
      rows={rows}
      rowKey={(l) => l.learner_id}
      lead={(l) => ({ name: l.full_name, title: l.full_name, sub: mode === "phone" ? undefined : l.learner_code, muted: !l.is_active })}
      leadLabel="Learner"
      leadWidth="2fr"
      trail="pct"
      phoneExtra={(l) => <Contact p={contact[l.learner_id]} sx={{ pl: "46px", mt: 0.5 }} />}
      columns={[
        { key: "contact", label: "Contact", width: "1.7fr", render: (l) => <Contact p={contact[l.learner_id]} /> },
        { key: "present", label: "Present", width: "0.6fr", hide: "hybrid", render: (l) => l.summary.present },
        { key: "late", label: "Late", width: "0.5fr", hide: "hybrid", render: (l) => l.summary.late },
        { key: "absent", label: "Absent", width: "0.6fr", hide: "hybrid", render: (l) => l.summary.absent },
        { key: "leave", label: "On leave", width: "0.6fr", hide: "hybrid", render: (l) => l.summary.on_leave },
        {
          key: "pct",
          label: "This month",
          width: "0.8fr",
          align: "right",
          render: (l) =>
            l.is_active ? (
              <Typography component="span" sx={{ fontWeight: 700, fontSize: 15 }}>
                {pct(l.summary.percentage)}
              </Typography>
            ) : (
              <StatusText tone="away">Inactive</StatusText>
            ),
        },
      ]}
    />
  );

  const learnersHead = (
    <SectionHead title="Learners" id="ln-h">
      <DropdownPill label="Sort" value={sort} onChange={setSort} options={SORTS} />
    </SectionHead>
  );

  if (mode !== "desk")
    return (
      <>
        {header}
        {hero}
        <Box component="section" aria-labelledby="ln-h" sx={{ mt: 6 }}>
          {learnersHead}
          {table}
        </Box>
      </>
    );

  return (
    <>
      {header}
      <Box sx={{ display: "grid", gap: 7, gridTemplateColumns: "minmax(0, 1fr)", "@container (min-width: 900px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(300px, 0.42fr)", alignItems: "start" } }}>
        <Box component="section" aria-labelledby="ln-h" sx={{ minWidth: 0, order: { xs: 2 }, "@container (min-width: 900px)": { order: 0 } }}>
          {learnersHead}
          {table}
        </Box>
        <Box sx={{ display: "grid", gap: 4, minWidth: 0 }}>
          {hero}
          {b && <Facts b={b} />}
        </Box>
      </Box>
    </>
  );
}

export default function MyBatches() {
  const id = Number(useParams()["*"]) || null;
  const list = useApi("/api/batches");
  if (id) return <BatchDetail key={id} id={id} back={list.data?.length === 1 ? "/trainer" : "/trainer/batches"} />;
  if (list.error) return <><PageHeader title="Batches" /><ErrorState error={list.error} onRetry={list.reload} /></>;
  if (!list.data) return <><PageHeader title="Batches" /><TableSkeleton rows={3} /></>;
  if (!list.data.length)
    return (
      <>
        <PageHeader title="Batches" />
        <EmptyState title="No batches yet">The admin assigns your batches.</EmptyState>
      </>
    );
  if (list.data.length === 1) return <BatchDetail id={list.data[0].id} back="/trainer" />;
  return <BatchList rows={list.data} />;
}
