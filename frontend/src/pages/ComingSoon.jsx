import { Hammer } from "lucide-react";
import { EmptyState, PageHeader } from "../components/ui";

/** Placeholder for screens still to build. `spec` = what the screen must do (from the BRD). */
export default function ComingSoon({ title, spec = [] }) {
  return (
    <div>
      <PageHeader eyebrow="Being built" title={title} />
      <div className="card">
        <EmptyState icon={Hammer} title="This screen is on the way">
          It's next on the build list.
        </EmptyState>
        {spec.length > 0 && (
          <ul className="border-t border-line px-6 py-5 space-y-2 text-ink-soft">
            {spec.map((s) => <li key={s}>· {s}</li>)}
          </ul>
        )}
      </div>
    </div>
  );
}
