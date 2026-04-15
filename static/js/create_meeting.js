$(function () {
    const meetingTypes = [
        "Weekly Sync",
        "Sprint Planning",
        "Stakeholder Update",
        "Retrospective",
        "Project Review"
    ];

    const commonPeople = [
        "Project Manager",
        "Business Analyst",
        "Developer",
        "QA Engineer",
        "Stakeholder A",
        "Stakeholder B",
        "Operations Lead"
    ];

    const formData = {
        title: "",
        date: null,
        meeting_type: "",
        project_name: "",
        participants: [],
        stakeholders: [],
        agenda: ""
    };

    const formInstance = $("#meetingForm").dxForm({
        formData: formData,
        colCount: 2,
        labelLocation: "top",
        items: [
            {
                dataField: "title",
                label: { text: "Meeting Title" },
                editorType: "dxTextBox",
                validationRules: [
                    { type: "required", message: "Meeting title is required" }
                ]
            },
            {
                dataField: "project_name",
                label: { text: "Project Name" },
                editorType: "dxTextBox",
                validationRules: [
                    { type: "required", message: "Project name is required" }
                ]
            },
            {
                dataField: "date",
                label: { text: "Meeting Date" },
                editorType: "dxDateBox",
                editorOptions: {
                    type: "date",
                    displayFormat: "yyyy-MM-dd"
                },
                validationRules: [
                    { type: "required", message: "Meeting date is required" }
                ]
            },
            {
                dataField: "meeting_type",
                label: { text: "Meeting Type" },
                editorType: "dxSelectBox",
                editorOptions: {
                    items: meetingTypes,
                    searchEnabled: true
                },
                validationRules: [
                    { type: "required", message: "Meeting type is required" }
                ]
            },
            {
                dataField: "participants",
                label: { text: "Participants" },
                editorType: "dxTagBox",
                editorOptions: {
                    items: commonPeople,
                    searchEnabled: true,
                    showSelectionControls: true,
                    applyValueMode: "useButtons"
                }
            },
            {
                dataField: "stakeholders",
                label: { text: "Stakeholders" },
                editorType: "dxTagBox",
                editorOptions: {
                    items: commonPeople,
                    searchEnabled: true,
                    showSelectionControls: true,
                    applyValueMode: "useButtons"
                }
            },
            {
                dataField: "agenda",
                label: { text: "Agenda" },
                editorType: "dxTextArea",
                colSpan: 2,
                editorOptions: {
                    minHeight: 120,
                    placeholder: "Write the agenda here..."
                }
            }
        ]
    }).dxForm("instance");

    $("#saveMeetingBtn").dxButton({
        text: "Save Meeting",
        type: "default",
        stylingMode: "contained",
        onClick: function () {
            const validationResult = formInstance.validate();

            if (!validationResult.isValid) {
                DevExpress.ui.notify("Please fill in all required fields.", "error", 2500);
                return;
            }

            const data = formInstance.option("formData");

            const payload = {
                title: data.title,
                project_name: data.project_name,
                date: formatDateForBackend(data.date),
                meeting_type: data.meeting_type,
                participants: data.participants || [],
                stakeholders: data.stakeholders || [],
                agenda: data.agenda || ""
            };

            $.ajax({
                url: "/api/meetings",
                method: "POST",
                contentType: "application/json",
                data: JSON.stringify(payload),
                success: function (response) {
                    DevExpress.ui.notify(response.message, "success", 2500);

                    setTimeout(() => {
                        window.location.href = "/dashboard";
                    }, 900);
                },
                error: function (xhr) {
                    let message = "Failed to save meeting.";
                    if (xhr.responseJSON && xhr.responseJSON.message) {
                        message = xhr.responseJSON.message;
                    }
                    DevExpress.ui.notify(message, "error", 3000);
                }
            });
        }
    });

    function formatDateForBackend(dateValue) {
        if (!dateValue) return "";

        const date = new Date(dateValue);
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }
});