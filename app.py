import json
import os
import io
from datetime import datetime
from flask import Flask, render_template, request, jsonify, redirect, url_for, send_file
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle
)

app = Flask(__name__)

DATA_FILE = os.path.join("data", "meetings.json")


def ensure_data_file():
    os.makedirs("data", exist_ok=True)
    if not os.path.exists(DATA_FILE):
        with open(DATA_FILE, "w", encoding="utf-8") as f:
            json.dump([], f, indent=4)


def load_meetings():
    ensure_data_file()
    try:
        with open(DATA_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return []


def save_meetings(meetings):
    with open(DATA_FILE, "w", encoding="utf-8") as f:
        json.dump(meetings, f, indent=4, ensure_ascii=False)


def parse_date(date_str):
    if not date_str:
        return None
    try:
        return datetime.strptime(date_str, "%Y-%m-%d").date()
    except Exception:
        return None


def task_is_overdue(task):
    status = (task.get("status") or "").strip().lower()
    if status == "done":
        return False

    deadline = parse_date(task.get("deadline"))
    if not deadline:
        return False

    return deadline < datetime.now().date()


def collect_all_tasks(meetings):
    all_tasks = []

    for meeting in meetings:
        for task in meeting.get("action_items", []):
            all_tasks.append({
                "meeting_id": meeting.get("id"),
                "meeting_title": meeting.get("title", ""),
                "project_name": meeting.get("project_name", ""),
                "meeting_type": meeting.get("meeting_type", ""),
                "task": task.get("task", ""),
                "owner": task.get("owner", ""),
                "deadline": task.get("deadline", ""),
                "status": task.get("status", "Open"),
                "is_overdue": task_is_overdue(task)
            })

    return all_tasks


@app.route("/")
def home():
    return redirect(url_for("dashboard"))


@app.route("/dashboard")
def dashboard():
    meetings = load_meetings()
    all_tasks = collect_all_tasks(meetings)

    total_meetings = len(meetings)
    upcoming_meetings = 0
    open_tasks = 0
    overdue_tasks = 0
    completed_tasks = 0

    today = datetime.now().date()

    for meeting in meetings:
        meeting_date = parse_date(meeting.get("date"))
        if meeting_date and meeting_date >= today:
            upcoming_meetings += 1

    for task in all_tasks:
        status = (task.get("status") or "").strip().lower()

        if status == "done":
            completed_tasks += 1
        else:
            open_tasks += 1

        if task.get("is_overdue"):
            overdue_tasks += 1

    return render_template(
        "dashboard.html",
        total_meetings=total_meetings,
        upcoming_meetings=upcoming_meetings,
        open_tasks=open_tasks,
        overdue_tasks=overdue_tasks,
        completed_tasks=completed_tasks
    )


@app.route("/create-meeting")
def create_meeting_page():
    return render_template("create_meeting.html")


@app.route("/meeting/<int:meeting_id>")
def meeting_detail(meeting_id):
    return render_template("meeting_detail.html", meeting_id=meeting_id)


@app.route("/api/meetings", methods=["GET"])
def get_meetings():
    return jsonify(load_meetings())


@app.route("/api/meetings", methods=["POST"])
def create_meeting():
    data = request.get_json() or {}
    meetings = load_meetings()

    new_meeting = {
        "id": len(meetings) + 1,
        "title": data.get("title", "").strip(),
        "date": data.get("date", "").strip(),
        "meeting_type": data.get("meeting_type", "").strip(),
        "project_name": data.get("project_name", "").strip(),
        "participants": data.get("participants", []),
        "stakeholders": data.get("stakeholders", []),
        "agenda": data.get("agenda", ""),
        "notes": "",
        "decisions": "",
        "action_items": [],
        "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    }

    meetings.append(new_meeting)
    save_meetings(meetings)

    return jsonify({"success": True})


@app.route("/api/meetings/<int:meeting_id>", methods=["GET"])
def get_meeting(meeting_id):
    meetings = load_meetings()
    for meeting in meetings:
        if meeting["id"] == meeting_id:
            return jsonify(meeting)
    return jsonify({"error": "Not found"}), 404


@app.route("/api/meetings/<int:meeting_id>", methods=["PUT"])
def update_meeting(meeting_id):
    data = request.get_json() or {}
    meetings = load_meetings()

    for i, meeting in enumerate(meetings):
        if meeting["id"] == meeting_id:
            meetings[i]["notes"] = data.get("notes", "")
            meetings[i]["decisions"] = data.get("decisions", "")
            meetings[i]["action_items"] = data.get("action_items", [])
            save_meetings(meetings)
            return jsonify({"success": True})

    return jsonify({"error": "Not found"}), 404


@app.route("/api/meetings/<int:meeting_id>/export")
def export_excel(meeting_id):
    meetings = load_meetings()

    for meeting in meetings:
        if meeting["id"] == meeting_id:
            wb = Workbook()

            ws_tasks = wb.active
            ws_tasks.title = "Action Items"

            task_headers = ["Task", "Owner", "Deadline", "Status", "Overdue"]
            ws_tasks.append(task_headers)

            header_fill = PatternFill(fill_type="solid", fgColor="D9EAF7")
            header_font = Font(bold=True)

            for col_idx, _ in enumerate(task_headers, start=1):
                cell = ws_tasks.cell(row=1, column=col_idx)
                cell.fill = header_fill
                cell.font = header_font
                cell.alignment = Alignment(horizontal="center", vertical="center")

            row_index = 2
            for task in meeting.get("action_items", []):
                overdue = "Yes" if task_is_overdue(task) else "No"

                ws_tasks.append([
                    task.get("task", ""),
                    task.get("owner", ""),
                    task.get("deadline", ""),
                    task.get("status", ""),
                    overdue
                ])

                status = (task.get("status") or "").strip().lower()
                overdue_cell = ws_tasks.cell(row=row_index, column=5)

                if overdue == "Yes":
                    overdue_cell.fill = PatternFill(fill_type="solid", fgColor="FDE2E1")
                elif status == "done":
                    overdue_cell.fill = PatternFill(fill_type="solid", fgColor="DCFCE7")

                row_index += 1

            for i, width in enumerate([35, 22, 16, 18, 12], start=1):
                ws_tasks.column_dimensions[get_column_letter(i)].width = width

            ws_summary = wb.create_sheet("Meeting Summary")
            summary_rows = [
                ["Meeting Title", meeting.get("title", "")],
                ["Project", meeting.get("project_name", "")],
                ["Meeting Type", meeting.get("meeting_type", "")],
                ["Date", meeting.get("date", "")],
                ["Participants", ", ".join(meeting.get("participants", []))],
                ["Stakeholders", ", ".join(meeting.get("stakeholders", []))],
                ["Agenda", meeting.get("agenda", "")],
                ["Notes", meeting.get("notes", "")],
                ["Decisions", meeting.get("decisions", "")]
            ]

            for row in summary_rows:
                ws_summary.append(row)

            for row_num in range(1, len(summary_rows) + 1):
                label_cell = ws_summary.cell(row=row_num, column=1)
                label_cell.font = Font(bold=True)
                label_cell.fill = header_fill

            ws_summary.column_dimensions["A"].width = 20
            ws_summary.column_dimensions["B"].width = 80

            file_stream = io.BytesIO()
            wb.save(file_stream)
            file_stream.seek(0)

            return send_file(
                file_stream,
                as_attachment=True,
                download_name=f"meeting_{meeting_id}_report.xlsx",
                mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            )

    return jsonify({"error": "Not found"}), 404


@app.route("/api/meetings/<int:meeting_id>/report-pdf")
def export_report_pdf(meeting_id):
    meetings = load_meetings()
    meeting = next((m for m in meetings if m["id"] == meeting_id), None)

    if not meeting:
        return jsonify({"error": "Not found"}), 404

    buffer = io.BytesIO()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm
    )

    styles = getSampleStyleSheet()

    title_style = ParagraphStyle(
        "TitleStyle",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=20,
        leading=24,
        textColor=HexColor("#16324f"),
        spaceAfter=12
    )

    section_style = ParagraphStyle(
        "SectionStyle",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12,
        leading=16,
        textColor=HexColor("#16324f"),
        spaceBefore=10,
        spaceAfter=6
    )

    body_style = ParagraphStyle(
        "BodyStyle",
        parent=styles["BodyText"],
        fontName="Helvetica",
        fontSize=10,
        leading=15,
        textColor=HexColor("#1f2937"),
        spaceAfter=6
    )

    small_style = ParagraphStyle(
        "SmallStyle",
        parent=styles["BodyText"],
        fontName="Helvetica",
        fontSize=9,
        leading=13,
        textColor=HexColor("#475569"),
        spaceAfter=4
    )

    story = []

    story.append(Paragraph("Meeting Report", title_style))
    story.append(Paragraph(f"<b>{meeting.get('title', '-') }</b>", body_style))
    story.append(Spacer(1, 4))

    info_data = [
        ["Project", meeting.get("project_name", "-"), "Meeting Type", meeting.get("meeting_type", "-")],
        ["Date", meeting.get("date", "-"), "Created At", meeting.get("created_at", "-")]
    ]

    info_table = Table(info_data, colWidths=[28 * mm, 56 * mm, 30 * mm, 58 * mm])
    info_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), HexColor("#f8fafc")),
        ("BOX", (0, 0), (-1, -1), 0.6, HexColor("#cbd5e1")),
        ("INNERGRID", (0, 0), (-1, -1), 0.4, HexColor("#e2e8f0")),
        ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("LEADING", (0, 0), (-1, -1), 12),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))
    story.append(info_table)
    story.append(Spacer(1, 10))

    participants = ", ".join(meeting.get("participants", [])) or "-"
    stakeholders = ", ".join(meeting.get("stakeholders", [])) or "-"
    agenda = (meeting.get("agenda", "") or "-").replace("\n", "<br/>")
    notes = (meeting.get("notes", "") or "-").replace("\n", "<br/>")
    decisions = (meeting.get("decisions", "") or "-").replace("\n", "<br/>")

    story.append(Paragraph("Participants", section_style))
    story.append(Paragraph(participants, body_style))

    story.append(Paragraph("Stakeholders", section_style))
    story.append(Paragraph(stakeholders, body_style))

    story.append(Paragraph("Agenda", section_style))
    story.append(Paragraph(agenda, body_style))

    story.append(Paragraph("Notes", section_style))
    story.append(Paragraph(notes, body_style))

    story.append(Paragraph("Decisions", section_style))
    story.append(Paragraph(decisions, body_style))

    story.append(Paragraph("Action Items", section_style))

    action_items = meeting.get("action_items", [])
    if action_items:
        task_rows = [[
            Paragraph("<b>Task</b>", small_style),
            Paragraph("<b>Owner</b>", small_style),
            Paragraph("<b>Deadline</b>", small_style),
            Paragraph("<b>Status</b>", small_style),
            Paragraph("<b>Overdue</b>", small_style)
        ]]

        for task in action_items:
            overdue = "Yes" if task_is_overdue(task) else "No"
            task_rows.append([
                Paragraph((task.get("task", "") or "-").replace("\n", "<br/>"), small_style),
                Paragraph(task.get("owner", "") or "-", small_style),
                Paragraph(task.get("deadline", "") or "-", small_style),
                Paragraph(task.get("status", "") or "-", small_style),
                Paragraph(overdue, small_style)
            ])

        task_table = Table(
            task_rows,
            colWidths=[68 * mm, 34 * mm, 24 * mm, 24 * mm, 20 * mm],
            repeatRows=1
        )

        task_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), HexColor("#d9eaf7")),
            ("TEXTCOLOR", (0, 0), (-1, 0), HexColor("#16324f")),
            ("BOX", (0, 0), (-1, -1), 0.6, HexColor("#cbd5e1")),
            ("INNERGRID", (0, 0), (-1, -1), 0.4, HexColor("#e2e8f0")),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 7),
            ("RIGHTPADDING", (0, 0), (-1, -1), 7),
            ("TOPPADDING", (0, 0), (-1, -1), 7),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ]))

        for row_idx, task in enumerate(action_items, start=1):
            status = (task.get("status") or "").strip().lower()
            if task_is_overdue(task):
                task_table.setStyle(TableStyle([
                    ("BACKGROUND", (0, row_idx), (-1, row_idx), HexColor("#fff1f2"))
                ]))
            elif status == "done":
                task_table.setStyle(TableStyle([
                    ("BACKGROUND", (0, row_idx), (-1, row_idx), HexColor("#f0fdf4"))
                ]))
            elif status == "blocked":
                task_table.setStyle(TableStyle([
                    ("BACKGROUND", (0, row_idx), (-1, row_idx), HexColor("#fff7ed"))
                ]))

        story.append(task_table)
    else:
        story.append(Paragraph("No action items recorded.", body_style))

    doc.build(story)
    buffer.seek(0)

    safe_title = (meeting.get("title", "meeting_report").strip() or "meeting_report").lower()
    safe_title = "".join(ch if ch.isalnum() else "_" for ch in safe_title).strip("_")

    return send_file(
        buffer,
        as_attachment=True,
        download_name=f"{safe_title}_report.pdf",
        mimetype="application/pdf"
    )


@app.route("/api/dashboard/stats", methods=["GET"])
def dashboard_stats():
    meetings = load_meetings()
    all_tasks = collect_all_tasks(meetings)

    today = datetime.now().date()

    total_meetings = len(meetings)
    upcoming_meetings = sum(
        1 for meeting in meetings
        if parse_date(meeting.get("date")) and parse_date(meeting.get("date")) >= today
    )
    open_tasks = sum(1 for task in all_tasks if (task.get("status") or "").strip().lower() != "done")
    overdue_tasks = sum(1 for task in all_tasks if task.get("is_overdue"))
    completed_tasks = sum(1 for task in all_tasks if (task.get("status") or "").strip().lower() == "done")

    meeting_type_counts = {}
    for meeting in meetings:
        meeting_type = meeting.get("meeting_type") or "Unknown"
        meeting_type_counts[meeting_type] = meeting_type_counts.get(meeting_type, 0) + 1

    chart_data = [
        {"category": key, "count": value}
        for key, value in meeting_type_counts.items()
    ]

    return jsonify({
        "total_meetings": total_meetings,
        "upcoming_meetings": upcoming_meetings,
        "open_tasks": open_tasks,
        "overdue_tasks": overdue_tasks,
        "completed_tasks": completed_tasks,
        "meeting_types_chart": chart_data
    })


@app.route("/api/dashboard/tasks", methods=["GET"])
def dashboard_tasks():
    meetings = load_meetings()
    tasks = collect_all_tasks(meetings)

    project = request.args.get("project", "").strip()
    meeting_type = request.args.get("meeting_type", "").strip()
    status = request.args.get("status", "").strip()

    if project:
        tasks = [task for task in tasks if task.get("project_name") == project]

    if meeting_type:
        tasks = [task for task in tasks if task.get("meeting_type") == meeting_type]

    if status:
        tasks = [task for task in tasks if task.get("status") == status]

    return jsonify(tasks)


@app.route("/api/dashboard/filter-options", methods=["GET"])
def dashboard_filter_options():
    meetings = load_meetings()
    tasks = collect_all_tasks(meetings)

    projects = sorted(list({
        meeting.get("project_name", "")
        for meeting in meetings
        if meeting.get("project_name")
    }))

    meeting_types = sorted(list({
        meeting.get("meeting_type", "")
        for meeting in meetings
        if meeting.get("meeting_type")
    }))

    statuses = sorted(list({
        task.get("status", "")
        for task in tasks
        if task.get("status")
    }))

    return jsonify({
        "projects": projects,
        "meeting_types": meeting_types,
        "statuses": statuses
    })


if __name__ == "__main__":
    ensure_data_file()
    app.run(debug=True)