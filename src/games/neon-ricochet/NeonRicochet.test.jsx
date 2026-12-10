// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NeonRicochet from "./NeonRicochet.jsx";
import { aim } from "./engine";

vi.mock("./engine", async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, aim: vi.fn(real.aim) };
});
vi.mock("./music", () => ({ createNeonMusic: () => ({ update() {}, dispose() {}, resume() {}, setEnabled() { return true; } }) }));
vi.mock("../../lib/sound", () => ({ playSound: vi.fn(), isMuted: () => true, toggleMuted: vi.fn(), useMuted: () => true }));
vi.mock("../../lib/confetti", () => ({ confetti: vi.fn() }));

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} })));
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  HTMLCanvasElement.prototype.getContext = () => null;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Neon Ricochet screen", () => {
  it("maps steering pad touches to the full arena width", () => {
    vi.stubGlobal("PointerEvent", MouseEvent);
    const { container } = render(<NeonRicochet />);
    const pad = container.querySelector(".nr-steering-pad");
    pad.setPointerCapture = vi.fn();
    pad.getBoundingClientRect = () => ({ left: 50, width: 200 });
    fireEvent.pointerDown(pad, { clientX: 150, buttons: 1 });
    expect(aim).toHaveBeenLastCalledWith(expect.any(Object), 400);
    fireEvent.pointerMove(pad, { clientX: 200, buttons: 1 });
    expect(aim).toHaveBeenLastCalledWith(expect.any(Object), 600);
  });

  it("launches, pauses on resize, and saves the larger ball preference", () => {
    render(<NeonRicochet />);
    fireEvent.click(screen.getByRole("button", { name: /Launch ball/ }));
    expect(screen.queryByRole("button", { name: /Launch ball/ })).toBeNull();
    fireEvent(window, new Event("resize"));
    expect(screen.getAllByRole("button", { name: /^Resume/ }).length).toBeGreaterThan(0);
    expect(screen.getByText("Take a breath.")).toBeTruthy();
    const ball = screen.getByRole("button", { name: /Larger, high contrast ball/ });
    fireEvent.click(ball);
    expect(ball.getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem("sag:ricochet-easy-view")).toBe("true");
  });

  it("choosing a ship before launching swaps it in straight away", () => {
    render(<NeonRicochet />);
    fireEvent.click(screen.getByRole("button", { name: /Bulwark/ }));
    expect(screen.getByText(/Bulwark ready/)).toBeTruthy();
    expect(localStorage.getItem("sag:ricochet-ship")).toBe('"bulwark"');
  });
});
