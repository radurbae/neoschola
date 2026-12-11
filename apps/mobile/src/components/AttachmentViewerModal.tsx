import React, { useEffect, useState } from "react";
import { View, Text, Image, StyleSheet, Linking, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { INTERNAL_ATTACHMENT_PATH_REGEX, isAllowedHttpUrl } from "@neoschola/shared";
import { Alert, Button, Sheet, StateView } from "./ui";
import { useI18n } from "../i18n";
import * as api from "../lib/api";
import { bento, radius, shadcn, spacing, typography } from "../theme/tokens";

export interface AttachmentViewerModalProps {
  url: string | null;
  title?: string;
  onClose: () => void;
}

export function AttachmentViewerModal({
  url,
  title,
  onClose,
}: AttachmentViewerModalProps) {
  const { t } = useI18n();
  const sheetTitle = title || t("viewer.title");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>("");
  const [filename, setFilename] = useState<string>("lampiran");

  useEffect(() => {
    let active = true;
    let createdObjectUrl: string | null = null;

    setError(null);
    setBlobUrl(null);
    setMimeType("");

    if (!url) return;

    if (!INTERNAL_ATTACHMENT_PATH_REGEX.test(url)) {
      return;
    }

    if (Platform.OS !== "web" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
      setError(t("viewer.webOnly"));
      return;
    }

    setLoading(true);
    api
      .fetchAuthenticatedAttachment(url)
      .then((res) => {
        if (!active) return;
        createdObjectUrl = URL.createObjectURL(res.blob);
        setBlobUrl(createdObjectUrl);
        setMimeType(res.mimeType);
        setFilename(res.filename);
      })
      .catch((err: any) => {
        if (!active) return;
        setError(err?.message || t("viewer.loadFailed"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [url]);

  const isExternal = Boolean(url && !INTERNAL_ATTACHMENT_PATH_REGEX.test(url));
  const isImage = mimeType.startsWith("image/");
  const isPdf = mimeType === "application/pdf";

  const handleOpenExternalOrBlob = () => {
    if (blobUrl && Platform.OS === "web" && typeof window !== "undefined") {
      window.open(blobUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (url && isAllowedHttpUrl(url)) {
      Linking.openURL(url).catch(() => {
        setError(t("viewer.openFailed"));
      });
    }
  };

  return (
    <Sheet
      visible={Boolean(url)}
      onClose={onClose}
      title={sheetTitle}
      variant="floating"
    >
      <View style={styles.body}>
        {loading && (
          <StateView type="loading" message={t("viewer.loading")} />
        )}

        {Boolean(error) && (
          <Alert
            variant="destructive"
            title={t("viewer.errorTitle")}
            description={error!}
          />
        )}

        {!loading && !error && isExternal && url && (
          <View style={styles.docBox}>
            <Ionicons name="link-outline" size={32} color={bento.iceBlueText} />
            <Text style={styles.docTitle}>{t("viewer.external")}</Text>
            <Text style={styles.docUrl} numberOfLines={2}>
              {url}
            </Text>
            <Button
              title={t("viewer.openLink")}
              variant="default"
              onPress={handleOpenExternalOrBlob}
              accessibilityLabel={t("viewer.openLinkA11y")}
            />
          </View>
        )}

        {!loading && !error && blobUrl && isImage && (
          <View style={styles.imageWrap}>
            <Image
              source={{ uri: blobUrl }}
              style={styles.previewImage}
              resizeMode="contain"
              accessibilityLabel={sheetTitle}
            />
            <Button
              title={t("viewer.fullSize")}
              variant="outline"
              size="sm"
              onPress={handleOpenExternalOrBlob}
              leftIcon={<Ionicons name="expand-outline" size={16} color={shadcn.foreground} />}
            />
          </View>
        )}

        {!loading && !error && blobUrl && !isImage && (
          <View style={styles.docBox}>
            <Ionicons
              name={isPdf ? "document-text-outline" : "document-outline"}
              size={36}
              color={bento.iceBlueText}
            />
            <Text style={styles.docTitle}>{filename}</Text>
            <Text style={styles.docSub}>
              {isPdf ? t("viewer.pdfDoc") : mimeType}
            </Text>
            <Button
              title={isPdf ? t("viewer.openPdf") : t("viewer.download")}
              variant="default"
              onPress={handleOpenExternalOrBlob}
              leftIcon={<Ionicons name="open-outline" size={16} color={shadcn.primaryForeground} />}
            />
          </View>
        )}

        <Button
          title={t("viewer.close")}
          variant="outline"
          onPress={onClose}
          accessibilityLabel={t("viewer.closeA11y")}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: spacing.md,
  },
  imageWrap: {
    gap: spacing.sm,
    alignItems: "center",
  },
  previewImage: {
    width: "100%",
    height: 320,
    borderRadius: radius.lg,
    backgroundColor: bento.pillSurface,
  },
  docBox: {
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: bento.pillSurface,
    alignItems: "center",
    gap: spacing.sm,
  },
  docTitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.family.semibold,
    color: shadcn.foreground,
    textAlign: "center",
  },
  docSub: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
  },
  docUrl: {
    fontSize: typography.size.xs,
    fontFamily: typography.family.regular,
    color: shadcn.mutedForeground,
    textAlign: "center",
  },
});
