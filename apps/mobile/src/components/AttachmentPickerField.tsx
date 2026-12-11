import React, { useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { AttachmentKind } from "@neoschola/shared";
import { Alert, Button, Input, Label, SpringPressable } from "./ui";
import { useI18n } from "../i18n";
import * as api from "../lib/api";
import {
  formatAttachmentBytes,
  pickAttachmentFile,
  type PickedAttachmentFile,
} from "../lib/attachmentFile";
import { bento, radius, shadcn, spacing, touchTarget, typography } from "../theme/tokens";

export interface AttachmentPickerFieldProps {
  label: string;
  helperText?: string;
  kind: AttachmentKind;
  studentId: string | null | undefined;
  value: string;
  onChange: (nextUrl: string) => void;
  onPreviewPress?: (url: string) => void;
  urlPlaceholder?: string;
}

export function AttachmentPickerField({
  label,
  helperText,
  kind,
  studentId,
  value,
  onChange,
  onPreviewPress,
  urlPlaceholder = "https://...",
}: AttachmentPickerFieldProps) {
  const { t } = useI18n();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<PickedAttachmentFile | null>(null);
  const [uploadedInfo, setUploadedInfo] = useState<{
    name: string;
    sizeBytes: number;
    mimeType: string;
  } | null>(null);
  const [showUrlFallback, setShowUrlFallback] = useState(false);

  const performUpload = async (picked: PickedAttachmentFile) => {
    if (!studentId) {
      setUploadError(t("picker.studentMissing"));
      return;
    }
    setUploading(true);
    setUploadError(null);
    setPendingFile(picked);

    try {
      const res = await api.uploadAttachment({
        file: picked.file,
        filename: picked.name,
        kind,
        student_id: studentId,
      });
      onChange(res.attachment.url);
      setUploadedInfo({
        name: picked.name,
        sizeBytes: res.attachment.byte_size,
        mimeType: res.attachment.mime_type,
      });
      setPendingFile(null);
    } catch (err: any) {
      // Pertahankan isian form lain & simpan pendingFile agar wali bisa coba lagi
      setUploadError(err?.message || t("picker.uploadFailed"));
    } finally {
      setUploading(false);
    }
  };

  const handlePick = async (capture?: "environment") => {
    setUploadError(null);
    const res = await pickAttachmentFile({ capture });
    if (!res.ok) {
      setUploadError(res.message);
      setShowUrlFallback(true);
      return;
    }
    if (!res.file) return;
    await performUpload(res.file);
  };

  const isInternalUploaded = value.startsWith("/api/attachments/");

  return (
    <View style={styles.container}>
      <Label>{label}</Label>

      <View style={styles.pickerRow}>
        <Button
          title={
            uploading ? t("picker.uploading") : t("picker.choose")
          }
          variant="outline"
          size="sm"
          loading={uploading}
          onPress={() => handlePick()}
          leftIcon={
            <Ionicons name="cloud-upload-outline" size={16} color={shadcn.foreground} />
          }
          style={styles.pickerBtn}
          accessibilityLabel={t("picker.chooseA11y")}
        />
        <Button
          title={t("picker.camera")}
          variant="outline"
          size="sm"
          disabled={uploading}
          onPress={() => handlePick("environment")}
          leftIcon={
            <Ionicons name="camera-outline" size={16} color={shadcn.foreground} />
          }
          style={styles.cameraBtn}
          accessibilityLabel={t("picker.cameraA11y")}
        />
      </View>

      {isInternalUploaded && (
        <View style={styles.uploadedChip}>
          <View style={styles.uploadedIconBox}>
            <Ionicons name="checkmark-circle" size={18} color={bento.mintText} />
          </View>
          <View style={styles.uploadedTextCol}>
            <Text style={styles.uploadedTitle} numberOfLines={1}>
              {uploadedInfo?.name || t("picker.uploadedSafe")}
            </Text>
            <Text style={styles.uploadedSub}>
              {uploadedInfo
                ? `${formatAttachmentBytes(uploadedInfo.sizeBytes)} · ${t(
                    "picker.encrypted"
                  )}`
                : t("picker.savedOnServer")}
            </Text>
          </View>
          {Boolean(onPreviewPress) && (
            <SpringPressable
              onPress={() => onPreviewPress?.(value)}
              style={styles.previewLink}
              accessibilityRole="button"
              accessibilityLabel={t("picker.previewA11y")}
            >
              <Text style={styles.previewLinkText}>{t("picker.view")}</Text>
            </SpringPressable>
          )}
          <SpringPressable
            onPress={() => {
              onChange("");
              setUploadedInfo(null);
              setPendingFile(null);
            }}
            style={styles.clearLink}
            accessibilityRole="button"
            accessibilityLabel={t("picker.removeA11y")}
          >
            <Ionicons name="close" size={16} color={shadcn.mutedForeground} />
          </SpringPressable>
        </View>
      )}

      {Boolean(uploadError) && (
        <View style={styles.errorBox}>
          <Alert
            variant="destructive"
            description={uploadError!}
          />
          {pendingFile && (
            <Button
              title={t("picker.retryUpload")}
              variant="outline"
              size="sm"
              loading={uploading}
              onPress={() => performUpload(pendingFile)}
              accessibilityLabel={t("picker.retryUploadA11y")}
            />
          )}
        </View>
      )}

      <SpringPressable
        onPress={() => setShowUrlFallback((prev) => !prev)}
        style={styles.fallbackToggle}
        accessibilityRole="button"
        accessibilityLabel={t("picker.urlToggleA11y")}
      >
        <Text style={styles.fallbackToggleText}>
          {showUrlFallback ? t("picker.hideUrl") : t("picker.showUrl")}
        </Text>
      </SpringPressable>

      {showUrlFallback && (
        <Input
          value={isInternalUploaded ? "" : value}
          onChangeText={(next) => {
            setUploadedInfo(null);
            onChange(next);
          }}
          placeholder={urlPlaceholder}
          accessibilityLabel={t("picker.urlA11y")}
        />
      )}

      {Boolean(helperText) && (
        <Text style={styles.helperText}>{helperText}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  pickerRow: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  pickerBtn: {
    flex: 1,
  },
  cameraBtn: {
    minWidth: 108,
  },
  uploadedChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: shadcn.status.success.border,
    backgroundColor: shadcn.status.success.bg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  uploadedIconBox: {
    width: 28,
    height: 28,
    borderRadius: radius.md,
    backgroundColor: bento.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  uploadedTextCol: {
    flex: 1,
    minWidth: 0,
  },
  uploadedTitle: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
  },
  uploadedSub: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  previewLink: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.xs,
    justifyContent: "center",
  },
  previewLinkText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.semibold,
    color: bento.iceBlueText,
  },
  clearLink: {
    minWidth: 32,
    minHeight: touchTarget.minHeight,
    alignItems: "center",
    justifyContent: "center",
  },
  errorBox: {
    gap: spacing.xs,
  },
  fallbackToggle: {
    paddingVertical: 2,
  },
  fallbackToggleText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.medium,
    color: bento.iceBlueText,
  },
  helperText: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    lineHeight: typography.lineHeight.xs,
  },
});
