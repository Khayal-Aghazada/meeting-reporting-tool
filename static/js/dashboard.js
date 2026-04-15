$(function () {
    let meetingsGridInstance = null;
    let tasksGridInstance = null;
    let projectFilterInstance = null;
    let meetingTypeFilterInstance = null;
    let statusFilterInstance = null;

    renderStatCards();
    loadMeetingsGrid();
    loadFilterOptions();
    loadTasksGrid();
    loadChart();

    $("#clearFiltersBtn").dxButton({
        text: "Clear Filters",
        icon: "clear",
        onClick: function () {
            if (projectFilterInstance) projectFilterInstance.option("value", null);
            if (meetingTypeFilterInstance) meetingTypeFilterInstance.option("value", null);
            if (statusFilterInstance) statusFilterInstance.option("value", null);
            reloadTasksGrid();
        }
    });

    function renderStatCards() {
        $("#totalMeetingsCard").html(createStatCardHtml("Total Meetings", window.dashboardStats.totalMeetings));
        $("#upcomingMeetingsCard").html(createStatCardHtml("Upcoming Meetings", window.dashboardStats.upcomingMeetings));
        $("#openTasksCard").html(createStatCardHtml("Open Tasks", window.dashboardStats.openTasks));
        $("#overdueTasksCard").html(createStatCardHtml("Overdue Tasks", window.dashboardStats.overdueTasks, "stat-value-danger"));
        $("#completedTasksCard").html(createStatCardHtml("Completed Tasks", window.dashboardStats.completedTasks, "stat-value-success"));
    }

    function createStatCardHtml(label, value, valueClass = "") {
        return `
            <div class="stat-box">
                <div class="stat-label">${label}</div>
                <div class="stat-value ${valueClass}">${value}</div>
            </div>
        `;
    }

    function loadMeetingsGrid() {
        $.get("/api/meetings", function (data) {
            meetingsGridInstance = $("#meetingsGrid").dxDataGrid({
                dataSource: data,
                keyExpr: "id",
                showBorders: false,
                rowAlternationEnabled: true,
                hoverStateEnabled: true,
                noDataText: "No meetings found.",
                searchPanel: {
                    visible: true,
                    placeholder: "Search meetings..."
                },
                paging: {
                    pageSize: 8
                },
                pager: {
                    visible: true,
                    showPageSizeSelector: true,
                    allowedPageSizes: [8, 15, 25],
                    showInfo: true
                },
                columns: [
                    {
                        dataField: "title",
                        caption: "Meeting Title"
                    },
                    {
                        dataField: "project_name",
                        caption: "Project"
                    },
                    {
                        dataField: "meeting_type",
                        caption: "Type"
                    },
                    {
                        dataField: "date",
                        caption: "Date"
                    },
                    {
                        dataField: "created_at",
                        caption: "Created At"
                    }
                ],
                onRowClick: function (e) {
                    if (e && e.data && e.data.id) {
                        window.location.href = `/meeting/${e.data.id}`;
                    }
                },
                onRowPrepared: function (e) {
                    if (e.rowType === "data") {
                        e.rowElement.css("cursor", "pointer");
                    }
                }
            }).dxDataGrid("instance");
        }).fail(function () {
            DevExpress.ui.notify("Failed to load meetings.", "error", 2500);
        });
    }

    function loadFilterOptions() {
        $.get("/api/dashboard/filter-options", function (data) {
            projectFilterInstance = $("#projectFilter").dxSelectBox({
                items: data.projects || [],
                placeholder: "All projects",
                searchEnabled: true,
                showClearButton: true,
                onValueChanged: reloadTasksGrid
            }).dxSelectBox("instance");

            meetingTypeFilterInstance = $("#meetingTypeFilter").dxSelectBox({
                items: data.meeting_types || [],
                placeholder: "All meeting types",
                searchEnabled: true,
                showClearButton: true,
                onValueChanged: reloadTasksGrid
            }).dxSelectBox("instance");

            statusFilterInstance = $("#statusFilter").dxSelectBox({
                items: data.statuses || [],
                placeholder: "All statuses",
                searchEnabled: true,
                showClearButton: true,
                onValueChanged: reloadTasksGrid
            }).dxSelectBox("instance");
        }).fail(function () {
            DevExpress.ui.notify("Failed to load filter options.", "error", 2500);
        });
    }

    function loadTasksGrid() {
        tasksGridInstance = $("#tasksGrid").dxDataGrid({
            dataSource: [],
            keyExpr: "task",
            showBorders: false,
            rowAlternationEnabled: true,
            hoverStateEnabled: true,
            noDataText: "No tasks found.",
            searchPanel: {
                visible: true,
                placeholder: "Search tasks..."
            },
            paging: {
                pageSize: 8
            },
            pager: {
                visible: true,
                showPageSizeSelector: true,
                allowedPageSizes: [8, 15, 25],
                showInfo: true
            },
            columns: [
                {
                    dataField: "project_name",
                    caption: "Project"
                },
                {
                    dataField: "meeting_title",
                    caption: "Meeting"
                },
                {
                    dataField: "task",
                    caption: "Task"
                },
                {
                    dataField: "owner",
                    caption: "Owner"
                },
                {
                    dataField: "deadline",
                    caption: "Deadline"
                },
                {
                    dataField: "status",
                    caption: "Status"
                },
                {
                    dataField: "is_overdue",
                    caption: "Overdue",
                    width: 100,
                    cellTemplate: function (container, options) {
                        const overdue = options.value === true;
                        container.html(`
                            <span class="${overdue ? 'badge badge-danger' : 'badge badge-neutral'}">
                                ${overdue ? 'Yes' : 'No'}
                            </span>
                        `);
                    }
                }
            ],
            onRowPrepared: function (e) {
                if (e.rowType !== "data") return;

                const status = (e.data.status || "").toLowerCase();

                if (e.data.is_overdue) {
                    e.rowElement.addClass("row-overdue");
                } else if (status === "done") {
                    e.rowElement.addClass("row-done");
                } else if (status === "blocked") {
                    e.rowElement.addClass("row-blocked");
                }
            }
        }).dxDataGrid("instance");

        reloadTasksGrid();
    }

    function reloadTasksGrid() {
        const params = new URLSearchParams();

        const project = projectFilterInstance ? projectFilterInstance.option("value") : "";
        const meetingType = meetingTypeFilterInstance ? meetingTypeFilterInstance.option("value") : "";
        const status = statusFilterInstance ? statusFilterInstance.option("value") : "";

        if (project) params.append("project", project);
        if (meetingType) params.append("meeting_type", meetingType);
        if (status) params.append("status", status);

        $.get(`/api/dashboard/tasks?${params.toString()}`, function (data) {
            tasksGridInstance.option("dataSource", data);
        }).fail(function () {
            DevExpress.ui.notify("Failed to load tasks.", "error", 2500);
        });
    }

    function loadChart() {
        $.get("/api/dashboard/stats", function (data) {
            $("#meetingTypesChart").dxChart({
                dataSource: data.meeting_types_chart || [],
                commonSeriesSettings: {
                    argumentField: "category",
                    valueField: "count",
                    type: "bar"
                },
                series: [{}],
                legend: {
                    visible: false
                },
                valueAxis: {
                    allowDecimals: false
                },
                tooltip: {
                    enabled: true
                },
                size: {
                    height: 320
                }
            });
        }).fail(function () {
            DevExpress.ui.notify("Failed to load chart data.", "error", 2500);
        });
    }
});