import type { AnnouncementCategory } from "@neoschola/shared";
import { tr } from "../i18n/runtime";

export function announcementShareUrl(category: AnnouncementCategory, publishedAt: string): string {
  const message = tr("share.announcement", { category, publishedAt });
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
