// Learner · Profile. "Are my details right?" Read-only; the admin changes details.
import { useEffect } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import PageHeader from "../../components/PageHeader";
import { Async, LoadingRows } from "../../components/States";
import { GroupTitle, ListCard, Row } from "../../components/ListCard";
import { BatchLabel } from "../../components/Chips";
import { useApi } from "../../lib/useApi";
import { useAuth } from "../../lib/auth";
import { nice } from "../../lib/dates";

const long = { day: "numeric", month: "short", year: "numeric" };

export default function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const state = useApi(`/api/learners/${user.learner_id}`);
  useEffect(() => {
    document.title = "Profile · Calibo Attendance";
  }, []);

  return (
    <>
      <PageHeader title={user.full_name} subline={user.email} />
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" }, columnGap: 10, rowGap: 8, alignItems: "start" }}>
        <Async state={state} loading={<LoadingRows rows={4} />}>
          {(p) => (
            <>
              <Box>
              <GroupTitle sx={{ mt: 0 }}>Details</GroupTitle>
              <ListCard>
                <Row primary="Learner ID" end={<Typography variant="body1">{p.learner_code}</Typography>} />
                <Row primary="Username" end={<Typography variant="body1">{user.username || "–"}</Typography>} />
                <Row primary="Mobile" end={<Typography variant="body1">{p.mobile || "–"}</Typography>} />
                <Row primary="Joined" end={<Typography variant="body1">{nice(p.joining_date, long)}</Typography>} />
              </ListCard>
              </Box>
              <Box>
                <GroupTitle sx={{ mt: 0 }} count={p.history.length > 1 ? p.history.length : undefined}>
                  Batch
                </GroupTitle>
                <ListCard>
                  {p.history.map((h) => (
                    <Row
                      key={`${h.batch_id}-${h.start_date}`}
                      primary={
                        <Typography variant="body1" sx={{ fontWeight: 500 }}>
                          <BatchLabel batchId={h.batch_id} name={h.batch_name} />
                        </Typography>
                      }
                      secondary={h.end_date ? `${nice(h.start_date, long)} – ${nice(h.end_date, long)}` : `Since ${nice(h.start_date, long)}`}
                    />
                  ))}
                </ListCard>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
                  Something wrong? The academy admin can correct it.
                </Typography>
              </Box>
            </>
          )}
        </Async>
        <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", gridColumn: "1 / -1" }}>
          <Button variant="outlined" component={RouterLink} to="/account/password">
            Change password
          </Button>
          <Button
            variant="text"
            onClick={() => {
              logout();
              navigate("/login", { replace: true });
            }}
          >
            Sign out
          </Button>
        </Box>
      </Box>
    </>
  );
}
