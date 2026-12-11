import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  GenericImportResponse,
  ImportAccountCredential,
  ImportEntityType,
  ImportStudentsResponse,
} from "@neoschola/shared";
import {
  Sheet,
  Button,
  Badge,
  Chip,
  Alert,
  Separator,
  SpringPressable,
} from "../../components/ui";
import * as api from "../../lib/api";
import { useI18n } from "../../i18n";
import type { MessageKey } from "../../i18n/messages/id";
import { tr, trValidationCode } from "../../i18n/runtime";
import {
  downloadBinaryFile,
  downloadUtf8Csv,
  pickXlsxFileAsBase64,
  type PickedXlsxFile,
} from "../../lib/excelFile";
import {
  bento,
  radius,
  shadcn,
  spacing,
  touchTarget,
  typography,
} from "../../theme/tokens";

export interface StudentImportSheetProps {
  visible: boolean;
  onClose: () => void;
  onImported?: () => void;
}

type ImportStep = "FILE" | "PREVIEW" | "DONE";

function escapeCsvCell(value: string): string {
  const guarded =
    value !== "-" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  const safe = guarded.replace(/"/g, '""');
  return `"${safe}"`;
}

interface NormalizedImportResult {
  dry_run: boolean;
  total_rows: number;
  valid_count: number;
  imported_count: number;
  error_count: number;
  preview: Array<{
    row: number;
    primary: string;
    secondary: string;
    badgeLabel: string;
    badgeVariant: "info" | "success";
  }>;
  errors: Array<{
    row: number;
    field?: string;
    message: string;
    params?: Record<string, string | number>;
  }>;
  created_accounts: ImportAccountCredential[];
}

const ENTITY_META: Record<
  ImportEntityType,
  { label: MessageKey; unit: MessageKey; guide: MessageKey; roleLabel: MessageKey }
> = {
  students: {
    label: "imp.entity.students",
    unit: "imp.unit.students",
    guide: "imp.guide.students",
    roleLabel: "imp.role.guardian",
  },
  teachers: {
    label: "imp.entity.teachers",
    unit: "imp.unit.teachers",
    guide: "imp.guide.teachers",
    roleLabel: "imp.role.teacher",
  },
  guardians: {
    label: "imp.entity.guardians",
    unit: "imp.unit.guardians",
    guide: "imp.guide.guardians",
    roleLabel: "imp.role.guardian",
  },
  schedules: {
    label: "imp.entity.schedules",
    unit: "imp.unit.schedules",
    guide: "imp.guide.schedules",
    roleLabel: "imp.role.schedule",
  },
};

function normalizeImportResult(
  entity: ImportEntityType,
  res: ImportStudentsResponse | GenericImportResponse
): NormalizedImportResult {
  if ("created_guardians" in res) {
    return {
      dry_run: res.dry_run,
      total_rows: res.total_rows,
      valid_count: res.valid_count,
      imported_count: res.imported_count,
      error_count: res.error_count,
      preview: res.preview.map((r) => ({
        row: r.row,
        primary: tr("imp.preview.student", {
          name: r.full_name,
          className: r.class_name,
        }),
        secondary: tr("imp.preview.meta", {
          nis: r.nis,
          guardian: r.guardian_name,
          email: r.guardian_email,
        }),
        badgeLabel:
          r.guardian_action === "CREATE"
            ? tr("imp.badge.newGuardian")
            : tr("imp.badge.registered"),
        badgeVariant: r.guardian_action === "CREATE" ? "info" : "success",
      })),
      errors: res.errors,
      created_accounts: res.created_guardians.map((g) => ({
        name: g.guardian_name,
        email: g.guardian_email,
        phone: g.guardian_phone,
        temporary_password: g.temporary_password,
        context: tr("imp.context", { names: g.student_names.join(", ") }),
      })),
    };
  }
  const badgeForCreate =
    entity === "teachers"
      ? tr("imp.badge.newTeacher")
      : entity === "schedules"
      ? tr("imp.badge.newSchedule")
      : tr("imp.badge.newGuardian");
  return {
    dry_run: res.dry_run,
    total_rows: res.total_rows,
    valid_count: res.valid_count,
    imported_count: res.imported_count,
    error_count: res.error_count,
    preview: res.preview.map((r) => ({
      row: r.row,
      primary: r.primary,
      secondary: r.secondary,
      badgeLabel:
        r.action === "CREATE" ? badgeForCreate : tr("imp.badge.registered"),
      badgeVariant: r.action === "CREATE" ? "info" : "success",
    })),
    errors: res.errors,
    created_accounts: res.created_accounts,
  };
}

function buildCredentialsCsv(items: ImportAccountCredential[]): string {
  const header = [
    tr("imp.csv.name"),
    tr("imp.csv.email"),
    tr("imp.csv.phone"),
    tr("imp.csv.password"),
    tr("imp.csv.context"),
  ]
    .map(escapeCsvCell)
    .join(",");

  const rows = items.map((item) =>
    [
      item.name,
      item.email,
      item.phone || "-",
      item.temporary_password,
      item.context || "-",
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return [header, ...rows].join("\n");
}

function formatFileSizeKb(sizeBytes: number): string {
  const kb = sizeBytes / 1024;
  return kb >= 100 ? `${Math.round(kb)} KB` : `${kb.toFixed(1)} KB`;
}

export function StudentImportSheet({
  visible,
  onClose,
  onImported,
}: StudentImportSheetProps) {
  const { t } = useI18n();
  const [entity, setEntity] = useState<ImportEntityType>("students");
  const [step, setStep] = useState<ImportStep>("FILE");
  const [pickedFile, setPickedFile] = useState<PickedXlsxFile | null>(null);
  const [previewResult, setPreviewResult] =
    useState<NormalizedImportResult | null>(null);
  const [commitResult, setCommitResult] =
    useState<NormalizedImportResult | null>(null);

  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [pickingFile, setPickingFile] = useState(false);
  const [checkingData, setCheckingData] = useState(false);
  const [importingData, setImportingData] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [infoText, setInfoText] = useState<string | null>(null);

  const resetWorkflow = () => {
    setStep("FILE");
    setPickedFile(null);
    setPreviewResult(null);
    setCommitResult(null);
    setErrorText(null);
    setInfoText(null);
  };

  useEffect(() => {
    if (visible && step === "DONE") {
      resetWorkflow();
    }
  }, [visible]);

  const handleClose = () => {
    if (downloadingTemplate || checkingData || importingData) return;
    onClose();
  };

  const handleDownloadTemplate = async () => {
    setErrorText(null);
    setInfoText(null);
    setDownloadingTemplate(true);
    try {
      const { bytes, filename } = await api.downloadImportTemplate(entity);
      const downloadRes = downloadBinaryFile(bytes, filename);
      if (!downloadRes.ok) {
        setErrorText(downloadRes.message || t("imp.error.webExcel"));
        return;
      }
      setInfoText(t("imp.templateDone", { filename }));
    } catch (err: any) {
      setErrorText(err?.message || t("imp.error.downloadTemplate"));
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handlePickFile = async () => {
    setErrorText(null);
    setInfoText(null);
    setPickingFile(true);
    try {
      const picked = await pickXlsxFileAsBase64();
      if (!picked.ok) {
        setErrorText(picked.message);
        return;
      }
      if (!picked.file) return;
      setPickedFile(picked.file);
      setPreviewResult(null);
      setCommitResult(null);
      setStep("FILE");
    } catch (err: any) {
      setErrorText(err?.message || t("imp.error.pick"));
    } finally {
      setPickingFile(false);
    }
  };

  const handleDryRun = async () => {
    if (!pickedFile) return;
    setErrorText(null);
    setInfoText(null);
    setCheckingData(true);
    try {
      const res = await api.importDataXlsx(entity, {
        file_base64: pickedFile.base64,
        dry_run: true,
      });
      setPreviewResult(normalizeImportResult(entity, res));
      setStep("PREVIEW");
    } catch (err: any) {
      setErrorText(err?.message || t("imp.error.check"));
    } finally {
      setCheckingData(false);
    }
  };

  const handleCommitImport = async () => {
    if (!pickedFile) return;
    setErrorText(null);
    setInfoText(null);
    setImportingData(true);
    try {
      const res = await api.importDataXlsx(entity, {
        file_base64: pickedFile.base64,
        dry_run: false,
      });
      setCommitResult(normalizeImportResult(entity, res));
      setStep("DONE");
      onImported?.();
    } catch (err: any) {
      const maybeData = err?.data as
        | ImportStudentsResponse
        | GenericImportResponse
        | undefined;
      if (maybeData && Array.isArray(maybeData.errors)) {
        setPreviewResult(normalizeImportResult(entity, maybeData));
        setStep("PREVIEW");
      }
      setErrorText(
        err?.message ||
          t("imp.error.import", {
            entity: t(ENTITY_META[entity].label).toLowerCase(),
          })
      );
    } finally {
      setImportingData(false);
    }
  };

  const handleDownloadCredentialsCsv = () => {
    if (!commitResult || commitResult.created_accounts.length === 0) return;
    setErrorText(null);
    try {
      const csv = buildCredentialsCsv(commitResult.created_accounts);
      const downloadRes = downloadUtf8Csv(
        csv,
        t("imp.csv.filename", { entity })
      );
      if (!downloadRes.ok) {
        setErrorText(downloadRes.message || t("imp.error.webCsv"));
        return;
      }
      setInfoText(t("imp.csvDone"));
    } catch (err: any) {
      setErrorText(err?.message || t("imp.error.credentials"));
    }
  };

  const handleDownloadCredentialsXlsx = async () => {
    if (!commitResult || commitResult.created_accounts.length === 0) return;
    setErrorText(null);
    try {
      const { bytes, filename } = await api.downloadCredentialsExportXlsx({
        title: t("imp.credTitle", {
          role: t(ENTITY_META[entity].roleLabel),
        }),
        credentials: commitResult.created_accounts.map((g) => ({
          role: t(ENTITY_META[entity].roleLabel),
          name: g.name,
          email: g.email,
          phone: g.phone,
          temporary_password: g.temporary_password,
          context: g.context || "-",
        })),
      });
      const downloadRes = downloadBinaryFile(bytes, filename);
      if (!downloadRes.ok) {
        setErrorText(downloadRes.message || t("imp.error.webExcel"));
        return;
      }
      setInfoText(t("imp.xlsxDone", { filename }));
    } catch (err: any) {
      setErrorText(err?.message || t("imp.error.credentialsXlsx"));
    }
  };

  const stepIndex = step === "FILE" ? 1 : step === "PREVIEW" ? 2 : 3;
  const canCommit = Boolean(
    previewResult &&
      previewResult.valid_count > 0 &&
      previewResult.error_count === 0
  );
  const previewRows = previewResult?.preview.slice(0, 10) || [];

  const meta = ENTITY_META[entity];

  return (
    <Sheet
      visible={visible}
      onClose={handleClose}
      title={t("imp.title")}
      variant="floating"
    >
      <View style={styles.container}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
          {(["students", "teachers", "guardians", "schedules"] as ImportEntityType[]).map(
            (item) => (
              <Chip
                key={item}
                label={t(ENTITY_META[item].label)}
                selected={entity === item}
                onPress={() => {
                  if (downloadingTemplate || checkingData || importingData) return;
                  setEntity(item);
                  resetWorkflow();
                }}
              />
            )
          )}
        </View>

        {/* Indikator 3 Langkah */}
        <View style={styles.stepperRow}>
          {[
            { num: 1, label: t("imp.step.file") },
            { num: 2, label: t("imp.step.preview") },
            { num: 3, label: t("imp.step.done") },
          ].map((item) => {
            const active = item.num === stepIndex;
            const passed = item.num < stepIndex;
            return (
              <View
                key={item.num}
                style={[
                  styles.stepPill,
                  active && styles.stepPillActive,
                  passed && styles.stepPillPassed,
                ]}
              >
                <Text
                  style={[
                    styles.stepPillText,
                    active && styles.stepPillTextActive,
                    passed && styles.stepPillTextPassed,
                  ]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </View>
            );
          })}
        </View>

        {Boolean(errorText) && (
          <Alert
            variant="destructive"
            title={t("imp.notice")}
            description={errorText!}
          />
        )}

        {Boolean(infoText) && (
          <Alert variant="info" title={t("imp.info")} description={infoText!} />
        )}

        {step === "FILE" && (
          <View style={styles.stepSection}>
            <Alert
              variant="info"
              title={t("imp.guideTitle", { label: t(meta.label) })}
              description={t(meta.guide)}
            />

            <View style={styles.actionStack}>
              <Button
                title={
                  downloadingTemplate
                    ? t("imp.downloading")
                    : t("imp.downloadTemplate")
                }
                variant="outline"
                loading={downloadingTemplate}
                disabled={pickingFile || checkingData}
                onPress={handleDownloadTemplate}
                leftIcon={
                  <Ionicons
                    name="download-outline"
                    size={18}
                    color={shadcn.foreground}
                  />
                }
              />

              <Button
                title={pickingFile ? t("imp.picking") : t("imp.pickFile")}
                variant="secondary"
                loading={pickingFile}
                disabled={downloadingTemplate || checkingData}
                onPress={handlePickFile}
                leftIcon={
                  <Ionicons
                    name="document-attach-outline"
                    size={18}
                    color={shadcn.secondaryForeground}
                  />
                }
              />
            </View>

            {pickedFile && (
              <View style={styles.fileCard}>
                <View style={styles.fileIconBox}>
                  <Ionicons
                    name="document-text-outline"
                    size={20}
                    color={bento.mintText}
                  />
                </View>
                <View style={styles.fileInfoCol}>
                  <Text style={styles.fileName} numberOfLines={1}>
                    {pickedFile.filename}
                  </Text>
                  <Text style={styles.fileSize}>
                    {t("imp.fileSize", {
                      size: formatFileSizeKb(pickedFile.sizeBytes),
                    })}
                  </Text>
                </View>
                <SpringPressable
                  onPress={handlePickFile}
                  style={styles.fileChangeLink}
                  accessibilityRole="button"
                  accessibilityLabel={t("imp.changeA11y")}
                >
                  <Text style={styles.fileChangeText}>{t("imp.change")}</Text>
                </SpringPressable>
              </View>
            )}

            <Button
              title={checkingData ? t("imp.checking") : t("imp.check")}
              variant="default"
              loading={checkingData}
              disabled={!pickedFile || downloadingTemplate || pickingFile}
              onPress={handleDryRun}
              leftIcon={
                <Ionicons
                  name="search-outline"
                  size={18}
                  color={shadcn.primaryForeground}
                />
              }
            />
          </View>
        )}

        {step === "PREVIEW" && previewResult && (
          <View style={styles.stepSection}>
            <View style={styles.summaryGrid}>
              <View style={[styles.summaryBox, { backgroundColor: bento.pillSurface }]}>
                <Text style={styles.summaryValue}>{previewResult.total_rows}</Text>
                <Text style={styles.summaryLabel}>{t("imp.total")}</Text>
              </View>
              <View style={[styles.summaryBox, { backgroundColor: bento.mint }]}>
                <Text style={[styles.summaryValue, { color: bento.mintText }]}>
                  {previewResult.valid_count}
                </Text>
                <Text style={[styles.summaryLabel, { color: bento.mintText }]}>
                  {t("imp.valid")}
                </Text>
              </View>
              <View
                style={[
                  styles.summaryBox,
                  {
                    backgroundColor:
                      previewResult.error_count > 0
                        ? shadcn.status.danger.bg
                        : bento.pillSurface,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.summaryValue,
                    previewResult.error_count > 0 && {
                      color: shadcn.status.danger.text,
                    },
                  ]}
                >
                  {previewResult.error_count}
                </Text>
                <Text
                  style={[
                    styles.summaryLabel,
                    previewResult.error_count > 0 && {
                      color: shadcn.status.danger.text,
                    },
                  ]}
                >
                  {t("imp.fix")}
                </Text>
              </View>
            </View>

            {previewResult.errors.length > 0 && (
              <View style={styles.errorListCard}>
                <Text style={styles.sectionTitleDanger}>
                  {t("imp.errors", { count: previewResult.errors.length })}
                </Text>
                <View style={styles.listBody}>
                  {previewResult.errors.map((errItem, idx) => (
                    <Text
                      key={`${errItem.row}-${errItem.field || "row"}-${idx}`}
                      style={styles.errorRowText}
                    >
                      {t("imp.errorRow", {
                        row: errItem.row,
                        field: errItem.field ? ` - [${errItem.field}]` : "",
                        message:
                          trValidationCode(errItem.message, errItem.params) ??
                          errItem.message,
                      })}
                    </Text>
                  ))}
                </View>
              </View>
            )}

            {previewRows.length > 0 && (
              <View style={styles.previewCard}>
                <View style={styles.previewHeaderRow}>
                  <Text style={styles.sectionTitle}>
                    {t("imp.validPreview")}
                  </Text>
                  {previewResult.preview.length > 10 && (
                    <Text style={styles.previewMoreText}>
                      {t("imp.previewMore", {
                        count: previewResult.preview.length,
                      })}
                    </Text>
                  )}
                </View>
                {previewRows.map((row, idx) => (
                  <React.Fragment key={`${row.row}-${row.primary}`}>
                    {idx > 0 && <Separator />}
                    <View style={styles.previewRow}>
                      <View style={styles.previewRowTextCol}>
                        <Text style={styles.previewStudentName} numberOfLines={1}>
                          {row.primary}
                        </Text>
                        <Text style={styles.previewMeta} numberOfLines={1}>
                          {row.secondary}
                        </Text>
                      </View>
                      <Badge
                        label={row.badgeLabel}
                        variant={row.badgeVariant}
                      />
                    </View>
                  </React.Fragment>
                ))}
              </View>
            )}

            <View style={styles.footerRow}>
              <Button
                title={t("imp.chooseOther")}
                variant="outline"
                disabled={importingData}
                onPress={() => {
                  setErrorText(null);
                  setStep("FILE");
                }}
                style={styles.footerBtn}
              />
              <Button
                title={
                  importingData
                    ? t("imp.importing")
                    : t("imp.importButton", {
                        count: previewResult.valid_count,
                        label: t(meta.label),
                      })
                }
                variant="default"
                loading={importingData}
                disabled={!canCommit}
                onPress={handleCommitImport}
                style={styles.footerBtnPrimary}
              />
            </View>
          </View>
        )}

        {step === "DONE" && commitResult && (
          <View style={styles.stepSection}>
            <View style={styles.successBanner}>
              <View style={styles.successIconCircle}>
                <Ionicons
                  name="checkmark-circle"
                  size={24}
                  color={bento.mintText}
                />
              </View>
              <View style={styles.successTextCol}>
                <Text style={styles.successTitle}>
                  {t("imp.successTitle", { label: t(meta.label) })}
                </Text>
                <Text style={styles.successSub}>
                  {t("imp.successBody", {
                    count: commitResult.imported_count,
                    unit: t(meta.unit),
                  })}
                </Text>
              </View>
            </View>

            {commitResult.created_accounts.length > 0 ? (
              <View style={styles.credentialsSection}>
                <Alert
                  variant="warning"
                  title={t("imp.savePassword", {
                    role: t(meta.roleLabel),
                  })}
                  description={t("imp.savePasswordBody", {
                    count: commitResult.created_accounts.length,
                  })}
                />

                <Button
                  title={t("imp.downloadXlsx")}
                  variant="default"
                  onPress={handleDownloadCredentialsXlsx}
                  leftIcon={
                    <Ionicons
                      name="document-text-outline"
                      size={18}
                      color={shadcn.primaryForeground}
                    />
                  }
                />

                <Button
                  title={t("imp.downloadCsv")}
                  variant="outline"
                  onPress={handleDownloadCredentialsCsv}
                  leftIcon={
                    <Ionicons
                      name="download-outline"
                      size={18}
                      color={shadcn.foreground}
                    />
                  }
                />

                <View style={styles.previewCard}>
                  {commitResult.created_accounts.map((cred, idx) => (
                    <React.Fragment key={`${cred.email}-${idx}`}>
                      {idx > 0 && <Separator />}
                      <View style={styles.credRow}>
                        <Text style={styles.credName} numberOfLines={1}>
                          {cred.name}
                        </Text>
                        <Text style={styles.credMeta}>
                          {t("imp.email", { email: cred.email })}
                        </Text>
                        <Text style={styles.credPassword}>
                          {t("imp.password", {
                            password: cred.temporary_password,
                          })}
                        </Text>
                        {Boolean(cred.context) && (
                          <Text style={styles.credStudents} numberOfLines={2}>
                            {cred.context}
                          </Text>
                        )}
                      </View>
                    </React.Fragment>
                  ))}
                </View>
              </View>
            ) : (
              <Alert
                variant="info"
                description={
                  entity === "schedules"
                    ? t("imp.scheduleDone")
                    : t("imp.linkedDone")
                }
              />
            )}

            <View style={styles.footerRow}>
              <Button
                title={t("imp.importOther")}
                variant="outline"
                onPress={resetWorkflow}
                style={styles.footerBtn}
              />
              <Button
                title={t("imp.done")}
                variant="default"
                onPress={handleClose}
                style={styles.footerBtnPrimary}
              />
            </View>
          </View>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
    paddingBottom: spacing.md,
  },
  stepperRow: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  stepPill: {
    flex: 1,
    minHeight: 34,
    borderRadius: radius.full,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
  },
  stepPillActive: {
    backgroundColor: bento.obsidian,
  },
  stepPillPassed: {
    backgroundColor: bento.mint,
  },
  stepPillText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: shadcn.mutedForeground,
  },
  stepPillTextActive: {
    color: bento.obsidianForeground,
    fontFamily: typography.family.semibold,
  },
  stepPillTextPassed: {
    color: bento.mintText,
    fontFamily: typography.family.semibold,
  },
  stepSection: {
    gap: spacing.md,
  },
  actionStack: {
    gap: spacing.sm,
  },
  fileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.surface,
  },
  fileIconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.lg,
    backgroundColor: bento.mint,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  fileInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  fileName: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  fileSize: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  fileChangeLink: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.sm,
    justifyContent: "center",
  },
  fileChangeText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: bento.iceBlueText,
  },
  summaryGrid: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  summaryBox: {
    flex: 1,
    borderRadius: radius.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    alignItems: "center",
    gap: 2,
  },
  summaryValue: {
    fontSize: typography.size.lg,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
    fontVariant: ["tabular-nums"],
  },
  summaryLabel: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: shadcn.mutedForeground,
  },
  errorListCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.status.danger.border,
    backgroundColor: shadcn.status.danger.bg,
    padding: spacing.md,
    gap: spacing.xs,
  },
  sectionTitleDanger: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.status.danger.text,
  },
  listBody: {
    gap: 4,
  },
  errorRowText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.status.danger.text,
    lineHeight: typography.lineHeight.xs,
  },
  previewCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: shadcn.border,
    backgroundColor: bento.surface,
    padding: spacing.md,
    gap: spacing.sm,
  },
  previewHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  previewMoreText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: shadcn.mutedForeground,
  },
  previewRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: 2,
  },
  previewRowTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  previewStudentName: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  previewMeta: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  footerRow: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  footerBtn: {
    flex: 1,
  },
  footerBtnPrimary: {
    flex: 1.4,
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: bento.mint,
  },
  successIconCircle: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: bento.surface,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  successTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  successTitle: {
    fontSize: typography.size.base,
    fontFamily: typography.family.bold,
    color: bento.mintText,
  },
  successSub: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: bento.mintText,
  },
  credentialsSection: {
    gap: spacing.sm,
  },
  credRow: {
    gap: 3,
    paddingVertical: 2,
  },
  credName: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  credMeta: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  credPassword: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.bold,
    color: shadcn.foreground,
  },
  credStudents: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: bento.pastelMutedText,
  },
});
