import React, { useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Sheet, Button, Badge, Separator } from "./ui";
import { useI18n } from "../i18n";
import {
  exportReportCardPdf,
  type ReportCardPdfData,
} from "../lib/reportCardPdf";
import {
  bento,
  shadcn,
  spacing,
  radius,
  typography,
  touchTarget,
} from "../theme/tokens";

interface ReportCardPreviewSheetProps {
  visible: boolean;
  onClose: () => void;
  data: ReportCardPdfData | null;
}

function fmtScore(val: number | null): string {
  if (val === null) return "-";
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

export function ReportCardPreviewSheet({
  visible,
  onClose,
  data,
}: ReportCardPreviewSheetProps) {
  const { t } = useI18n();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const handleExport = async () => {
    if (!data || exporting) return;
    setExporting(true);
    setExportError(null);
    try {
      const res = await exportReportCardPdf(data);
      if (!res.ok) {
        setExportError(res.message || t("report.prepareFailed"));
      }
    } catch (err: any) {
      setExportError(err?.message || t("report.exportFailed"));
    } finally {
      setExporting(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={() => {
        setExportError(null);
        onClose();
      }}
      title={t("report.sheetTitle")}
      variant="floating"
    >
      {data && (
        <View style={styles.body}>
          {/* Header Identitas Rapor */}
          <View style={styles.headerBox}>
            <View style={styles.headerTopRow}>
              <Text style={styles.schoolName} numberOfLines={1}>
                {data.schoolName || t("report.schoolUnset")}
              </Text>
              <Badge
                label={t("report.semesterLabel", {
                  semester: data.semester,
                  year: data.academicYear,
                })}
                variant="outline"
              />
            </View>
            <Text style={styles.studentName}>{data.studentName}</Text>
            <Text style={styles.studentMeta}>
              {t("report.studentMeta", {
                className: data.className,
                nis: data.nis || "-",
              })}
            </Text>
          </View>

          {data.rows.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <Ionicons
                  name="document-text-outline"
                  size={24}
                  color={shadcn.mutedForeground}
                />
              </View>
              <Text style={styles.emptyTitle}>{t("report.emptyTitle")}</Text>
              <Text style={styles.emptyDesc}>{t("report.emptyBody")}</Text>
              <Button
                title={t("report.close")}
                variant="outline"
                onPress={() => {
                  setExportError(null);
                  onClose();
                }}
                style={styles.emptyCloseBtn}
              />
            </View>
          ) : (
            <>
              {/* Tabel Ringkas Nilai Ujian per Mapel */}
              <View style={styles.tableCard}>
                <View style={styles.tableHeaderRow}>
                  <Text style={[styles.colSubject, styles.thText]}>
                    {t("report.colSubject")}
                  </Text>
                  <Text style={[styles.colScore, styles.thText]}>UH</Text>
                  <Text style={[styles.colScore, styles.thText]}>UTS</Text>
                  <Text style={[styles.colScore, styles.thText]}>UAS</Text>
                  <Text style={[styles.colFinal, styles.thText]}>
                    {t("report.colFinal")}
                  </Text>
                </View>

                {data.rows.map((row) => (
                  <React.Fragment key={row.subject}>
                    <Separator />
                    <View style={styles.tableDataRow}>
                      <View style={styles.colSubject}>
                        <Text style={styles.subjectText} numberOfLines={1}>
                          {row.subject}
                        </Text>
                        <Text style={styles.predicateSub}>
                          {t("report.predicate", {
                            predicate: row.predicate,
                            label: row.predicateLabel,
                          })}
                        </Text>
                      </View>
                      <Text style={[styles.colScore, styles.tdScore]}>
                        {fmtScore(row.uhAvg)}
                      </Text>
                      <Text style={[styles.colScore, styles.tdScore]}>
                        {fmtScore(row.utsScore)}
                      </Text>
                      <Text style={[styles.colScore, styles.tdScore]}>
                        {fmtScore(row.uasScore)}
                      </Text>
                      <View style={styles.colFinal}>
                        <View style={styles.finalPill}>
                          <Text style={styles.finalPillText}>{row.finalScore}</Text>
                        </View>
                      </View>
                    </View>
                  </React.Fragment>
                ))}
              </View>

              {/* Rata-rata & Rekap Kehadiran */}
              <View style={styles.summaryRow}>
                <View style={[styles.summaryBox, { backgroundColor: bento.iceBlue }]}>
                  <Text style={[styles.summaryLabel, { color: bento.iceBlueText }]}>
                    {t("report.average")}
                  </Text>
                  <Text style={styles.summaryValue}>{data.overallAverage} / 100</Text>
                </View>
                {data.attendanceSummary && (
                  <View style={[styles.summaryBox, { backgroundColor: bento.mint }]}>
                    <Text style={[styles.summaryLabel, { color: bento.mintText }]}>
                      {t("report.attendance")}
                    </Text>
                    <Text style={styles.summaryValue}>
                      {t("report.attendanceShort", {
                        present: data.attendanceSummary.hadir,
                        sick: data.attendanceSummary.sakit,
                        leave: data.attendanceSummary.izin,
                        absent: data.attendanceSummary.alpa,
                      })}
                    </Text>
                  </View>
                )}
              </View>

              <Text style={styles.disclaimerText}>
                {t("report.weightNote")}
              </Text>

              {Boolean(exportError) && (
                <Text style={styles.errorText}>{exportError}</Text>
              )}

              <View style={styles.actionsRow}>
                <Button
                  title={t("report.close")}
                  variant="outline"
                  onPress={() => {
                    setExportError(null);
                    onClose();
                  }}
                  style={styles.closeBtn}
                />
                <Button
                  title={
                    exporting ? t("report.preparing") : t("report.savePdf")
                  }
                  variant="default"
                  loading={exporting}
                  onPress={handleExport}
                  leftIcon={
                    <Ionicons
                      name="document-text-outline"
                      size={17}
                      color={shadcn.primaryForeground}
                    />
                  }
                  style={styles.exportBtn}
                />
              </View>
            </>
          )}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: spacing.md,
  },
  headerBox: {
    backgroundColor: bento.pillSurface,
    borderRadius: radius.xl,
    padding: spacing.md,
    gap: 3,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  schoolName: {
    flex: 1,
    minWidth: 0,
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.semibold,
    color: bento.pastelMutedText,
  },
  studentName: {
    fontSize: typography.size.base,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    marginTop: 2,
  },
  studentMeta: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
  tableCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.surface,
    overflow: "hidden",
  },
  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: bento.pillSurface,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    gap: 6,
  },
  tableDataRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    gap: 6,
  },
  colSubject: {
    flex: 1.8,
    minWidth: 0,
  },
  colScore: {
    width: 36,
    textAlign: "center",
  },
  colFinal: {
    width: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  thText: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontFamily: typography.family.bold,
    color: bento.pastelMutedText,
  },
  subjectText: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  predicateSub: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  tdScore: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.medium,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  finalPill: {
    minWidth: 34,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: bento.obsidian,
    alignItems: "center",
  },
  finalPillText: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: bento.obsidianForeground,
  },
  summaryRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  summaryBox: {
    flex: 1,
    minWidth: 0,
    borderRadius: radius.xl,
    padding: spacing.md,
    gap: 2,
  },
  summaryLabel: {
    fontSize: typography.size.xs,
    lineHeight: 16,
    fontFamily: typography.family.semibold,
  },
  summaryValue: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.bold,
    fontVariant: ["tabular-nums"],
    color: shadcn.foreground,
  },
  disclaimerText: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  emptyCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.surface,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.sm,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  emptyTitle: {
    fontSize: typography.size.base,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    textAlign: "center",
  },
  emptyDesc: {
    fontSize: typography.size.xs,
    lineHeight: typography.lineHeight.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    textAlign: "center",
    marginBottom: spacing.xs,
  },
  emptyCloseBtn: {
    minWidth: 140,
    minHeight: touchTarget.minHeight,
  },
  errorText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: shadcn.status.danger.text,
  },
  actionsRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  closeBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
  },
  exportBtn: {
    flex: 1.6,
    minHeight: touchTarget.minHeight,
    backgroundColor: bento.obsidian,
    borderColor: bento.obsidian,
  },
});
