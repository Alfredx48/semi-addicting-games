import { useEffect, useState } from "react";
import { canInstall, install } from "../../appManifest";

const appMode = () =>
  !!navigator.standalone || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
const active = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

export function useDisplay(root) {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [saved, setSaved] = useState(null);
  const [full, setFull] = useState(active);
  const [installed] = useState(() => appMode() && !active());
  const [prompt, setPrompt] = useState(canInstall);
  const native = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);

  useEffect(() => {
    let disposed = false,
      port,
      timer;
    const worker = import.meta.env.PROD ? navigator.serviceWorker : null;
    function check() {
      clearTimeout(timer);
      port?.close();
      if (!worker) {
        setSaved(false);
        return;
      }
      timer = setTimeout(() => setSaved(false), 15000);
      worker.ready
        .then((registration) => {
          if (disposed || !registration.active) return;
          const channel = new MessageChannel();
          port = channel.port1;
          port.onmessage = (e) => {
            if (disposed || channel.port1 !== port) return;
            clearTimeout(timer);
            setSaved(e.data === true);
            port.close();
          };
          registration.active.postMessage("offline-status", [channel.port2]);
        })
        .catch(() => {
          if (!disposed) setSaved(false);
        });
    }
    function network() {
      setOffline(!navigator.onLine);
      check();
    }
    function fullscreen() {
      setFull(active());
    }
    function refreshPrompt() {
      setPrompt(canInstall());
    }
    function added() {
      setPrompt(false);
    }
    const listeners = {
      online: network,
      offline: network,
      "rally-install-ready": refreshPrompt,
      appinstalled: added,
    };
    for (const [key, fn] of Object.entries(listeners)) window.addEventListener(key, fn);
    document.addEventListener("fullscreenchange", fullscreen);
    document.addEventListener("webkitfullscreenchange", fullscreen);
    worker?.addEventListener("controllerchange", check);
    check();
    return () => {
      disposed = true;
      clearTimeout(timer);
      port?.close();
      for (const [key, fn] of Object.entries(listeners)) window.removeEventListener(key, fn);
      document.removeEventListener("fullscreenchange", fullscreen);
      document.removeEventListener("webkitfullscreenchange", fullscreen);
      worker?.removeEventListener("controllerchange", check);
    };
  }, []);
  async function toggle(fallback) {
    try {
      if (active()) await (document.exitFullscreen ?? document.webkitExitFullscreen).call(document);
      else if (native) {
        const el = root.current;
        await (el.requestFullscreen ?? el.webkitRequestFullscreen).call(el);
      } else fallback();
    } catch {
      fallback();
    }
  }
  async function requestInstall() {
    try {
      await install();
    } catch {
      /* The browser menu remains available. */
    }
    setPrompt(false);
  }
  return { offline, saved, full, installed, native, prompt, toggle, requestInstall };
}
