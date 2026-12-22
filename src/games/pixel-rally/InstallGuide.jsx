import { useEffect, useRef } from "react";

export default function InstallGuide({ display, close }) {
  const dialog = useRef();
  const apple =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog className="installGuide" aria-labelledby="install-title" ref={dialog} onCancel={close}>
      <h2 id="install-title">Full screen & offline</h2>
      {!display.installed && (
        <>
          {apple ? (
            <p>
              In Safari, tap <b>Share → Add to Home Screen</b>. Turn on <b>Open as Web App</b> if shown, then
              tap <b>Add</b>.
            </p>
          ) : (
            <p>
              Use <b>Install app</b> or <b>Add to Home Screen</b> in your browser menu.
            </p>
          )}
          {display.prompt && (
            <button className="go" onClick={display.requestInstall}>
              Install Pixel Rally
            </button>
          )}
          <p>
            Launch Pixel Rally from its icon to hide the address bar. Open it once while online and wait for{" "}
            <b>Offline ready</b>.
          </p>
        </>
      )}
      <p role="status">
        {display.saved === null
          ? "Saving game files…"
          : display.saved
            ? "Offline ready"
            : "Offline files unavailable. Open the HTTPS game link online and reload."}
      </p>
      <p>Classic, Endless and Local Multiplayer work offline. Room codes require internet.</p>
      <button onClick={close}>Done</button>
    </dialog>
  );
}
