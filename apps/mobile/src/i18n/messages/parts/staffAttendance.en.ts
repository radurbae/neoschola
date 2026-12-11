import { staffAttendanceId } from "./staffAttendance.id";

/** English — bagian presensi staf. */
export const staffAttendanceEn: Record<keyof typeof staffAttendanceId, string> =
  {
    "attStaff.title": "Lesson Attendance",
    "attStaff.subtitle.admin":
      "Student attendance recap per lesson (read only)",
    "attStaff.subtitle.teacher":
      "Filled by the subject teacher during the lesson",
    "attStaff.export.a11y": "Export the monthly attendance recap to Excel",

    "attStaff.classPicker.choose": "Choose a class",
    "attStaff.classPicker.none": "not chosen yet",
    "attStaff.classPicker.a11y": "Choose a study group or class, now {name}",
    "attStaff.classFallback": "Class Attendance",
    "attStaff.noTodayHint":
      "No lesson today. Attendance can only be filled on the scheduled day of each session.",
    "attStaff.session.a11y":
      "Choose the lesson {subject}, {day} {start} to {end}, teacher {teacher}",
    "attStaff.filter.today": "Today",
    "attStaff.filter.all": "All",
    "attStaff.filter.todayA11y": "Show today's schedule only",
    "attStaff.filter.allA11y": "Show every lesson schedule",
    "attStaff.search.placeholder": "Search a name or ID…",
    "attStaff.search.a11y": "Search students by name or ID",
    "attStaff.search.clear": "Clear the search",

    "attStaff.error.schedules": "Could not load the teaching schedule. Please try again.",
    "attStaff.error.attendance":
      "Could not load the class attendance list. Please try again.",
    "attStaff.error.save":
      "Could not save the class attendance. Please try again in a moment.",
    "attStaff.error.loadTitle": "Could Not Load Data",
    "attStaff.retry": "Try Again",
    "attStaff.loading": "Loading the class student list...",
    "attStaff.success.title": "Attendance Saved",
    "attStaff.error.saveTitle": "Attendance Save Problem",

    "attStaff.empty.noSchedule.title": "No Teaching Schedule Yet",
    "attStaff.empty.noSchedule.body":
      "Only the subject teacher can fill attendance, following the schedule registered on your account.",
    "attStaff.empty.noStudents.title": "No Students",
    "attStaff.empty.noStudents.body":
      "No student data is registered in this study group yet.",
    "attStaff.empty.noMatch.title": "No Student Matches",
    "attStaff.empty.noMatch.body": "No name or ID matches \"{query}\".",
    "attStaff.empty.noMatch.action": "Clear Search",

    "attStaff.count.filtered": "{filtered} of {total} students",
    "attStaff.count.summary": "{count} students",
    "attStaff.count.unsaved": "{count} not saved",
    "attStaff.count.saved": "saved",
    "attStaff.markAll": "Mark All Present",
    "attStaff.markAllA11y": "Mark every student as present",

    "attStaff.saveSummary":
      "Present {hadir} · Sick {sakit} · Excused {izin} · Absent {alpa}",
    "attStaff.save.saving": "Saving...",
    "attStaff.save.saved": "Saved",
    "attStaff.save.pickSession": "Choose a Lesson",
    "attStaff.save.notOpen": "Attendance Not Open Yet",
    "attStaff.save.closed": "Attendance Closed",
    "attStaff.save.action": "Save Class Attendance",
    "attStaff.save.a11y": "Save the whole class attendance data",

    "attStaff.classPicker.title": "Choose a Class",
    "attStaff.classPicker.groupA11y": "Choose a study group or class",
    "attStaff.classPicker.optionA11y": "Choose the study group {name}",

    "attStaff.confirm.title": "Confirm the Attendance",
    "attStaff.confirm.sessionMeta": "{day} · {start} - {end} WIB · {teacher}",
    "attStaff.confirm.intro":
      "{count} students are recorded as not present on {date}{session}. Make sure the status is correct before you save.",
    "attStaff.confirm.introSession":
      " for the lesson {subject} ({start} - {end} WIB)",
    "attStaff.confirm.notePrefix": "Note: {notes}",
    "attStaff.confirm.notifyTitle":
      "Send the automatic system notification to parents",
    "attStaff.confirm.notifyDesc":
      "Parents get the notice right away in NeoSchola",
    "attStaff.confirm.notifyA11y":
      "Send the automatic system notification to parents",
    "attStaff.confirm.previewTitle": "System Notification Preview",
    "attStaff.confirm.previewBody":
      "The automatic system message goes straight to each parent for the {count} students above, with no typing needed.",
    "attStaff.confirm.errorTitle": "Could Not Save the Attendance",
    "attStaff.confirm.review": "Check Again",
    "attStaff.confirm.reviewA11y": "Check the attendance list again",
    "attStaff.confirm.saveNotify": "Save & Notify Parents",
    "attStaff.confirm.saveNoNotify": "Save Without Notice",
    "attStaff.confirm.saveNotifyA11y":
      "Save the attendance and notify the parents",
    "attStaff.confirm.saveNoNotifyA11y": "Save the attendance without a notification",

    "attStaff.export.title": "Export Attendance Recap (.xlsx)",
    "attStaff.export.monthLabel": "Month Period",
    "attStaff.export.prevMonth": "Previous month",
    "attStaff.export.nextMonth": "Next month",
    "attStaff.export.scopeLabel": "Class Scope",
    "attStaff.export.chipA11y": "Export {name}",
    "attStaff.export.selectedChip": "Selected Class",
    "attStaff.export.allSchool": "All School Classes",
    "attStaff.export.allHomeroom": "All Homeroom Classes",
    "attStaff.export.allSchoolA11y": "Export every school class",
    "attStaff.export.allHomeroomA11y": "Export every homeroom class",
    "attStaff.export.infoSchool": "Every school class will be exported.",
    "attStaff.export.infoHomeroom":
      "Every class of your homeroom group will be exported.",
    "attStaff.export.downloadError": "Download Failed",
    "attStaff.export.success": "Succeeded",
    "attStaff.export.preparing": "Preparing the File...",
    "attStaff.export.download": "Download .xlsx",
    "attStaff.export.webOnly":
      "Excel downloads are currently available in the Web version.",
    "attStaff.export.done": "The file {filename} was downloaded.",
    "attStaff.export.error":
      "Could not download the attendance recap. Please try again.",

    "attStaff.success.saved":
      "Attendance{session} was saved ({count} students present).",
    "attStaff.success.notified":
      "Attendance{session} for {count} students was saved · The system notification reached {notified} parents.",
    "attStaff.success.noGuardian":
      "Attendance{session} for {count} students was saved · No linked parent account can receive the notification.",
    "attStaff.success.silent":
      "Attendance{session} for {count} students was saved without a notification.",

    "attStaff.window.wrongDay":
      "The {subject} attendance only opens on {day} from {start} to {end} WIB.",
    "attStaff.window.notStarted":
      "The {subject} lesson has not started. Attendance opens from {start} to {end} WIB.",
    "attStaff.window.closed":
      "The {subject} lesson has ended ({end} WIB). Attendance entry is closed.",
    "attStaff.window.open":
      "Attendance entry stays open until {end} WIB.",
    "attStaff.status.open": "Open",
    "attStaff.status.notStarted": "Not Started",
    "attStaff.status.closed": "Closed",
    "attStaff.window.openPill": "Open until {end}",
    "attStaff.window.notStartedPill": "Not open yet",
    "attStaff.pill.admin": "Admin Recap",

    "attStaff.day.senin": "Monday",
    "attStaff.day.selasa": "Tuesday",
    "attStaff.day.rabu": "Wednesday",
    "attStaff.day.kamis": "Thursday",
    "attStaff.day.jumat": "Friday",
    "attStaff.day.sabtu": "Saturday",
    "attStaff.day.minggu": "Sunday",
  };
