import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  formatRupiah,
  getWibNextMonthTenthString,
  getWibYearMonthString,
  type BulkInvoiceResponse,
  type Class,
} from "@neoschola/shared";
import {
  Alert,
  Badge,
  Button,
  Chip,
  Input,
  Label,
  Separator,
  Sheet,
  SpringPressable,
} from "../../components/ui";
import * as api from "../../lib/api";
import { useI18n } from "../../i18n";
import { formatYearMonthId } from "../../lib/excelFile";
import { isoDateToLocal, isoMonthToLocal, localDateToIso, localMonthToIso } from "./bulkInvoiceDates";
import { bento, radius, shadcn, spacing, typography } from "../../theme/tokens";

export interface BulkInvoiceSheetProps {
  visible: boolean;
  classes: Class[];
  onClose: () => void;
  onCreated: (res: BulkInvoiceResponse) => void;
}

export function BulkInvoiceSheet({
  visible,
  classes,
  onClose,
  onCreated,
}: BulkInvoiceSheetProps) {
  const { t } = useI18n();
  const [scope, setScope] = useState<"SCHOOL" | "CLASSES">("SCHOOL");
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [month, setMonth] = useState<string>(() => isoMonthToLocal(getWibYearMonthString()));
  const [title, setTitle] = useState<string>("");
  const [amountStr, setAmountStr] = useState<string>("250000");
  const [dueDate, setDueDate] = useState<string>(() => isoDateToLocal(getWibNextMonthTenthString()));
  const [description, setDescription] = useState<string>(() =>
    t("bulk.defaultDesc")
  );

  const [excludedIds, setExcludedIds] = useState<Record<string, boolean>>({});
  const [overrideStrs, setOverrideStrs] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<BulkInvoiceResponse | null>(null);

  const [loadingPreview, setLoadingPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    const ym = getWibYearMonthString();
    setScope("SCHOOL");
    setSelectedClassIds(classes.length > 0 ? [classes[0].id] : []);
    setMonth(isoMonthToLocal(ym));
    setTitle(t("bulk.defaultTitle", { month: formatYearMonthId(ym) }));
    setAmountStr("250000");
    setDueDate(isoDateToLocal(getWibNextMonthTenthString()));
    setDescription(t("bulk.defaultDesc"));
    setExcludedIds({});
    setOverrideStrs({});
    setPreview(null);
    setErrorText(null);
  }, [visible, classes]);

  const toggleClassId = (classId: string) => {
    setSelectedClassIds((prev) =>
      prev.includes(classId)
        ? prev.filter((id) => id !== classId)
        : [...prev, classId]
    );
    setPreview(null);
  };

  const buildPayload = (dryRun: boolean) => {
    const baseAmount = parseInt(amountStr.replace(/[^\d]/g, ""), 10);
    if (!Number.isFinite(baseAmount) || baseAmount <= 0) {
      throw new Error(t("bulk.error.amount"));
    }
    if (title.trim().length < 3) {
      throw new Error(t("bulk.error.title"));
    }
    const isoMonth = localMonthToIso(month);
    const isoDueDate = localDateToIso(dueDate);
    if (scope === "CLASSES" && selectedClassIds.length === 0) {
      throw new Error(t("bulk.error.class"));
    }

    const excludedStudentIds = Object.entries(excludedIds)
      .filter(([, isExcluded]) => isExcluded)
      .map(([studentId]) => studentId);

    const amountOverrides: Record<string, number> = {};
    for (const [studentId, rawVal] of Object.entries(overrideStrs)) {
      const trimmed = rawVal.trim();
      if (!trimmed) continue;
      const parsed = parseInt(trimmed.replace(/[^\d]/g, ""), 10);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        throw new Error(t("bulk.error.override"));
      }
      if (parsed !== baseAmount) {
        amountOverrides[studentId] = parsed;
      }
    }

    return {
      scope,
      class_ids: scope === "CLASSES" ? selectedClassIds : undefined,
      title: title.trim(),
      month: isoMonth,
      amount: baseAmount,
      due_date: isoDueDate,
      description: description.trim() || undefined,
      dry_run: dryRun,
      excluded_student_ids: excludedStudentIds,
      amount_overrides: amountOverrides,
    };
  };

  const handleRunPreview = async () => {
    setErrorText(null);
    let payload: ReturnType<typeof buildPayload>;
    try {
      payload = buildPayload(true);
    } catch (err: any) {
      setErrorText(err?.message || t("bulk.error.invalid"));
      return;
    }

    setLoadingPreview(true);
    try {
      const res = await api.createBulkInvoices(payload);
      setPreview(res);
    } catch (err: any) {
      setErrorText(err?.message || t("bulk.error.preview"));
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleCommitBulk = async () => {
    setErrorText(null);
    let payload: ReturnType<typeof buildPayload>;
    try {
      payload = buildPayload(false);
    } catch (err: any) {
      setErrorText(err?.message || t("bulk.error.invalid"));
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createBulkInvoices(payload);
      onCreated(res);
      onClose();
    } catch (err: any) {
      setErrorText(err?.message || t("bulk.error.commit"));
    } finally {
      setSubmitting(false);
    }
  };

  const effectiveSummary = preview
    ? preview.items.reduce(
        (acc, item) => {
          if (item.status === "SKIPPED_DUPLICATE") {
            acc.skipped += 1;
            return acc;
          }
          if (excludedIds[item.student_id]) {
            acc.excluded += 1;
            return acc;
          }
          const rawOverride = overrideStrs[item.student_id]?.trim();
          const parsedOverride = rawOverride
            ? parseInt(rawOverride.replace(/[^\d]/g, ""), 10)
            : NaN;
          const effAmt =
            Number.isFinite(parsedOverride) && parsedOverride > 0
              ? parsedOverride
              : item.amount || parseInt(amountStr, 10) || 0;
          acc.willCreate += 1;
          acc.totalAmount += effAmt;
          return acc;
        },
        { willCreate: 0, skipped: 0, excluded: 0, totalAmount: 0 }
      )
    : null;

  return (
    <Sheet
      visible={visible}
      onClose={() => !submitting && onClose()}
      title={t("bulk.title")}
      variant="floating"
    >
      <View style={styles.body}>
        <Label required>{t("bulk.scopeLabel")}</Label>
        <View
          style={styles.chipRow}
          accessibilityRole="radiogroup"
          accessibilityLabel={t("bulk.scopeA11y")}
        >
          <Chip
            accessibilityRole="radio"
            label={t("bulk.scopeSchool")}
            selected={scope === "SCHOOL"}
            onPress={() => {
              setScope("SCHOOL");
              setPreview(null);
            }}
            accessibilityLabel={t("bulk.scopeSchoolA11y")}
          />
          <Chip
            accessibilityRole="radio"
            label={t("bulk.scopeClasses")}
            selected={scope === "CLASSES"}
            onPress={() => {
              setScope("CLASSES");
              setPreview(null);
            }}
            accessibilityLabel={t("bulk.scopeClassesA11y")}
          />
        </View>

        {scope === "CLASSES" && (
          <View style={styles.classChipsWrap}>
            {classes.map((cls) => (
              <Chip
                key={cls.id}
                accessibilityRole="checkbox"
                label={cls.name}
                selected={selectedClassIds.includes(cls.id)}
                onPress={() => toggleClassId(cls.id)}
                accessibilityLabel={t("bulk.classA11y", {
                  name: cls.name,
                })}
              />
            ))}
          </View>
        )}

        <Label required>{t("bulk.monthLabel")}</Label>
        <Input
          value={month}
          onChangeText={(val) => {
            setMonth(val);
            setPreview(null);
          }}
          placeholder={t("bulk.monthPlaceholder")}
          accessibilityLabel={t("bulk.monthA11y")}
        />

        <Label required>{t("bulk.titleLabel")}</Label>
        <Input
          value={title}
          onChangeText={(val) => {
            setTitle(val);
            setPreview(null);
          }}
          placeholder={t("bulk.titlePlaceholder")}
          accessibilityLabel={t("bulk.titleA11y")}
        />

        <Label required>{t("bulk.amountLabel")}</Label>
        <Input
          value={amountStr}
          onChangeText={(val) => {
            setAmountStr(val);
            setPreview(null);
          }}
          keyboardType="numeric"
          placeholder="250000"
          accessibilityLabel={t("bulk.amountA11y")}
        />

        <Label required>{t("bulk.dueLabel")}</Label>
        <Input
          value={dueDate}
          onChangeText={(val) => { setDueDate(val); setPreview(null); }}
          placeholder={t("bulk.duePlaceholder")}
          accessibilityLabel={t("bulk.dueA11y")}
        />

        <Label>{t("bulk.descLabel")}</Label>
        <Input
          value={description}
          onChangeText={setDescription}
          placeholder={t("bulk.descPlaceholder")}
          accessibilityLabel={t("bulk.descA11y")}
        />

        {Boolean(errorText) && (
          <Alert
            variant="destructive"
            title={t("bulk.validation")}
            description={errorText!}
          />
        )}

        <Button
          title={
            loadingPreview ? t("bulk.previewLoading") : t("bulk.previewButton")
          }
          variant="outline"
          loading={loadingPreview}
          disabled={submitting}
          onPress={handleRunPreview}
          leftIcon={
            <Ionicons name="eye-outline" size={16} color={shadcn.foreground} />
          }
          accessibilityLabel={t("bulk.previewA11y")}
        />

        {preview && effectiveSummary && (
          <View style={styles.previewCard}>
            <View style={styles.summaryRow}>
              <Badge
                label={t("bulk.willCreate", {
                  count: effectiveSummary.willCreate,
                })}
                variant="success"
              />
              <Badge
                label={t("bulk.skipped", {
                  count: effectiveSummary.skipped,
                })}
                variant="warning"
              />
              {effectiveSummary.excluded > 0 && (
                <Badge
                  label={t("bulk.excluded", {
                    count: effectiveSummary.excluded,
                  })}
                  variant="neutral"
                />
              )}
            </View>
            <Text style={styles.totalLabel}>
              {t("bulk.total", {
                amount: formatRupiah(effectiveSummary.totalAmount),
              })}
            </Text>

            <Separator />

            <ScrollView style={styles.studentList} nestedScrollEnabled>
              {preview.items.map((item) => {
                const isDup = item.status === "SKIPPED_DUPLICATE";
                const isExcluded = Boolean(excludedIds[item.student_id]);
                return (
                  <View key={item.student_id} style={styles.studentRow}>
                    <View style={styles.studentInfoCol}>
                      <Text style={styles.studentName} numberOfLines={1}>
                        {item.student_name}
                      </Text>
                      <Text style={styles.studentMeta}>
                        {t("bulk.studentMeta", {
                          className: item.class_name ?? "",
                          nis: item.nis,
                        })}
                      </Text>
                      {isDup && (
                        <Text style={styles.dupNote}>
                          {t("bulk.dup")}
                        </Text>
                      )}
                    </View>

                    {!isDup && (
                      <View style={styles.studentControls}>
                        {!isExcluded && (
                          <Input
                            value={
                              overrideStrs[item.student_id] ?? String(item.amount)
                            }
                            onChangeText={(val) =>
                              setOverrideStrs((prev) => ({
                                ...prev,
                                [item.student_id]: val,
                              }))
                            }
                            keyboardType="numeric"
                            style={styles.overrideInput}
                            accessibilityLabel={t("bulk.overrideA11y", {
                              name: item.student_name,
                            })}
                          />
                        )}
                        <SpringPressable
                          onPress={() =>
                            setExcludedIds((prev) => ({
                              ...prev,
                              [item.student_id]: !prev[item.student_id],
                            }))
                          }
                          style={[
                            styles.excludeBtn,
                            isExcluded && styles.excludeBtnActive,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={
                            isExcluded
                              ? t("bulk.includeA11y", {
                                  name: item.student_name,
                                })
                              : t("bulk.excludeA11y", {
                                  name: item.student_name,
                                })
                          }
                        >
                          <Text
                            style={[
                              styles.excludeBtnText,
                              isExcluded && styles.excludeBtnTextActive,
                            ]}
                          >
                            {isExcluded
                              ? t("bulk.excludedLabel")
                              : t("bulk.excludeLabel")}
                          </Text>
                        </SpringPressable>
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>

            <Button
              title={
                submitting
                  ? t("bulk.submitting")
                  : t("bulk.commit", {
                      count: effectiveSummary.willCreate,
                    })
              }
              variant="default"
              loading={submitting}
              disabled={effectiveSummary.willCreate === 0 || loadingPreview}
              onPress={handleCommitBulk}
              leftIcon={
                <Ionicons
                  name="checkmark-done-outline"
                  size={18}
                  color={shadcn.primaryForeground}
                />
              }
              accessibilityLabel={t("bulk.commitA11y")}
            />
          </View>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: spacing.sm,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  classChipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: bento.pillSurface,
  },
  previewCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.surface,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  summaryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  totalLabel: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    fontVariant: ["tabular-nums"],
  },
  studentList: {
    maxHeight: 240,
  },
  studentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: shadcn.border,
  },
  studentInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  studentName: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  studentMeta: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  dupNote: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: shadcn.status.warning.text,
  },
  studentControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  overrideInput: {
    width: 96,
    minHeight: 34,
    paddingVertical: 4,
    fontSize: typography.size.xs,
  },
  excludeBtn: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: shadcn.card,
  },
  excludeBtnActive: {
    borderColor: shadcn.status.warning.border,
    backgroundColor: shadcn.status.warning.bg,
  },
  excludeBtnText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: shadcn.mutedForeground,
  },
  excludeBtnTextActive: {
    color: shadcn.status.warning.text,
  },
});
