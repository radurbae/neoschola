import { staffAnnouncementsId } from "./staffAnnouncements.id";

/** English — bagian pengumuman staf. */
export const staffAnnouncementsEn: Record<
  keyof typeof staffAnnouncementsId,
  string
> = {
  "staffAnn.title": "Announcements",
  "staffAnn.subtitle": "Official notices for the whole school community",
  "staffAnn.create": "Create Announcement",
  "staffAnn.createA11y": "Create a new announcement",
  "staffAnn.feedbackClose": "Close the feedback message",

  "staffAnn.summary.published": "Published",
  "staffAnn.summary.pinned": "Pinned",
  "staffAnn.summary.urgent": "Urgent",

  "staffAnn.filter.all": "All",
  "staffAnn.filter.allA11y": "All announcements, {count} items",
  "staffAnn.filter.schoolA11y": "Filter announcements in the school category",
  "staffAnn.filter.classA11y": "Filter announcements in the class category",
  "staffAnn.filter.activityA11y": "Filter announcements in the activity category",
  "staffAnn.filter.urgentA11y": "Filter announcements in the urgent category",

  "staffAnn.category.school": "School",
  "staffAnn.category.class": "Class",
  "staffAnn.category.activity": "Activity",
  "staffAnn.category.urgent": "Urgent",

  "staffAnn.loading": "Loading the announcement list...",
  "staffAnn.error.title": "Could Not Load Announcements",
  "staffAnn.error.load": "Could not load the school announcements. Please try again.",
  "staffAnn.retry": "Try Again",
  "staffAnn.empty.title": "No Announcements Yet",
  "staffAnn.empty.body": "No announcement was published for this category yet.",

  "staffAnn.card.readA11y": "Read the announcement details for {title}",
  "staffAnn.readCount": "Read {read}/{target}",
  "staffAnn.pinned": "Pinned",
  "staffAnn.authorFallback": "School Staff",

  "staffAnn.detail.title": "Announcement Details",
  "staffAnn.detail.author": "Published by: {name}",
  "staffAnn.reads.title": "Read Confirmation ({read}/{target})",
  "staffAnn.reads.error": "Could not load the read confirmation list.",
  "staffAnn.reads.loading": "Loading the reader list...",
  "staffAnn.reads.empty": "No recipient has confirmed the read yet.",
  "staffAnn.role.guardian": "Parent",
  "staffAnn.role.teacher": "Teacher",
  "staffAnn.role.staff": "Staff",
  "staffAnn.share": "Share the summary to WhatsApp",
  "staffAnn.shareA11y": "Share the announcement summary to WhatsApp",
  "staffAnn.shareError": "Could not open WhatsApp. Try again.",
  "staffAnn.close": "Close",
  "staffAnn.closeA11y": "Close the announcement details dialog",

  "staffAnn.form.title": "Publish a New Announcement",
  "staffAnn.form.errorTitle": "Form Problem",
  "staffAnn.form.titleLabel": "Announcement Title",
  "staffAnn.form.titlePlaceholder":
    "Example: Notice of a National Holiday Closure",
  "staffAnn.form.titleA11y": "Enter the announcement title",
  "staffAnn.form.contentLabel": "Announcement Content",
  "staffAnn.form.contentPlaceholder":
    "Write the full announcement content clearly...",
  "staffAnn.form.contentA11y": "Enter the announcement content",
  "staffAnn.form.categoryLabel": "Announcement Category",
  "staffAnn.form.categoryA11y": "Choose the category {category}",
  "staffAnn.form.targetLabel": "Target Audience",
  "staffAnn.form.targetA11y": "Target audience {label}",
  "staffAnn.form.classLabel": "Choose the Study Group (Target Class)",
  "staffAnn.form.classA11y": "Target study group {name}",
  "staffAnn.form.pinTitle": "Pin to the Top",
  "staffAnn.form.pinDesc": "Show this announcement at the very top",
  "staffAnn.form.pinA11y": "Pin announcement option",
  "staffAnn.form.submitting": "Publishing...",
  "staffAnn.form.submit": "Publish Announcement",
  "staffAnn.form.submitA11y": "Confirm publishing the new announcement",
  "staffAnn.form.error.title": "The announcement title needs at least 3 characters.",
  "staffAnn.form.error.content":
    "The announcement content needs at least 5 characters.",
  "staffAnn.error.create": "Could not create the announcement. Check the form again.",
  "staffAnn.success.title": "Succeeded",
  "staffAnn.success.body": "The announcement was published.",

  "staffAnn.audience.all": "Everyone",
  "staffAnn.audience.guardian": "Parents",
  "staffAnn.audience.teacher": "Teachers & Staff",
  "staffAnn.audience.class": "Class {name}",
};
