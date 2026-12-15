// Trainer · Sessions: the admin's Sessions screen, scoped by the API to the trainer's own batches.
// Trainers post to one or several of their batches; all-batch posts show read-only (lock icon).
import { SessionsScreen } from "../admin/Sessions";

export default function TrainerSessions() {
  return <SessionsScreen role="trainer" />;
}
