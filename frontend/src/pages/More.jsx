// Phone only: the screens that don't fit in the four bottom tabs. On desktop the sidebar has them all.
import { useEffect } from "react";
import { Link, Navigate } from "react-router-dom";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { ChevronRight } from "lucide-react";
import PageHeader from "../components/PageHeader";
import { hrefFor, itemsFor } from "../nav";

export default function More({ role }) {
  const t = useTheme();
  const desktop = useMediaQuery(t.breakpoints.up("lg"), { noSsr: true });
  const rest = itemsFor(role).filter((i) => !i.tab);

  useEffect(() => {
    document.title = "More · Calibo Attendance";
  }, []);

  if (desktop) return <Navigate to={hrefFor(role, "")} replace />;

  return (
    <>
      <PageHeader title="More" />
      <List
        disablePadding
        sx={{
          bgcolor: "background.paper",
          border: `1px solid ${t.palette.divider}`,
          borderRadius: `${t.radius.card}px`,
          overflow: "hidden",
        }}
      >
        {rest.map((item, i) => (
          <ListItemButton
            key={item.path}
            component={Link}
            to={hrefFor(role, item.path)}
            divider={i < rest.length - 1}
            sx={{ minHeight: t.layout.rowPhone, px: 4, borderRadius: 0, color: "text.primary" }}
          >
            <ListItemIcon sx={{ color: "text.secondary" }}>
              <item.icon size={t.icon.size} strokeWidth={t.icon.stroke} aria-hidden />
            </ListItemIcon>
            <Typography variant="body1" sx={{ flex: 1 }}>
              {item.label}
            </Typography>
            <ChevronRight size={t.icon.size} strokeWidth={t.icon.stroke} color={t.palette.text.disabled} aria-hidden />
          </ListItemButton>
        ))}
      </List>
    </>
  );
}
