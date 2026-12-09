// A small message that pops up at the bottom of the screen and fades away.
export function toast(text, kind = "info") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.setAttribute("role", kind === "error" ? "alert" : "status");
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.classList.add("leaving"), 2200);
  setTimeout(() => el.remove(), 2600);
}
