import { Platform } from "react-native";
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
} from "@neoschola/shared";

export interface PickedAttachmentFile {
  file: Blob;
  name: string;
  mimeType: string;
  sizeBytes: number;
}

export type PickAttachmentResult =
  | { ok: true; file: PickedAttachmentFile | null }
  | { ok: false; message: string };

export const ATTACHMENT_WEB_ONLY_MESSAGE =
  "Unggah berkas foto atau PDF langsung saat ini tersedia melalui versi browser (Web/PWA). Anda tetap dapat memasukkan tautan URL http(s)://.";

const ALLOWED_EXT_REGEX = /\.(jpe?g|png|webp|pdf)$/i;

export function pickAttachmentFile(options?: {
  capture?: "environment";
}): Promise<PickAttachmentResult> {
  if (Platform.OS !== "web" || typeof document === "undefined") {
    return Promise.resolve({
      ok: false,
      message: ATTACHMENT_WEB_ONLY_MESSAGE,
    });
  }

  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = `${ALLOWED_ATTACHMENT_MIME_TYPES.join(",")},.jpg,.jpeg,.png,.webp,.pdf`;
    if (options?.capture) {
      input.setAttribute("capture", options.capture);
    }
    input.style.position = "fixed";
    input.style.left = "-9999px";
    input.style.opacity = "0";
    document.body.appendChild(input);

    let settled = false;
    let focusTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (focusTimer !== null) {
        clearTimeout(focusTimer);
        focusTimer = null;
      }
      input.removeEventListener("change", handleChange);
      input.removeEventListener("cancel", handleCancel);
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleWindowFocus);
      }
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    const finish = (res: PickAttachmentResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(res);
    };

    const handleCancel = () => finish({ ok: true, file: null });

    const handleWindowFocus = () => {
      if (focusTimer !== null) clearTimeout(focusTimer);
      focusTimer = setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) {
          finish({ ok: true, file: null });
        }
      }, 450);
    };

    const handleChange = () => {
      const file = input.files?.[0];
      if (!file) {
        finish({ ok: true, file: null });
        return;
      }

      if (file.size > MAX_ATTACHMENT_BYTES) {
        finish({
          ok: false,
          message:
            "Ukuran berkas melebihi 5 MB. Perkecil atau kompres berkas sebelum mengunggah.",
        });
        return;
      }

      const validMime = (ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(
        file.type
      );
      const validExt = ALLOWED_EXT_REGEX.test(file.name);
      if (!validMime && !validExt) {
        finish({
          ok: false,
          message:
            "Format berkas tidak didukung. Gunakan foto JPG, PNG, WebP, atau PDF.",
        });
        return;
      }

      finish({
        ok: true,
        file: {
          file,
          name: file.name,
          mimeType: file.type || "application/octet-stream",
          sizeBytes: file.size,
        },
      });
    };

    input.addEventListener("change", handleChange);
    input.addEventListener("cancel", handleCancel);
    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleWindowFocus);
    }
    input.click();
  });
}

export function formatAttachmentBytes(sizeBytes: number): string {
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  const kb = sizeBytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
