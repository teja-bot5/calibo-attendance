"""CSV and Excel (.xlsx) files for reports. A report is a list of sheets: (title, header, rows).

CSV gets the first sheet only (CSV has no sheets). Excel gets every sheet, a bold frozen header
and sensible column widths. No percentage thresholds or target lines anywhere.
Text that a spreadsheet would run as a formula (= + - @ ...) is written with a leading '.
"""
import csv
import io
from datetime import date, datetime

from fastapi.responses import Response, StreamingResponse
from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

Sheet = tuple[str, list[str], list[list]]

XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


# A text cell starting with one of these is run as a formula by Excel / Sheets / LibreOffice
# (e.g. a learner named "=HYPERLINK(...)"). Tab and CR are included as OWASP advises.
FORMULA_START = ("=", "+", "-", "@", "\t", "\r")


def _safe(v):
    """Text that would be read as a formula gets a leading ' so it shows as plain text."""
    if isinstance(v, str) and v.startswith(FORMULA_START):
        return "'" + v
    return v


def _cell(v):
    if v is None:
        return ""
    if isinstance(v, (date, datetime)):
        return v.isoformat()
    if hasattr(v, "value"):  # enums
        v = v.value
    return _safe(v)


def to_csv(sheet: Sheet) -> bytes:
    _, header, rows = sheet
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow([_safe(h) for h in header])
    for row in rows:
        w.writerow([_cell(v) for v in row])
    return ("\ufeff" + buf.getvalue()).encode("utf-8")  # BOM so Excel opens UTF-8 names correctly


def to_xlsx(sheets: list[Sheet]) -> bytes:
    wb = Workbook()
    wb.remove(wb.active)
    for title, header, rows in sheets:
        ws = wb.create_sheet(title[:31])
        ws.append([_safe(h) for h in header])
        for c in ws[1]:
            c.font = Font(bold=True)
        ws.freeze_panes = "A2"
        widths = [len(str(h)) for h in header]
        for row in rows:
            values = [_cell(v) for v in row]
            ws.append(values)
            widths = [max(w, len(str(v))) for w, v in zip(widths, values)] + widths[len(values):]
        for i, w in enumerate(widths, 1):
            ws.column_dimensions[get_column_letter(i)].width = min(max(w + 2, 6), 40)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def file_response(sheets: list[Sheet], fmt: str, filename: str) -> Response:
    safe = "".join(ch if ch.isalnum() or ch in "-_." else "_" for ch in filename)
    if fmt == "csv":
        data, mime, ext = to_csv(sheets[0]), "text/csv; charset=utf-8", "csv"
    else:
        data, mime, ext = to_xlsx(sheets), XLSX_MIME, "xlsx"
    return StreamingResponse(io.BytesIO(data), media_type=mime,
                             headers={"Content-Disposition": f'attachment; filename="{safe}.{ext}"'})
