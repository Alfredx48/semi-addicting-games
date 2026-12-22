// Keep the arcade and the standalone game separate even after client-side navigation.
// Never install an invitation's temporary room query as the launch URL.
const rallyPath = "/play/pixel-rally";
let installPrompt;
export function selectManifest(pathname) {
  const rally = pathname.replace(/\/$/, "") === rallyPath;
  const manifest = document.querySelector('link[rel="manifest"]');
  const href = rally ? "/pixel-rally.webmanifest" : "/manifest.webmanifest";
  if (manifest.getAttribute("href") === href) return;
  installPrompt = null;
  manifest.href = href;
  document.querySelector('link[rel="apple-touch-icon"]').href = rally
    ? "/rally-180.png"
    : "/apple-touch-icon.png";
  document.querySelector('meta[name="apple-mobile-web-app-title"]').content = rally
    ? "Pixel Rally"
    : "SA Games";
  document.querySelector('meta[name="theme-color"]').content = rally ? "#100d30" : "#140a26";
}

export function watchInstall() {
  selectManifest(location.pathname);
  window.addEventListener("beforeinstallprompt", (event) => {
    if (location.pathname.replace(/\/$/, "") !== rallyPath) return;
    event.preventDefault();
    installPrompt = event;
    window.dispatchEvent(new Event("rally-install-ready"));
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
  });
}
export const canInstall = () => Boolean(installPrompt);
export async function install() {
  const event = installPrompt;
  installPrompt = null;
  if (event) await event.prompt();
}
