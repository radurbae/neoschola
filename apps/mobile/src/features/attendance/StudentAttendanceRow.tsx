import React from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AttendanceStatus, LeaveType } from "@neoschola/shared";
import {
  Avatar,
  Badge,
  Input,
  SpringPressable,
  type BadgeVariant,
} from "../../components/ui";
import type { ClassAttendanceItem } from "../../lib/api";
import {
  bento,
  radius,
  shadcn,
  spacing,
  touchTarget,
  typography,
} from "../../theme/tokens";
import { useI18n } from "../../i18n";
import { tr } from "../../i18n/runtime";

export function getStatusBadgeMeta(status: AttendanceStatus): {
  label: string;
  bg: string;
  text: string;
  badgeVariant: BadgeVariant;
} {
  switch (status) {
    case AttendanceStatus.HADIR:
      return {
        label: tr("attendance.status.present"),
        bg: bento.mint,
        text: bento.mintText,
        badgeVariant: "success",
      };
    case AttendanceStatus.SAKIT:
      return {
        label: tr("attendance.status.sick"),
        bg: bento.butter,
        text: bento.butterText,
        badgeVariant: "warning",
      };
    case AttendanceStatus.IZIN:
      return {
        label: tr("attendance.status.leave"),
        bg: bento.iceBlue,
        text: bento.iceBlueText,
        badgeVariant: "info",
      };
    case AttendanceStatus.ALPA:
      return {
        label: tr("attendance.status.absent"),
        bg: shadcn.status.danger.bg,
        text: shadcn.status.danger.text,
        badgeVariant: "destructive",
      };
  }
}

export interface StudentAttendanceRowProps {
  student: ClassAttendanceItem;
  status: AttendanceStatus;
  notes: string;
  notesExpanded: boolean;
  canSubmit: boolean;
  readOnly?: boolean;
  onStatusChange: (status: AttendanceStatus) => void;
  onNotesChange: (notes: string) => void;
  onToggleNotes: () => void;
  style?: StyleProp<ViewStyle>;
}

export function StudentAttendanceRow({
  student,
  status,
  notes,
  notesExpanded,
  canSubmit,
  readOnly = false,
  onStatusChange,
  onNotesChange,
  onToggleNotes,
  style,
}: StudentAttendanceRowProps) {
  const { t } = useI18n();
  const hasNotes = notes.trim().length > 0;
  const statusBadge = getStatusBadgeMeta(status);
  const showNotesToggle = !readOnly && (status !== AttendanceStatus.HADIR || hasNotes || notesExpanded);

  const statusOptions: Array<{
    status: AttendanceStatus;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    activeColor: string;
    activeStyle: StyleProp<ViewStyle>;
    activeTextStyle: StyleProp<TextStyle>;
  }> = [
    {
      status: AttendanceStatus.HADIR,
      label: t("attendance.status.present"),
      icon: "checkmark-circle",
      activeColor: bento.mintText,
      activeStyle: styles.toggleHadirActive,
      activeTextStyle: styles.toggleHadirTextActive,
    },
    {
      status: AttendanceStatus.SAKIT,
      label: t("attendance.status.sick"),
      icon: "medkit",
      activeColor: bento.butterText,
      activeStyle: styles.toggleSakitActive,
      activeTextStyle: styles.toggleSakitTextActive,
    },
    {
      status: AttendanceStatus.IZIN,
      label: t("attendance.status.leave"),
      icon: "document-text",
      activeColor: bento.iceBlueText,
      activeStyle: styles.toggleIzinActive,
      activeTextStyle: styles.toggleIzinTextActive,
    },
    {
      status: AttendanceStatus.ALPA,
      label: t("attendance.status.absent"),
      icon: "alert-circle",
      activeColor: shadcn.status.danger.text,
      activeStyle: styles.toggleAlpaActive,
      activeTextStyle: styles.toggleAlpaTextActive,
    },
  ];

  return (
    <View style={[styles.studentCard, style]}>
      <View style={styles.studentHeader}>
        <Avatar name={student.student_name} size="sm" style={styles.studentAvatar} />
        <View style={styles.studentInfoCol}>
          <Text style={styles.studentName} numberOfLines={1}>
            {student.student_name}
          </Text>
          <Text style={styles.studentNis}>
            {t("attRow.nis", { nis: student.nis })}
          </Text>
        </View>
        {readOnly ? (
          <View style={[styles.statusSummaryPill, { backgroundColor: statusBadge.bg }]}>
            <Text style={[styles.statusSummaryText, { color: statusBadge.text }]}>
              {statusBadge.label}
            </Text>
          </View>
        ) : showNotesToggle ? (
          <SpringPressable
            onPress={onToggleNotes}
            style={[
              styles.notesToggleButton,
              (hasNotes || notesExpanded) && styles.notesToggleButtonActive,
            ]}
            accessibilityRole="button"
            accessibilityLabel={
              notesExpanded
                ? t("attRow.closeNotesA11y", { name: student.student_name })
                : t("attRow.openNotesA11y", { name: student.student_name })
            }
          >
            <Ionicons
              name={hasNotes ? "chatbox-ellipses" : "chatbox-ellipses-outline"}
              size={18}
              color={
                hasNotes || notesExpanded
                  ? bento.iceBlueText
                  : shadcn.mutedForeground
              }
            />
          </SpringPressable>
        ) : null}
      </View>

      {Boolean(student.approved_leave_id) && (
        <View style={styles.approvedLeaveBadgeRow}>
          <Badge
            variant={
              student.approved_leave_type === LeaveType.SAKIT ? "warning" : "info"
            }
            label={
              student.approved_leave_type === LeaveType.SAKIT
                ? t("attRow.approvedSick")
                : t("attRow.approvedLeave")
            }
          />
        </View>
      )}

      {!readOnly && (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t("attRow.statusGroupA11y", {
            name: student.student_name,
          })}
          style={[styles.toggleRow, !canSubmit && styles.toggleRowLocked]}
        >
          {statusOptions.map((option) => {
            const isActive = status === option.status;
            return (
              <SpringPressable
                key={option.status}
                disabled={!canSubmit}
                style={[
                  styles.toggleButton,
                  isActive ? option.activeStyle : styles.toggleButtonInactive,
                ]}
                onPress={() => onStatusChange(option.status)}
                accessibilityRole="radio"
                accessibilityState={{ checked: status === option.status, disabled: !canSubmit }}
                accessibilityLabel={t("attRow.statusOptionA11y", {
                  status: option.label,
                  name: student.student_name,
                })}
              >
                <Ionicons
                  name={option.icon}
                  size={14}
                  color={
                    isActive ? option.activeColor : shadcn.mutedForeground
                  }
                />
                <Text
                  style={[
                    styles.toggleButtonText,
                    isActive
                      ? option.activeTextStyle
                      : styles.toggleButtonTextInactive,
                  ]}
                  numberOfLines={1}
                >
                  {option.label}
                </Text>
              </SpringPressable>
            );
          })}
        </View>
      )}

      {notesExpanded && !readOnly ? (
        <Input
          placeholder={
            canSubmit
              ? t("attRow.notesPlaceholder")
              : t("attRow.notesLockedPlaceholder")
          }
          value={notes}
          editable={canSubmit}
          onChangeText={onNotesChange}
          containerStyle={styles.notesInputContainer}
          style={styles.notesInput}
          accessibilityLabel={t("attRow.notesInputA11y", {
            name: student.student_name,
          })}
        />
      ) : hasNotes ? (
        <View style={styles.notesPreviewRow}>
          <Text style={styles.notesPreviewText} numberOfLines={2}>
            {t("attRow.notesPreview", { notes })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  studentCard: {
    backgroundColor: shadcn.card,
    borderRadius: radius.xxl,
    borderWidth: 1,
    borderColor: shadcn.border,
    padding: spacing.md + 2,
  },
  studentHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  studentAvatar: {
    flexShrink: 0,
  },
  studentInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  studentName: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.sm,
    fontWeight: typography.weight.semibold,
    color: shadcn.foreground,
  },
  studentNis: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: shadcn.mutedForeground,
    fontVariant: ["tabular-nums"],
  },
  statusSummaryPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    flexShrink: 0,
  },
  statusSummaryText: {
    fontFamily: typography.family.semibold,
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontVariant: ["tabular-nums"],
  },
  notesToggleButton: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  notesToggleButtonActive: {
    backgroundColor: bento.iceBlue,
  },
  approvedLeaveBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.xs + 2,
  },
  toggleRow: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  toggleRowLocked: {
    opacity: 0.65,
  },
  toggleButton: {
    flex: 1,
    flexDirection: "row",
    minHeight: touchTarget.minHeight,
    minWidth: 0,
    gap: 4,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  toggleButtonInactive: {
    backgroundColor: shadcn.secondary,
    borderColor: shadcn.border,
  },
  toggleButtonText: {
    fontFamily: typography.family.bold,
    fontSize: typography.size.xs,
    fontWeight: typography.weight.bold,
    flexShrink: 1,
  },
  toggleButtonTextInactive: {
    color: shadcn.mutedForeground,
  },
  toggleHadirActive: {
    backgroundColor: bento.mint,
    borderColor: bento.mintText,
  },
  toggleHadirTextActive: {
    color: bento.mintText,
  },
  toggleSakitActive: {
    backgroundColor: bento.butter,
    borderColor: bento.butterText,
  },
  toggleSakitTextActive: {
    color: bento.butterText,
  },
  toggleIzinActive: {
    backgroundColor: bento.iceBlue,
    borderColor: bento.iceBlueText,
  },
  toggleIzinTextActive: {
    color: bento.iceBlueText,
  },
  toggleAlpaActive: {
    backgroundColor: shadcn.status.danger.bg,
    borderColor: shadcn.status.danger.border,
  },
  toggleAlpaTextActive: {
    color: shadcn.status.danger.text,
  },
  notesInputContainer: {
    marginTop: spacing.sm,
    marginBottom: 0,
  },
  notesInput: {
    marginTop: 0,
  },
  notesPreviewRow: {
    marginTop: spacing.sm,
    minHeight: touchTarget.minHeight,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: bento.pillSurface,
  },
  notesPreviewText: {
    fontFamily: typography.family.regular,
    fontSize: typography.size.xs,
    color: bento.pastelMutedText,
  },
});
