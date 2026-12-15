// Trainer · Reports: the same desk as the admin's (search, batch, month, day, learner drill-down,
// summary card, CSV/Excel). The API keeps a trainer to their own batches and learners.
import { ReportsDesk } from "../admin/Reports";

export default function TrainerReports() {
  return <ReportsDesk />;
}
