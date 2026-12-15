// An old link or a typo: say so, and offer the way home.
import PageHeader from "../ui/PageHeader";
import { EmptyState } from "../ui/States";
import { hrefFor, itemsFor } from "../nav";
import { AuthFrame, GoButton } from "../ui/Auth";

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

/** Signed out: the same message on the sign-in look, with the way to sign in. */
export function PublicNotFound() {
  return (
    <AuthFrame headline={"Page not\nfound"} title="Page not found" sub="The link may be old or mistyped.">
      <GoButton to="/login">Go to sign in</GoButton>
    </AuthFrame>
  );
}
