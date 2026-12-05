import * as api from "./api";

export function supportsPush(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function enablePush(): Promise<void> {
  if (!supportsPush()) throw new Error("Browser ini belum mendukung notifikasi push. Di iPhone, tambahkan NeoSchola ke Layar Utama terlebih dahulu.");
  const { publicKey } = await api.getPushKey();
  if (!publicKey) throw new Error("Notifikasi push belum tersedia di server.");
  if (await Notification.requestPermission() !== "granted") throw new Error("Izin notifikasi belum diberikan.");
  await navigator.serviceWorker.register("/push-sw.js");
  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const bytes = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - publicKey.length % 4) % 4)), (c) => c.charCodeAt(0));
  const subscription = existing ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  try {
    await api.savePushSubscription(subscription.toJSON());
  } catch (error) {
    if (!existing) await subscription.unsubscribe();
    throw error;
  }
}

export async function disablePush(): Promise<void> {
  if (!supportsPush()) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  const endpoint = subscription.endpoint;
  if (!await subscription.unsubscribe()) throw new Error("Tidak dapat menonaktifkan notifikasi pada perangkat ini.");
  await api.deletePushSubscription(endpoint);
}
