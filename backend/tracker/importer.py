"""
Reading and writing the Excel task template. An uploaded spreadsheet is
untrusted input: every cell is validated, formulas are never evaluated
(data_only), and nothing is stored on disk.
"""
import re
from datetime import date, datetime, time
from io import BytesIO

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.utils.datetime import from_excel
from openpyxl.worksheet.datavalidation import DataValidation

MAX_BYTES = 1_000_000
MAX_TASKS = 100
MAX_ROWS_SCANNED = 1000
MIN_DATE = date(2000, 1, 1)
MAX_DATE = date(2100, 12, 31)

# (key, heading shown in the template)
COLUMNS = [
    ("title", "Title"),
    ("instructions", "Instructions (optional)"),
    ("date", "Date"),
    ("time", "Time (optional)"),
    ("minutes", "Minutes (optional)"),
    ("requires_output", "Requires output (Yes/No)"),
]
LABELS = {key: label for key, label in COLUMNS}

# Other headings we accept, so small wording differences don't break an import.
ALIASES = {
    "title": "title", "task": "title", "task title": "title",
    "instructions": "instructions", "instruction": "instructions",
    "description": "instructions",
    "date": "date", "scheduled date": "date",
    "time": "time", "scheduled time": "time",
    "minutes": "minutes", "duration": "minutes", "estimated minutes": "minutes",
    "requires output": "requires_output", "require output": "requires_output",
    "required output": "requires_output", "output required": "requires_output",
    "output": "requires_output",
}

YES = {"yes", "y", "true", "1", "x", "✓", "✔", "required"}
NO = {"no", "n", "false", "0"}


class ImportProblem(Exception):
    """A problem with the whole file, which we can explain to the user."""


class CellError(Exception):
    """A problem with one cell."""


def normalize_header(value):
    text = re.sub(r"\(.*?\)", "", str(value or "")).lower()  # drop "(optional)"
    return " ".join(re.sub(r"[^a-z ]", " ", text).split())


def blank(value):
    return value is None or (isinstance(value, str) and not value.strip())


# ---------- One parser per column ----------
def parse_title(value):
    title = " ".join(str(value or "").split())
    if not title:
        raise CellError("A title is required.")
    if len(title) > 200:
        raise CellError("The title is too long (200 characters at most).")
    return title


def parse_instructions(value):
    text = str(value).strip() if not blank(value) else ""
    if len(text) > 5000:
        raise CellError("Too long (5000 characters at most).")
    return text


def parse_date(value):
    if isinstance(value, datetime):  # check datetime first: it is a kind of date
        day = value.date()
    elif isinstance(value, date):
        day = value
    elif isinstance(value, (int, float)) and not isinstance(value, bool):
        if not 36526 <= value <= 73415:  # Excel serial numbers for 2000 to 2100
            raise CellError("Not a valid date. Use a date such as 2026-12-01.")
        day = from_excel(value).date()
    elif isinstance(value, str):
        text = value.strip()
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
            raise CellError(
                "Write the date as YYYY-MM-DD (for example 2026-12-01), or use a real "
                "Excel date cell. Dates like 01/12/2026 are ambiguous, so they are not accepted."
            )
        try:
            day = date.fromisoformat(text)
        except ValueError:
            raise CellError("That date does not exist.")
    else:
        raise CellError("Not a valid date.")
    if not MIN_DATE <= day <= MAX_DATE:
        raise CellError("Choose a date between 2000 and 2100.")
    return day.isoformat()


def parse_time(value):
    if isinstance(value, datetime):
        clock = value.time()
    elif isinstance(value, time):
        clock = value
    elif isinstance(value, (int, float)) and not isinstance(value, bool):
        if not 0 <= value < 1:  # Excel stores a time as a fraction of a day
            raise CellError("Write the time as HH:MM, for example 09:30.")
        hours, minutes = divmod(round(value * 1440) % 1440, 60)
        clock = time(hours, minutes)
    elif isinstance(value, str):
        match = re.fullmatch(r"(\d{1,2}):(\d{2})(?::\d{2})?", value.strip())
        if not match or int(match[1]) > 23 or int(match[2]) > 59:
            raise CellError("Write the time as HH:MM, for example 09:30.")
        clock = time(int(match[1]), int(match[2]))
    else:
        raise CellError("Write the time as HH:MM, for example 09:30.")
    return clock.strftime("%H:%M")


def parse_minutes(value):
    message = "Minutes must be a whole number from 1 to 1440."
    if isinstance(value, bool):
        raise CellError(message)
    if isinstance(value, (int, float)):
        number = value
    elif isinstance(value, str) and re.fullmatch(r"\d{1,4}", value.strip()):
        number = int(value.strip())
    else:
        raise CellError(message)
    if not float(number).is_integer() or not 1 <= number <= 1440:
        raise CellError(message)
    return int(number)


def parse_flag(value):
    if blank(value):
        return False
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)) and value in (0, 1):
        return bool(value)
    text = str(value).strip().lower()
    if text in YES:
        return True
    if text in NO:
        return False
    raise CellError("Write Yes or No.")


# (key, parser, required?)
FIELDS = [
    ("title", parse_title, True),
    ("instructions", parse_instructions, False),
    ("date", parse_date, True),
    ("time", parse_time, False),
    ("minutes", parse_minutes, False),
    ("requires_output", parse_flag, False),
]


def parse_workbook(file_obj):
    """
    Return (tasks, errors). Raises ImportProblem when the whole file is unusable.
      tasks:  clean dicts, in file order (each has its spreadsheet "row" number)
      errors: [{"row": 7, "problems": ["Date: ..."]}]
    """
    try:
        workbook = load_workbook(file_obj, read_only=True, data_only=True)
    except Exception as exc:  # a corrupt file, an old .xls renamed to .xlsx, and so on
        raise ImportProblem(
            "That file could not be read as an .xlsx workbook. In Excel, use "
            "File > Save As > Excel Workbook (.xlsx)."
        ) from exc

    try:
        sheet = workbook["Tasks"] if "Tasks" in workbook.sheetnames else workbook.worksheets[0]
        columns = None  # heading name -> column position
        tasks, errors, data_rows = [], [], 0

        for row_number, row in enumerate(sheet.iter_rows(values_only=True), start=1):
            if row_number > MAX_ROWS_SCANNED:
                raise ImportProblem(
                    f"The sheet has more than {MAX_ROWS_SCANNED} rows. Remove empty rows or split the file."
                )
            if all(blank(cell) for cell in row):
                continue  # empty rows are skipped

            if columns is None:  # the first non-empty row is the heading row
                columns = {}
                for index, cell in enumerate(row):
                    key = ALIASES.get(normalize_header(cell))
                    if key and key not in columns:
                        columns[key] = index
                missing = [LABELS[key] for key in ("title", "date") if key not in columns]
                if missing:
                    raise ImportProblem(
                        f"Missing column(s): {', '.join(missing)}. Download the template to see "
                        "the expected headings."
                    )
                continue

            data_rows += 1
            if data_rows > MAX_TASKS:
                raise ImportProblem(
                    f"A file can hold at most {MAX_TASKS} tasks. Split it into several files."
                )

            task, problems = {"row": row_number}, []
            for key, parser, _required in FIELDS:
                index = columns.get(key)
                value = row[index] if index is not None and index < len(row) else None
                if key not in ("title", "date", "requires_output") and blank(value):
                    task[key] = "" if key == "instructions" else None
                    continue
                try:
                    task[key] = parser(value)
                except CellError as error:
                    problems.append(f"{LABELS[key].split(' (')[0]}: {error}")

            if problems:
                errors.append({"row": row_number, "problems": problems})
            else:
                tasks.append({
                    "row": task["row"],
                    "title": task["title"],
                    "description": task["instructions"],
                    "scheduled_date": task["date"],
                    "scheduled_time": task["time"],
                    "estimated_minutes": task["minutes"],
                    "requires_output": task["requires_output"],
                })

        if columns is None or data_rows == 0:
            raise ImportProblem("No tasks were found below the heading row.")
        return tasks, errors
    finally:
        workbook.close()


# ---------- The downloadable template ----------
HELP_LINES = [
    "How to fill in the Tasks sheet",
    "",
    "Title: required. The name of the task (up to 200 characters).",
    "Instructions (optional): how to do it, and what 'done' looks like.",
    "Date: required. A real Excel date, or text written as YYYY-MM-DD (for example 2026-12-01).",
    "Time (optional): for example 09:30.",
    "Minutes (optional): a whole number from 1 to 1440.",
    "Requires output (Yes/No): choose Yes if you must submit your work before the task can be completed.",
    "",
    "Delete nothing from the heading row. You can reorder the columns.",
    "Up to 100 tasks per file. Empty rows are ignored.",
    "Nothing is saved until you review the preview on the website and click Save.",
]


def build_template():
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Tasks"
    sheet.append([label for _key, label in COLUMNS])

    for cell in sheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="5A51E8")
        cell.alignment = Alignment(vertical="center", wrap_text=True)
    for index, width in enumerate([40, 50, 14, 14, 14, 26], start=1):
        sheet.column_dimensions[get_column_letter(index)].width = width
    sheet.freeze_panes = "A2"

    # Format the empty rows so dates and times are typed as real Excel values.
    for row in range(2, 202):
        sheet.cell(row=row, column=3).number_format = "yyyy-mm-dd"
        sheet.cell(row=row, column=4).number_format = "hh:mm"

    yes_no = DataValidation(
        type="list", formula1='"Yes,No"', allow_blank=True,
        showErrorMessage=True, errorTitle="Yes or No", error="Choose Yes or No.",
    )
    minutes = DataValidation(
        type="whole", operator="between", formula1="1", formula2="1440", allow_blank=True,
        showErrorMessage=True, errorTitle="Minutes", error="Enter a whole number from 1 to 1440.",
    )
    sheet.add_data_validation(yes_no)
    sheet.add_data_validation(minutes)
    yes_no.add("F2:F201")
    minutes.add("E2:E201")

    help_sheet = workbook.create_sheet("How to fill this in")
    help_sheet.column_dimensions["A"].width = 100
    for line in HELP_LINES:
        help_sheet.append([line])
    help_sheet["A1"].font = Font(bold=True, size=14)

    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()