$(function () {
    let meetingData = {};
    let gridInstance = null;

    loadMeeting();

    function loadMeeting() {
        $.get(`/api/meetings/${MEETING_ID}`, function (data) {
            meetingData = data;

            $("#meetingTitle").text(data.title || "Meeting Details");

            $("#meetingInfo").dxForm({
                formData: data,
                colCount: 2,
                labelLocation: "top",
                readOnly: true,
                items: [
                    {
                        dataField: "project_name",
                        label: { text: "Project" },
                        editorType: "dxTextBox"
                    },
                    {
                        dataField: "meeting_type",
                        label: { text: "Meeting Type" },
                        editorType: "dxTextBox"
                    },
                    {
                        dataField: "date",
                        label: { text: "Meeting Date" },
                        editorType: "dxTextBox"
                    },
                    {
                        dataField: "created_at",
                        label: { text: "Created At" },
                        editorType: "dxTextBox"
                    },
                    {
                        dataField: "participants",
                        label: { text: "Participants" },
                        colSpan: 2,
                        template: function (_, itemElement) {
                            const participants = data.participants || [];
                            itemElement.append(renderTags(participants, "No participants"));
                        }
                    },
                    {
                        dataField: "stakeholders",
                        label: { text: "Stakeholders" },
                        colSpan: 2,
                        template: function (_, itemElement) {
                            const stakeholders = data.stakeholders || [];
                            itemElement.append(renderTags(stakeholders, "No stakeholders"));
                        }
                    },
                    {
                        dataField: "agenda",
                        label: { text: "Agenda" },
                        colSpan: 2,
                        template: function (_, itemElement) {
                            itemElement.append(`
                                <div class="read-box">
                                    ${escapeHtml(data.agenda || "No agenda provided")}
                                </div>
                            `);
                        }
                    }
                ]
            });

            $("#notesEditor").dxTextArea({
                value: data.notes || "",
                height: 180,
                placeholder: "Write detailed meeting notes here..."
            });

            $("#decisionsEditor").dxTextArea({
                value: data.decisions || "",
                height: 180,
                placeholder: "Write decisions made during the meeting..."
            });

            gridInstance = $("#actionItemsGrid").dxDataGrid({
                dataSource: (data.action_items || []).map((item, index) => ({
                    id: item.id || Date.now() + index,
                    task: item.task || "",
                    owner: item.owner || "",
                    deadline: normalizeDate(item.deadline),
                    status: item.status || "Open"
                })),
                keyExpr: "id",
                showBorders: false,
                rowAlternationEnabled: true,
                columnAutoWidth: true,
                repaintChangesOnly: true,
                noDataText: "No action items yet. Click Add Row to create one.",
                paging: {
                    enabled: false
                },
                editing: {
                    mode: "row",
                    allowAdding: true,
                    allowUpdating: true,
                    allowDeleting: true,
                    useIcons: true
                },
                toolbar: {
                    items: [
                        {
                            location: "after",
                            widget: "dxButton",
                            options: {
                                text: "Add Row",
                                icon: "add",
                                type: "default",
                                onClick: function () {
                                    const grid = $("#actionItemsGrid").dxDataGrid("instance");
                                    grid.addRow();
                                }
                            }
                        }
                    ]
                },
                columns: [
                    {
                        dataField: "task",
                        caption: "Task",
                        validationRules: [{ type: "required" }]
                    },
                    {
                        dataField: "owner",
                        caption: "Owner",
                        validationRules: [{ type: "required" }]
                    },
                    {
                        dataField: "deadline",
                        caption: "Deadline",
                        dataType: "date",
                        editorOptions: {
                            displayFormat: "yyyy-MM-dd"
                        }
                    },
                    {
                        dataField: "status",
                        caption: "Status",
                        lookup: {
                            dataSource: ["Open", "In Progress", "Done", "Blocked"]
                        }
                    }
                ],
                onInitNewRow: function (e) {
                    e.data.id = Date.now();
                    e.data.status = "Open";
                }
            }).dxDataGrid("instance");
        }).fail(function () {
            DevExpress.ui.notify("Failed to load meeting details.", "error", 2500);
        });
    }

    $("#saveBtn").dxButton({
        text: "Save",
        type: "default",
        stylingMode: "contained",
        icon: "save",
        onClick: function () {
            const notesInstance = $("#notesEditor").dxTextArea("instance");
            const decisionsInstance = $("#decisionsEditor").dxTextArea("instance");

            if (!notesInstance || !decisionsInstance || !gridInstance) {
                DevExpress.ui.notify("Meeting data is not ready yet.", "warning", 2000);
                return;
            }

            const notes = notesInstance.option("value");
            const decisions = decisionsInstance.option("value");

            if (gridInstance.hasEditData()) {
                gridInstance.saveEditData().done(function () {
                    sendUpdate(notes, decisions);
                });
            } else {
                sendUpdate(notes, decisions);
            }
        }
    });

    $("#exportPdfBtn").dxButton({
        text: "Export PDF",
        type: "success",
        stylingMode: "contained",
        icon: "exportpdf",
        onClick: function () {
            const proceed = function () {
                window.location.href = `/api/meetings/${MEETING_ID}/report-pdf`;
            };

            if (gridInstance && gridInstance.hasEditData()) {
                gridInstance.saveEditData().done(function () {
                    const notesInstance = $("#notesEditor").dxTextArea("instance");
                    const decisionsInstance = $("#decisionsEditor").dxTextArea("instance");

                    if (!notesInstance || !decisionsInstance) {
                        proceed();
                        return;
                    }

                    sendUpdate(notesInstance.option("value"), decisionsInstance.option("value"), proceed);
                });
            } else {
                const notesInstance = $("#notesEditor").dxTextArea("instance");
                const decisionsInstance = $("#decisionsEditor").dxTextArea("instance");

                if (!notesInstance || !decisionsInstance || !gridInstance) {
                    DevExpress.ui.notify("Meeting data is not ready yet.", "warning", 2000);
                    return;
                }

                sendUpdate(notesInstance.option("value"), decisionsInstance.option("value"), proceed);
            }
        }
    });

    $("#exportExcelBtn").dxButton({
        text: "Export Excel",
        type: "normal",
        stylingMode: "contained",
        icon: "xlsxfile",
        onClick: function () {
            window.location.href = `/api/meetings/${MEETING_ID}/export`;
        }
    });

    function sendUpdate(notes, decisions, callback) {
        const rawItems = (gridInstance && gridInstance.option("dataSource")) || [];

        const actionItems = rawItems.map(item => ({
            id: item.id || Date.now(),
            task: item.task || "",
            owner: item.owner || "",
            deadline: formatDateForBackend(item.deadline),
            status: item.status || "Open"
        }));

        $.ajax({
            url: `/api/meetings/${MEETING_ID}`,
            method: "PUT",
            contentType: "application/json",
            data: JSON.stringify({
                notes: notes,
                decisions: decisions,
                action_items: actionItems
            }),
            success: function () {
                if (typeof callback === "function") {
                    callback();
                } else {
                    DevExpress.ui.notify("Meeting updated successfully.", "success", 2000);
                }
            },
            error: function () {
                DevExpress.ui.notify("Failed to save meeting.", "error", 2500);
            }
        });
    }

    function renderTags(items, emptyText) {
        if (!items.length) {
            return `<div class="read-box muted-text">${emptyText}</div>`;
        }

        return `
            <div class="tag-list">
                ${items.map(item => `<span class="info-tag">${escapeHtml(item)}</span>`).join("")}
            </div>
        `;
    }

    function formatDateForBackend(value) {
        if (!value) return "";

        const date = new Date(value);
        if (isNaN(date.getTime())) return value;

        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    function normalizeDate(value) {
        if (!value) return null;
        const date = new Date(value);
        return isNaN(date.getTime()) ? null : date;
    }

    function escapeHtml(text) {
        return String(text)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }
});