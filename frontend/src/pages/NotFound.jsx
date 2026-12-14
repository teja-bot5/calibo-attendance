// An old link or a typo: say so, and offer the way home.
import PageHeader from "../ui/PageHeader";
import { EmptyState } from "../ui/States";
import { hrefFor, itemsFor } from "../nav";

export default function NotFound({ role }) {
  const home = itemsFor(role)[0];
  return (
    <>
      <PageHeader title="Page not found" />
      <EmptyState title="This page doesn't exist" action={{ label: `Go to ${home.label}`, to: hrefFor(role, home.path) }}>
        The link may be old or mistyped.
      </EmptyState>
    </>
  );
}
