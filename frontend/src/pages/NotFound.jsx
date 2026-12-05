// An old link or a typo: say so, and offer the way home.
import { useEffect } from "react";
import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";
import { hrefFor, itemsFor } from "../nav";

export default function NotFound({ role }) {
  const home = itemsFor(role)[0];
  useEffect(() => {
    document.title = "Page not found · Calibo Attendance";
  }, []);
  return (
    <>
      <PageHeader title="Page not found" />
      <EmptyState action={{ label: `Go to ${home.label}`, component: Link, to: hrefFor(role, home.path) }}>
        This page doesn't exist. The link may be old or mistyped.
      </EmptyState>
    </>
  );
}
