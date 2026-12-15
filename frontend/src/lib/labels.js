// Words for API values, in the trade's language (PRODUCT.md "Tone").
import { pctText } from "../theme";
import { span } from "./dates";

export const LEAVE_STATUS = {
  PENDING: "Waiting",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  REVOKED: "Revoked",
};

export const LEAVE_TYPE = { FULL_DAY: "Full day", HALF_DAY: "Half day" };

export const REQUEST_STATUS = { PENDING: "Waiting", RESOLVED: "Done", DISMISSED: "Dismissed" };

/** "Full day · Mon, 7 Dec – Wed, 9 Dec" */
export const leaveWhen = (lv) => `${LEAVE_TYPE[lv.leave_type]} · ${span(lv.from_date, lv.to_date)}`;

/** "9 present · 1 late · 1 absent · 1 on leave" — present always, the rest only when non-zero. */
export const countsText = (c) =>
  [
    `${c.present} present`,
    c.late && `${c.late} late`,
    c.absent && `${c.absent} absent`,
    c.on_leave && `${c.on_leave} on leave`,
  ]
    .filter(Boolean)
    .join(" · ");

/** "89%": always a whole number (theme.pctText), or an en dash when there's nothing to count yet. */
export const pct = pctText;

/** A batch name for tight spots (phone pills, chart labels): "DIET Path-1 Batch-1" → "Path-1 Batch-1". */
export const shortBatchName = (name = "") => name.replace(/^DIET\s+/i, "") || name;
