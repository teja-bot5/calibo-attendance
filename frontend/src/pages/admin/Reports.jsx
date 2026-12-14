// Admin · Reports (V5AReports). The shared v5 Reports page (Daily / Monthly / Learner / Batch-wise,
// CSV + Excel), opened on Batch-wise for the admin: "how is every batch doing this month".
// The tabs keep the choice in ?mode=, so only a visit without one starts on Batch-wise.
import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import Reports from "../shared/Reports";

export default function AdminReports() {
  const [params, setParams] = useSearchParams();
  const first = useRef(!params.get("mode"));
  useEffect(() => {
    if (first.current)
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          n.set("mode", "batch-wise");
          return n;
        },
        { replace: true },
      );
    first.current = false;
  }, [setParams]);
  if (first.current) return null;
  return <Reports role="admin" />;
}
