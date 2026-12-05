// Dev-only sheet of the base components (route /dev/kit). Sample values are illustrative, not data.
import { useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import EmptyState from "../components/EmptyState";
import KpiStrip from "../components/KpiStrip";
import PageHeader from "../components/PageHeader";
import PenTick from "../components/PenTick";
import StatusChip from "../components/StatusChip";

function Section({ title, children }) {
  return (
    <Box component="section" sx={{ mt: 10 }}>
      <Typography variant="h2" sx={{ mb: 4 }}>{title}</Typography>
      {children}
    </Box>
  );
}

export default function Kit() {
  const [tab, setTab] = useState(0);
  const [drawKey, setDrawKey] = useState(0);
  return (
    <Box sx={{ maxWidth: 1200, px: { xs: 4, lg: 8 }, py: { xs: 6, lg: 10 } }}>
      <PageHeader title="Component sheet" subline="Sample values for checking the base components" />

      <Section title="Pen tick">
        <Box sx={{ display: "flex", alignItems: "center", gap: 6 }}>
          <PenTick size={64} key={drawKey} draw={drawKey > 0} />
          <PenTick size={32} />
          <PenTick size={18} />
          <PenTick size={12} strokeWidth={1.75} />
          <Button variant="outlined" size="small" onClick={() => setDrawKey((k) => k + 1)}>Draw again</Button>
        </Box>
      </Section>

      <Section title="Status chips">
        <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
          <StatusChip status="present" showLabel />
          <StatusChip status="late" />
          <StatusChip status="absent" />
          <StatusChip status="leave" />
          <StatusChip status="ON_LEAVE" size="small" />
        </Box>
      </Section>

      <Section title="KPI strip">
        <KpiStrip
          items={[
            { label: "Attendance this month", value: "91.4", unit: "%" },
            { label: "Batches not marked yet", value: 2, note: "of 6 today" },
            { label: "Leaves waiting", value: 3 },
            { label: "Edit requests", value: 0 },
          ]}
        />
        <KpiStrip
          sx={{ mt: 4 }}
          items={[
            { label: "Present", value: 31 },
            { label: "On leave", value: 2 },
            { label: "Absent", value: 1 },
          ]}
        />
      </Section>

      <Section title="Empty state">
        <EmptyState action={{ label: "Apply for leave", onClick: () => {} }}>
          Your leave requests will appear here.
        </EmptyState>
      </Section>

      <Section title="Buttons and tabs">
        <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 3 }}>
          <Button variant="contained" size="large">Submit roll call</Button>
          <Button variant="outlined">Export CSV</Button>
          <Button>Cancel</Button>
          <Button variant="contained" size="large" disabled>Submitted</Button>
        </Box>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mt: 6 }}>
          <Tab label="By day" />
          <Tab label="By learner" />
          <Tab label="By month" />
          <Tab label="Audit log" />
        </Tabs>
      </Section>
    </Box>
  );
}
