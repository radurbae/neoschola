import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  ImportStudentsResponse,
  StudentImportCredential,
} from "@neoschola/shared";
import {
  Sheet,
  Button,
  Badge,
  Alert,
  Separator,
  SpringPressable,
} from "../../components/ui";
import * as api from "../../lib/api";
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

function buildCredentialsCsv(items: StudentImportCredential[]): string {
  const header = [
    "Nama Wali",
    "Email",
    "No. HP",
    "Password Sementara",
    "Nama Siswa",
  ]
    .map(escapeCsvCell)
    .join(",");

  const rows = items.map((item) =>
    [
      item.guardian_name,
      item.guardian_email,
      item.guardian_phone || "-",
      item.temporary_password,
      item.student_names.join("; "),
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
  const [step, setStep] = useState<ImportStep>("FILE");
  const [pickedFile, setPickedFile] = useState<PickedXlsxFile | null>(null);
  const [previewResult, setPreviewResult] =
    useState<ImportStudentsResponse | null>(null);
  const [commitResult, setCommitResult] =
    useState<ImportStudentsResponse | null>(null);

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
      const { bytes, filename } = await api.downloadStudentImportTemplate();
      const downloadRes = downloadBinaryFile(bytes, filename);
      if (!downloadRes.ok) {
        setErrorText(
          downloadRes.message || "Unduh file Excel saat ini tersedia di versi Web."
        );
        return;
      }
      setInfoText(`Template ${filename} berhasil diunduh.`);
    } catch (err: any) {
      setErrorText(
        err?.message || "Gagal mengunduh template Excel. Silakan coba kembali."
      );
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
      setErrorText(
        err?.message || "Gagal memilih file .xlsx. Pastikan ukuran maksimal 5 MB."
      );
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
      const res = await api.importStudentsXlsx({
        file_base64: pickedFile.base64,
        dry_run: true,
      });
      setPreviewResult(res);
      setStep("PREVIEW");
    } catch (err: any) {
      setErrorText(
        err?.message ||
          "Gagal memeriksa isi file Excel. Pastikan format kolom sesuai template."
      );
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
      const res = await api.importStudentsXlsx({
        file_base64: pickedFile.base64,
        dry_run: false,
      });
      setCommitResult(res);
      setStep("DONE");
      onImported?.();
    } catch (err: any) {
      const maybeData = err?.data as ImportStudentsResponse | undefined;
      if (maybeData && Array.isArray(maybeData.errors)) {
        setPreviewResult(maybeData);
        setStep("PREVIEW");
      }
      setErrorText(
        err?.message || "Gagal mengimpor data siswa. Silakan periksa data kembali."
      );
    } finally {
      setImportingData(false);
    }
  };

  const handleDownloadCredentialsCsv = () => {
    if (!commitResult || commitResult.created_guardians.length === 0) return;
    setErrorText(null);
    try {
      const csv = buildCredentialsCsv(commitResult.created_guardians);
      const downloadRes = downloadUtf8Csv(
        csv,
        "kredensial-wali-baru-neoschola.csv"
      );
      if (!downloadRes.ok) {
        setErrorText(
          downloadRes.message || "Unduh file CSV saat ini tersedia di versi Web."
        );
        return;
      }
      setInfoText("File kredensial wali (.csv) berhasil diunduh.");
    } catch (err: any) {
      setErrorText(err?.message || "Gagal mengunduh file kredensial CSV.");
    }
  };

  const handleDownloadCredentialsXlsx = async () => {
    if (!commitResult || commitResult.created_guardians.length === 0) return;
    setErrorText(null);
    try {
      const { bytes, filename } = await api.downloadCredentialsExportXlsx({
        title: "Kredensial Wali Baru",
        credentials: commitResult.created_guardians.map((g) => ({
          role: "Wali Murid",
          name: g.guardian_name,
          email: g.guardian_email,
          phone: g.guardian_phone,
          temporary_password: g.temporary_password,
          context: `Siswa: ${g.student_names.join(", ")}`,
        })),
      });
      const downloadRes = downloadBinaryFile(bytes, filename);
      if (!downloadRes.ok) {
        setErrorText(
          downloadRes.message || "Unduh file Excel saat ini tersedia di versi Web."
        );
        return;
      }
      setInfoText(`File kredensial Excel (${filename}) berhasil diunduh.`);
    } catch (err: any) {
      setErrorText(err?.message || "Gagal mengunduh file kredensial Excel.");
    }
  };

  const stepIndex = step === "FILE" ? 1 : step === "PREVIEW" ? 2 : 3;
  const canCommit = Boolean(
    previewResult &&
      previewResult.valid_count > 0 &&
      previewResult.error_count === 0
  );
  const previewRows = previewResult?.preview.slice(0, 10) || [];

  return (
    <Sheet
      visible={visible}
      onClose={handleClose}
      title="Impor Master Siswa (.xlsx)"
      variant="floating"
    >
      <View style={styles.container}>
        {/* Indikator 3 Langkah */}
        <View style={styles.stepperRow}>
          {[
            { num: 1, label: "1. File" },
            { num: 2, label: "2. Pratinjau" },
            { num: 3, label: "3. Selesai" },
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
          <Alert variant="destructive" title="Perhatian" description={errorText!} />
        )}

        {Boolean(infoText) && (
          <Alert variant="info" title="Info" description={infoText!} />
        )}

        {step === "FILE" && (
          <View style={styles.stepSection}>
            <Alert
              variant="info"
              title="Panduan Singkat"
              description="Gunakan template resmi agar kolom NIS, NISN, nama siswa, rombel, dan data wali murid terbaca otomatis. Ukuran maksimal 5 MB."
            />

            <View style={styles.actionStack}>
              <Button
                title={
                  downloadingTemplate
                    ? "Mengunduh Template..."
                    : "Unduh Template (.xlsx)"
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
                title={pickingFile ? "Membuka Pemilih File..." : "Pilih File .xlsx"}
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
                    Ukuran: {formatFileSizeKb(pickedFile.sizeBytes)}
                  </Text>
                </View>
                <SpringPressable
                  onPress={handlePickFile}
                  style={styles.fileChangeLink}
                  accessibilityRole="button"
                  accessibilityLabel="Ganti file Excel"
                >
                  <Text style={styles.fileChangeText}>Ganti</Text>
                </SpringPressable>
              </View>
            )}

            <Button
              title={checkingData ? "Memeriksa Data..." : "Periksa Data"}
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
                <Text style={styles.summaryLabel}>Total</Text>
              </View>
              <View style={[styles.summaryBox, { backgroundColor: bento.mint }]}>
                <Text style={[styles.summaryValue, { color: bento.mintText }]}>
                  {previewResult.valid_count}
                </Text>
                <Text style={[styles.summaryLabel, { color: bento.mintText }]}>
                  Valid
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
                  Perlu Diperbaiki
                </Text>
              </View>
            </View>

            {previewResult.errors.length > 0 && (
              <View style={styles.errorListCard}>
                <Text style={styles.sectionTitleDanger}>
                  Daftar Kesalahan ({previewResult.errors.length})
                </Text>
                <View style={styles.listBody}>
                  {previewResult.errors.map((errItem, idx) => (
                    <Text
                      key={`${errItem.row}-${errItem.field || "row"}-${idx}`}
                      style={styles.errorRowText}
                    >
                      • Baris {errItem.row}
                      {errItem.field ? ` — [${errItem.field}]` : ""}:{" "}
                      {errItem.message}
                    </Text>
                  ))}
                </View>
              </View>
            )}

            {previewRows.length > 0 && (
              <View style={styles.previewCard}>
                <View style={styles.previewHeaderRow}>
                  <Text style={styles.sectionTitle}>Pratinjau Data Valid</Text>
                  {previewResult.preview.length > 10 && (
                    <Text style={styles.previewMoreText}>
                      10 dari {previewResult.preview.length} baris
                    </Text>
                  )}
                </View>
                {previewRows.map((row, idx) => (
                  <React.Fragment key={`${row.row}-${row.nis}`}>
                    {idx > 0 && <Separator />}
                    <View style={styles.previewRow}>
                      <View style={styles.previewRowTextCol}>
                        <Text style={styles.previewStudentName} numberOfLines={1}>
                          {row.full_name} ({row.class_name})
                        </Text>
                        <Text style={styles.previewMeta} numberOfLines={1}>
                          NIS {row.nis} · Wali: {row.guardian_name} (
                          {row.guardian_email})
                        </Text>
                      </View>
                      <Badge
                        label={
                          row.guardian_action === "CREATE"
                            ? "Wali Baru"
                            : "Wali Terdaftar"
                        }
                        variant={
                          row.guardian_action === "CREATE" ? "info" : "success"
                        }
                      />
                    </View>
                  </React.Fragment>
                ))}
              </View>
            )}

            <View style={styles.footerRow}>
              <Button
                title="Pilih File Lain"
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
                    ? "Mengimpor..."
                    : `Impor ${previewResult.valid_count} Siswa`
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
                <Text style={styles.successTitle}>Impor Siswa Berhasil</Text>
                <Text style={styles.successSub}>
                  {commitResult.imported_count} siswa berhasil ditambahkan ke
                  database sekolah.
                </Text>
              </View>
            </View>

            {commitResult.created_guardians.length > 0 ? (
              <View style={styles.credentialsSection}>
                <Alert
                  variant="warning"
                  title="Simpan Password Sementara Wali"
                  description={`Terbuat ${commitResult.created_guardians.length} akun wali baru. Unduh file CSV sekarang karena password sementara tidak ditampilkan ulang setelah sheet ditutup.`}
                />

                <Button
                  title="Unduh Kredensial (.xlsx)"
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
                  title="Unduh Kredensial (.csv)"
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
                  {commitResult.created_guardians.map((cred, idx) => (
                    <React.Fragment key={`${cred.guardian_email}-${idx}`}>
                      {idx > 0 && <Separator />}
                      <View style={styles.credRow}>
                        <Text style={styles.credName} numberOfLines={1}>
                          {cred.guardian_name}
                        </Text>
                        <Text style={styles.credMeta}>
                          Email: {cred.guardian_email}
                        </Text>
                        <Text style={styles.credPassword}>
                          Password: {cred.temporary_password}
                        </Text>
                        <Text style={styles.credStudents} numberOfLines={2}>
                          Siswa: {cred.student_names.join(", ")}
                        </Text>
                      </View>
                    </React.Fragment>
                  ))}
                </View>
              </View>
            ) : (
              <Alert
                variant="info"
                description="Semua siswa terhubung ke akun wali murid yang sudah terdaftar sebelumnya."
              />
            )}

            <View style={styles.footerRow}>
              <Button
                title="Impor File Lain"
                variant="outline"
                onPress={resetWorkflow}
                style={styles.footerBtn}
              />
              <Button
                title="Selesai"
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
