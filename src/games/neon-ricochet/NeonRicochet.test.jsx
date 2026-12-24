// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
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

it("switches to Brick Volley, spends a boost, and keeps both games on return", () => {
  render(<NeonRicochet />);
  fireEvent.click(screen.getByRole("button", { name: /Brick Volley/ }));
  const boost = () => screen.getByRole("button", { name: /Split Signal/ });
  fireEvent.click(boost());
  fireEvent.click(screen.getByRole("button", { name: /Fire ×75/ }));
  fireEvent.click(screen.getByRole("button", { name: /Recall/ }));
  expect(boost().disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: /Paddle modes/ }));
  expect(screen.getByRole("button", { name: /Launch ball/ })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Brick Volley/ }));
  expect(boost().disabled).toBe(true);
});

it("resumes the next unlocked volley level", () => {
  localStorage.setItem("sag:ricochet-volley", "true");
  localStorage.setItem("sag:ricochet-volley-records", "[4,3]");
  render(<NeonRicochet />);
  const select = screen.getByRole("combobox", { name: "Choose level" });
  expect(select.value).toBe("2");
  expect(select.options[3].disabled).toBe(true);
});

it("shows a laser-earned bonus and equips it on recall", () => {
  localStorage.setItem("sag:ricochet-volley", "true");
  render(<NeonRicochet />);
  fireEvent.click(screen.getByRole("button", { name: /Pulse Cannons/ }));
  fireEvent.click(screen.getByRole("button", { name: /Fire ×25/ }));
  expect(screen.getByText("Up next")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Recall/ }));
  expect(screen.getByText("Bonus ready")).toBeTruthy();
  expect(screen.getByRole("button", { name: /Fireball/ }).getAttribute("aria-pressed")).toBe("true");
});

it("unlocks and equips a ball for beating a goal, and keeps it after a reload", () => {
  localStorage.setItem("sag:ricochet-volley", "true");
  localStorage.setItem("sag:ricochet-volley-records-2", "[6]");
  const first = render(<NeonRicochet />);
  fireEvent.click(screen.getByRole("button", { name: "Balls and trails" }));
  expect(screen.getByRole("button", { name: /^Trail: Moondust/ }).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Ball: Moonlet" }));
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  first.unmount();
  render(<NeonRicochet />);
  fireEvent.click(screen.getByRole("button", { name: "Balls and trails" }));
  expect(screen.getByRole("button", { name: "Ball: Moonlet" }).getAttribute("aria-pressed")).toBe("true");
});

it("opens every style after seven taps on the collection title, and closes them again", () => {
  localStorage.setItem("sag:ricochet-volley", "true");
  const first = render(<NeonRicochet />);
  const open = () => fireEvent.click(screen.getByRole("button", { name: "Balls and trails" }));
  const tap = (n) => { for (let i = 0; i < n; i++) fireEvent.click(screen.getByText("Collection")); };
  const infinity = () => screen.getByRole("button", { name: /^Ball: Infinity/ });
  open();
  tap(6);
  expect(infinity().disabled).toBe(true);
  tap(1);
  fireEvent.click(infinity());
  first.unmount();
  render(<NeonRicochet />);
  open();
  expect(infinity().getAttribute("aria-pressed")).toBe("true");
  tap(7);
  expect(infinity().disabled).toBe(true);
  expect(screen.getByRole("button", { name: "Ball: Starter Ball" }).getAttribute("aria-pressed")).toBe("true");
});

it("announces an earned power-up on the board, then puts it away once it lands", () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  localStorage.setItem("sag:ricochet-volley", "true");
  const { container } = render(<NeonRicochet />);
  fireEvent.click(screen.getByRole("button", { name: /Pulse Cannons/ }));
  expect(container.querySelector(".nv-drop")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Fire ×25/ }));
  const drop = container.querySelector(".nv-drop");
  expect(drop.textContent).toBe("Power-up!Fireball");
  expect(screen.getByRole("button", { name: /^Fireball/ }).className).toBe("has-bonus");
  act(() => vi.advanceTimersByTime(1700));
  expect(container.querySelector(".nv-drop")).toBeNull();
  vi.useRealTimers();
});
