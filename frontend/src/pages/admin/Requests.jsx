// Admin · Requests now lives in Leaves & requests as two tabs (corrections, passwords).
// Old links (/admin/requests, ?view=all, a password request id) land on the right tab.
import { Navigate, useSearchParams } from "react-router-dom";

export default function AdminRequests() {
  const [params] = useSearchParams();
  const tab = params.get("type") === "PASSWORD_RESET" ? "passwords" : "corrections";
  const view = params.get("view") === "all" ? "&view=all" : "";
  return <Navigate to={`/admin/leaves?tab=${tab}${view}`} replace />;
}
