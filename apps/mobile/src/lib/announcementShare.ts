import type { AnnouncementCategory } from "@neoschola/shared";

export function announcementShareUrl(category: AnnouncementCategory, publishedAt: string): string {
  const message = `Pengumuman ${category} diterbitkan ${publishedAt}. Buka NeoSchola untuk membaca selengkapnya.`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
