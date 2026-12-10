// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CritterLaunch from "./CritterLaunch.jsx";

vi.mock("../../lib/sound", () => ({
  playSound: vi.fn(),
  isMuted: () => true,
  toggleMuted: vi.fn(),
  useMuted: () => true,
}));
vi.mock("../../lib/confetti", () => ({ confetti: vi.fn() }));
vi.mock("../../lib/gameLoop", async (importOriginal) => ({ ...(await importOriginal()), useFrameLoop: () => {} }));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("Critter Launch screen", () => {
  it("spends saved cash in the shop and keeps the purchase", () => {
    localStorage.setItem(
      "sag:critter-save",
      JSON.stringify({ cash: 100, best: 120, launches: 3, levels: { helmet: 1 } }),
    );
    render(<CritterLaunch />);
    expect(screen.getByText("$100 to spend")).toBeTruthy();
    const helmet = screen.getByText("Bouncy helmet").closest("li").querySelector("button");
    expect(helmet.textContent).toBe("$40");
    fireEvent.click(helmet);
    expect(screen.getByText("$60 to spend")).toBeTruthy();
    const saved = JSON.parse(localStorage.getItem("sag:critter-save"));
    expect(saved.levels.helmet).toBe(2);
    expect(saved.levels.cannon).toBe(0);
    expect(saved.cash).toBe(60);
  });

  it("fires on Space, and locks the shop while the critter flies", () => {
    localStorage.setItem("sag:critter-save", JSON.stringify({ cash: 500, levels: {} }));
    render(<CritterLaunch />);
    const pause = screen.getByRole("button", { name: "Pause" });
    expect(pause.disabled).toBe(true);
    fireEvent.keyDown(window, { key: " " });
    expect(pause.disabled).toBe(false);
    expect(screen.getByText("Bigger cannon").closest("li").querySelector("button").disabled).toBe(true);
  });

  it("asks before starting over", () => {
    localStorage.setItem("sag:critter-save", JSON.stringify({ cash: 500, best: 900, levels: { cannon: 4 } }));
    render(<CritterLaunch />);
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, start over" }));
    expect(screen.getByText("$0 to spend")).toBeTruthy();
    expect(JSON.parse(localStorage.getItem("sag:critter-save")).levels.cannon).toBe(0);
  });
});
