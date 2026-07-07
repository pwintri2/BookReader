export function registerPwaServiceWorker(): void {
  if (!("serviceWorker" in navigator)) return;
  if (!window.isSecureContext && window.location.hostname !== "localhost") return;
  if (window.location.protocol !== "http:" && window.location.protocol !== "https:") return;

  window.addEventListener("load", () => {
    const manifestLinks = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="manifest"]'));
    const manifestHref = manifestLinks[manifestLinks.length - 1]?.href;
    const serviceWorkerUrl = manifestHref ? new URL("sw.js", manifestHref).href : new URL("sw.js", window.location.href).href;

    navigator.serviceWorker.register(serviceWorkerUrl).catch(() => {
      // The app remains fully usable without the service worker.
    });
  });
}
