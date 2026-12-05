// Stand-in for a screen that isn't built yet: the real title, and one sentence on what will appear.
import { useEffect } from "react";
import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";
import { todayLongIst } from "../lib/dates";

export default function Placeholder({ title, empty, live, child = false }) {
  useEffect(() => {
    document.title = `${title} · Calibo Attendance`;
  }, [title]);

  return (
    <>
      <PageHeader title={title} subline={live ? todayLongIst() : undefined} titleInTopBar={child} />
      <EmptyState>{empty}</EmptyState>
    </>
  );
}
