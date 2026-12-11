import { sharedId } from "./shared.id";

/** English — bagian komponen bersama. */
export const sharedEn: Record<keyof typeof sharedId, string> = {
  "state.loading": "Preparing the summary...",
  "state.emptyTitle": "No records to show",
  "state.emptyBody": "Pull down to reload or check the active filter.",
  "state.errorTitle": "Something Went Wrong",
  "state.errorBody":
    "Could not load the data. Check your internet connection and try again.",
  "state.retry": "Try Again",

  "api.sessionExpired": "Your session has ended. Please sign in again.",
  "api.network":
    "Could not connect to the school server. Check your internet connection.",
  "api.upload":
    "Could not upload the file to the server. Check your internet connection.",
  "api.invalidData": "The submitted data is invalid. Please check the form again.",
  "api.forbidden": "You do not have permission to do this action.",
  "api.notFound": "The requested data was not found in the school system.",
  "api.generic": "A system error occurred. Please try again.",
  "api.loadAttachment": "Could not load the attachment from the school server.",
  "api.serverBusy":
    "The school server has a problem. Please try again in a moment.",
  "api.invalidAttachmentPath": "The internal attachment path is not valid.",

  "push.unsupported":
    "This browser does not support push notifications. On iPhone, add NeoSchola to your Home Screen first.",
  "push.noServer": "Push notifications are not available on the server yet.",
  "push.notGranted": "Notification permission has not been granted.",
  "push.disableFailed": "Could not disable notifications on this device.",

  "excel.webOnlyDownload":
    "Excel downloads are currently available in the browser version (Web/PWA).",
  "excel.webOnlyUpload":
    "Excel uploads (.xlsx) are currently available in the browser version (Web/PWA).",
  "excel.tooLarge":
    "The file size limit is 5 MB. Reduce the Excel file and try again.",
  "excel.readFailed": "Could not read the Excel file.",
  "excel.browserReadFailed": "The browser could not read the Excel file.",

  "attach.webOnly":
    "Direct photo or PDF uploads are currently available in the browser version (Web/PWA). You can still enter an http(s):// URL.",
  "attach.tooLarge":
    "The file is larger than 5 MB. Reduce or compress the file before uploading.",
  "attach.badFormat":
    "The file format is not supported. Use a JPG, PNG, WebP, or PDF photo.",

  "viewer.title": "Attachment Preview",
  "viewer.webOnly":
    "Authenticated file previews are available in the browser version (Web/PWA).",
  "viewer.loadFailed": "Could not load the attachment.",
  "viewer.openFailed": "The attachment link cannot be opened on this device.",
  "viewer.loading": "Loading the secured attachment...",
  "viewer.errorTitle": "Could Not Open the Attachment",
  "viewer.external": "External Link",
  "viewer.openLink": "Open Attachment Link",
  "viewer.openLinkA11y": "Open the external attachment link",
  "viewer.fullSize": "Open Full Size",
  "viewer.pdfDoc": "Authenticated PDF document",
  "viewer.openPdf": "Open PDF Document",
  "viewer.download": "Download Attachment",
  "viewer.close": "Close",
  "viewer.closeA11y": "Close the attachment preview",

  "picker.studentMissing": "No student is selected yet.",
  "picker.uploadFailed": "The upload was interrupted or failed. Tap Try Again.",
  "picker.uploading": "Uploading...",
  "picker.choose": "Choose Photo / PDF",
  "picker.chooseA11y": "Choose a photo or PDF document to upload",
  "picker.camera": "Camera",
  "picker.cameraA11y": "Take a photo with the camera",
  "picker.uploadedSafe": "File uploaded securely",
  "picker.encrypted": "Encrypted",
  "picker.savedOnServer": "The attachment is saved on the school server",
  "picker.previewA11y": "Preview the uploaded file",
  "picker.view": "View",
  "picker.removeA11y": "Remove the attachment",
  "picker.retryUpload": "Try Upload Again",
  "picker.retryUploadA11y": "Try to upload the file again",
  "picker.urlToggleA11y": "Use an external URL link instead",
  "picker.hideUrl": "Hide the manual link input",
  "picker.showUrl": "Or paste an external URL link (optional)",
  "picker.urlA11y": "Enter an optional attachment link",

  "report.sheetTitle": "Digital Report Card (PDF)",
  "report.schoolUnset": "[School name not set]",
  "report.semesterLabel": "Sem. {semester} · {year}",
  "report.studentMeta": "{className} · ID {nis}",
  "report.emptyTitle": "Report Card Grades Not Available",
  "report.emptyBody":
    "The subject grades for this period are not available yet. Check again after the teachers enter the grades.",
  "report.colSubject": "Subject",
  "report.colFinal": "Final",
  "report.predicate": "Grade {predicate} ({label})",
  "report.average": "Final Average",
  "report.attendance": "Attendance",
  "report.attendanceShort": "P {present} · S {sick} · E {leave} · A {absent}",
  "report.weightNote":
    "Final grade weights: 40% quiz average + 30% midterm + 30% final. This document is the NeoSchola Digital Learning Summary, not a replacement for the official e-Report.",
  "report.preparing": "Preparing...",
  "report.savePdf": "Print / Save PDF",
  "report.close": "Close",
  "report.exportFailed": "Could not export the PDF report card.",
  "report.prepareFailed": "Could not prepare the PDF document.",

  "pdf.docTitle": "Digital Report Card / Exam Learning Summary",
  "pdf.badge": "Semester {semester} · AY {year}",
  "pdf.student": "Student Name",
  "pdf.class": "Class",
  "pdf.nis": "Student ID",
  "pdf.printDate": "Print Date",
  "pdf.section": "Exam Score Achievement (Quiz, Midterm, Final)",
  "pdf.colNo": "No.",
  "pdf.colSubject": "Subject",
  "pdf.colFinal": "Final",
  "pdf.colPredicate": "Grade",
  "pdf.colNotes": "Teacher Note",
  "pdf.subjectCount": "Number of Subjects: {count}",
  "pdf.average": "Final Score Average: {score} / 100",
  "pdf.weight":
    "Final score weights: 40% daily quiz (UH) average + 30% midterm + 30% final (normalized when some exams are not held yet). Grades: A (≥90), B (80-89), C (70-79), D (<70).",
  "pdf.attendanceTitle": "Attendance Summary",
  "pdf.present": "Present",
  "pdf.sick": "Sick",
  "pdf.leave": "Excused",
  "pdf.absent": "Unexcused (Absent)",
  "pdf.days": "{count} days",
  "pdf.know": "Acknowledged by,",
  "pdf.parent": "Parent / Guardian",
  "pdf.homeroom": "Homeroom Teacher",
  "pdf.disclaimer":
    "This document is the NeoSchola Digital Report Card / Learning Summary for parent monitoring, not a replacement for the official e-Report document.",
  "pdf.printOpenFailed": "Could not open the PDF print dialog in the browser.",
  "pdf.printUnsupported": "This browser does not support PDF printing.",
  "pdf.fallbackTitle": "DIGITAL REPORT CARD - {school}",
  "pdf.fallbackName": "Name: {name} ({className}) | Student ID: {nis}",
  "pdf.fallbackSemester": "Semester {semester} | AY {year}",
  "pdf.fallbackRow":
    "- {subject}: Quiz {uh}, Midterm {uts}, Final {uas} => Final {final} ({predicate})",
  "pdf.shareTitle": "Digital Report Card {name}",
  "pdf.studentFallback": "Student",
  "pdf.filePrefix": "Digital-Report",

  "bulk.invalidMonth":
    "The month period is not valid. Use MM/YYYY, for example 12/2026.",
  "bulk.invalidDueDate":
    "The due date is not valid. Use DD/MM/YYYY, for example 10/01/2027.",
  "bulk.invalidCalendarDate": "The due date does not exist in the calendar.",

  "childSwitcher.studentFallback": "Student",
  "childSwitcher.shortFallback": "Student",
  "childSwitcher.nisMeta": "{className} - ID {nis}",
  "childSwitcher.selectPrompt": "Select Child:",
  "childSwitcher.selectA11y": "Select {name}, {className}",
  "modal.closeA11y": "Close modal",
  "modal.dialogFallback": "Modal dialog",
  "modal.closeFormA11y": "Close form",

  "shell.skipToMain": "Skip to main content",
  "shell.mainNavA11y": "Main navigation",
  "shell.groupMain": "Main Menu",
  "shell.groupMore": "More",
  "shell.collapseNavA11y": "Collapse navigation",
  "shell.expandNavA11y": "Expand navigation",
  "shell.collapse": "Collapse",
  "shell.logoutA11y": "Sign out",
  "shell.logout": "Sign out",
  "topBar.profileFallback": "Profile",
  "topBar.userFallback": "User",
  "topBar.announcementsA11y": "School announcements",
  "topBar.notificationsA11y": "Notifications",
  "topBar.notificationsUnreadA11y": "Notifications, {count} unread",
  "topBar.profileA11y": "User profile",
  "trend.empty": "No attendance data for this period yet.",
  "banner.urgent": "URGENT",
  "banner.recent": "Latest",
  "banner.openA11y": "Open announcement: {title}",
  "banner.readMore": "Read more",
  "banner.dismissA11y": "Dismiss announcement",

  "interact.holding": "Keep holding...",
  "interact.confirmed": "Confirmed",
  "interact.holdHint":
    "Press and hold to confirm this bulk action, or press Enter on the keyboard",
  "interact.verified": "Verified",
  "interact.swipeHint":
    "Swipe right to confirm, or press Enter on the keyboard",
  "interact.processing": "Processing...",
  "interact.copy": "Copy",
  "interact.copied": "Copied",
  "interact.ackIdle": "Confirm Read",
  "interact.ackDone": "Confirmed",

  "attRow.nis": "ID: {nis}",
  "attRow.closeNotesA11y": "Close note for {name}",
  "attRow.openNotesA11y": "Open note for {name}",
  "attRow.approvedSick": "Sick leave approved",
  "attRow.approvedLeave": "Leave approved",
  "attRow.statusGroupA11y": "Attendance status for {name}",
  "attRow.statusOptionA11y": "{status} for {name}",
  "attRow.notesPlaceholder": "Notes or remarks...",
  "attRow.notesLockedPlaceholder": "Attendance notes are locked",
  "attRow.notesInputA11y": "Attendance notes for {name}",
  "attRow.notesPreview": "Note: {notes}",

  "share.announcement":
    "{category} announcement published on {publishedAt}. Open NeoSchola to read more.",
};
