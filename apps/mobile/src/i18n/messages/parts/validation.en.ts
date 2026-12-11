/**
 * English — validation messages that the API sends as error codes.
 *
 * Keys match the `ValidationCode` values in `@neoschola/shared`.
 */
export const validationEn = {
  "validation.email.invalid": "The email format is not valid.",
  "validation.password.min6": "The password needs at least 6 characters.",
  "validation.password.currentRequired": "Your current password is required.",
  "validation.password.newMin8": "The new password needs at least 8 characters.",
  "validation.password.newMax128": "The new password can have at most 128 characters.",
  "validation.password.min8": "The password needs at least 8 characters.",
  "validation.school.nameMin": "The school name needs at least 2 characters.",
  "validation.school.bankNameMin": "The bank name needs at least 2 characters.",
  "validation.school.bankAccountMin":
    "The account number needs at least 4 characters.",
  "validation.school.bankHolderMin":
    "The account holder name needs at least 2 characters.",
  "validation.school.receiptNoteMin":
    "The receipt note needs at least 5 characters.",
  "validation.account.resetTargetRequired":
    "Fill in the user_id or the email of the target account.",
  "validation.date.startInvalid":
    "The start date must be a valid YYYY-MM-DD date.",
  "validation.date.endInvalid":
    "The end date must be a valid YYYY-MM-DD date.",
  "validation.date.dueInvalid":
    "The due date must be a valid YYYY-MM-DD date.",
  "validation.leave.reasonMin": "The leave reason needs at least 3 characters.",
  "validation.leave.reasonMax": "The leave reason can have at most 2000 characters.",
  "validation.attachment.internalRequired":
    "The attachment must be a file uploaded through /api/attachments/:id.",
  "validation.assignment.titleMin":
    "The assignment title needs at least 3 characters.",
  "validation.announcement.titleMin": "The title needs at least 3 characters.",
  "validation.announcement.contentMin":
    "The announcement body needs at least 5 characters.",
  "validation.thread.subjectMin": "The subject needs at least 3 characters.",
  "validation.thread.messageRequired": "The message cannot be empty.",
  "validation.message.required": "The message text cannot be empty.",
  "validation.invoice.titleMin": "The bill title needs at least 3 characters.",
  "validation.invoice.monthFormat":
    "The billing month must use YYYY-MM (example: 2026-12).",
  "validation.invoice.amountPositive": "The amount must be greater than 0.",
  "validation.invoice.amountInteger":
    "The amount must be a whole number of Rupiah.",
  "validation.invoice.amountOverrideInteger":
    "The adjusted amount must be a whole number of Rupiah.",
  "validation.invoice.amountOverridePositive":
    "The adjusted amount must be greater than 0.",
  "validation.bulk.classIdsRequired":
    "Select at least 1 class when the bills cover specific classes.",
  "validation.payment.methodMax":
    "The payment method can have at most 200 characters.",
  "validation.payment.refMax":
    "The reference number can have at most 200 characters.",
  "validation.payment.noteMax":
    "The proof note can have at most 1000 characters.",
  "validation.payment.proofInternalRequired":
    "The payment proof must be a file uploaded through /api/attachments/:id.",
  "validation.payment.proofRequired":
    "A payment proof or reference is required.",
  "validation.class.nameMin": "The class name needs at least 2 characters.",
  "validation.class.gradeMin": "The grade level must be at least 1.",
  "validation.class.gradeMax": "The grade level can be at most 12.",
  "validation.class.academicYearRequired": "The academic year is required.",
  "validation.teacher.nameMin": "The teacher name needs at least 2 characters.",
  "validation.teacher.emailInvalid": "The teacher email format is not valid.",
  "validation.schedule.classRequired": "Select a class first.",
  "validation.schedule.startFormatExample":
    "The start time must use HH:MM (example: 07:30).",
  "validation.schedule.endFormatExample":
    "The end time must use HH:MM (example: 09:00).",
  "validation.schedule.startFormat": "The start time must use HH:MM.",
  "validation.schedule.endFormat": "The end time must use HH:MM.",
  "validation.schedule.subjectMin":
    "The subject needs at least 2 characters.",
  "validation.schedule.roomRequired": "The room is required.",
  "validation.schedule.timeOrder":
    "The end time must be later than the start time.",
  "validation.credentials.min": "Export at least 1 credential.",
  "validation.credentials.max": "Export at most 500 credentials at a time.",
  "validation.import.fileRequired": "Upload an Excel file first.",
  "validation.import.fileTooLarge":
    "The Excel file data is larger than the 5 MB limit.",
} as const;
