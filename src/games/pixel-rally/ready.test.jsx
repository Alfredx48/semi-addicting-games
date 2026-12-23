// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { network } from "../tictactoe/online/fake-peer";
import PixelRally from "./PixelRally";
import { useRoom } from "./useRoom";
import ReadyPanel, { OnlineReady } from "./ReadyPanel";

vi.mock("peerjs", async () => ({ Peer: (await import("../tictactoe/online/fake-peer")).FakePeer }));
vi.mock("./landscape", () => ({ landscape: vi.fn() }));
vi.mock("./sprites", () => ({ spriteUrl: () => "/sprite.png" }));
const sound = vi.hoisted(() => vi.fn());
vi.mock("./audio", () => ({
  synth: () => ({
    sound,
    unlock: vi.fn(),
    visibility: vi.fn(),
    close: vi.fn(),
    music: {
      update: vi.fn(),
      scene: vi.fn(),
      follow: vi.fn(),
      track: () => ({ name: "Test" }),
      previewing: () => false,
    },
  }),
}));

function rotate(portrait) {
  window.innerWidth = portrait ? 390 : 844;
  window.innerHeight = portrait ? 844 : 390;
  fireEvent(window, new Event("resize"));
}
beforeEach(() => {
  document.head.innerHTML = '<meta name="viewport" content="width=device-width">';
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  rotate(false);
});
afterEach(() => {
  localStorage.removeItem("rally-v1");
  cleanup();
  network.reset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const second = () => act(() => vi.advanceTimersByTime(1000));

it("keeps menus in portrait, waits indefinitely after 3-2-1 and pauses on rotation", () => {
  vi.useFakeTimers();
  rotate(true);
  const { container } = render(
    <MemoryRouter>
      <PixelRally />
    </MemoryRouter>,
  );
  expect(screen.queryByText("Rotate to play")).toBeNull();
  click(/Single Player/);
  click(/Classic Mode/);
  expect(screen.getByLabelText("CPU difficulty")).toBeTruthy();
  click("Start Game");
  for (const time of [3, 2, 1]) {
    expect(screen.getByRole("timer").textContent).toBe(String(time));
    second();
  }
  second();
  expect(screen.getByText("Rotate to play")).toBeTruthy();
  expect(container.querySelector(".pr-court")).toBeNull();
  rotate(false);
  expect(container.querySelector(".pr-court")).toBeTruthy();
  rotate(true);
  expect(screen.getByText("Paused")).toBeTruthy();
  click("Settings");
  click("Back");
  click("Resume");
  expect(screen.getByText("Rotate to play")).toBeTruthy();
  click("Back");
  expect(screen.getByText("Paused")).toBeTruthy();
});

it("waits for the rotation countdown if a solo player turns early", () => {
  vi.useFakeTimers();
  const begin = vi.fn();
  const panel = (view) => <ReadyPanel mode="endless" view={view} begin={begin} />;
  const { rerender } = render(panel("portrait"));
  second();
  rerender(panel("landscape"));
  second();
  expect(begin).not.toHaveBeenCalled();
  second();
  expect(begin).toHaveBeenCalledTimes(1);
});

it("requires separate local taps and clears them when leaving landscape", () => {
  const begin = vi.fn();
  const panel = (view) => <ReadyPanel mode="local" view={view} begin={begin} />;
  const { rerender } = render(panel("landscape"));
  click(/P1/);
  rerender(panel("portrait"));
  rerender(panel("landscape"));
  click(/P2/);
  expect(begin).not.toHaveBeenCalled();
  click(/P1/);
  expect(begin).toHaveBeenCalledTimes(1);
});

async function pair() {
  const prefs = { enabled: [], cpu: 1, target: 7 };
  const player = () => {
    const show = vi.fn();
    const { result } = renderHook(() => useRoom(prefs, { sound: vi.fn() }, vi.fn(), show));
    return { room: () => result.current, game: () => result.current.ref.current?.game, show };
  };
  const h = player(),
    g = player();
  act(() => h.room().connect(true));
  await waitFor(() => expect(h.room().status).toBe("waiting"));
  act(() => g.room().setCode(h.room().code));
  act(() => g.room().connect(false));
  await waitFor(() => expect(g.room().status).toBe("connected"));
  act(() => h.room().start());
  return [h, g];
}
it.each([0, 1])("holds the host clock until both players confirm, player %i first", async (first) => {
  const pairings = await pair();
  const a = pairings[first],
    b = pairings[1 - first];
  act(() => {
    a.room().report("landscape");
    b.room().report("portrait");
  });
  const panel = () => <OnlineReady room={a.room()} />;
  const ui = render(panel());
  expect(screen.getByRole("status").textContent).toMatch(/rotate to landscape/);
  expect(screen.getByRole("button").disabled).toBe(true);
  act(() => a.room().confirm());
  expect(a.room().check.mine).toBe("landscape");
  act(() => b.room().report("landscape"));
  ui.rerender(panel());
  click("Ready");
  expect(b.room().check.theirs).toBe("ready");
  expect(a.game()).toBeNull();
  act(() => b.room().report("portrait"));
  expect(a.room().check.mine).toBe("landscape");
  act(() => {
    b.room().report("landscape");
    b.room().confirm();
  });
  expect(a.game()).toBeNull();
  act(() => a.room().confirm());
  for (const side of pairings) {
    expect(side.game()).toMatchObject({ phase: "count", time: 3, target: 7 });
    expect(side.show).toHaveBeenLastCalledWith("play");
  }
  expect(network.sent.filter((m) => m.data.type === "start")).toHaveLength(1);
});

it("synchronizes a pause, rejects old confirmations, and starts a fresh rematch check", async () => {
  const [h, g] = await pair();
  const both = () =>
    act(() => {
      h.room().report("landscape");
      g.room().report("landscape");
    });
  both();
  act(() => {
    h.room().confirm();
    g.room().confirm();
  });
  act(() => g.room().hold());
  both();
  act(() => g.room().ref.current.send({ type: "view", state: "ready", round: 1 }));
  act(() => h.room().confirm());
  expect(h.game().paused).toBe(true);
  expect(g.game().paused).toBe(true);
  act(() => g.room().confirm());
  expect(h.game().paused).toBe(false);
  expect(g.game().paused).toBe(false);
  h.game().phase = g.game().phase = "done";
  act(() => {
    g.room().rematch();
    h.room().rematch();
  });
  expect(g.room().check.round).toBe(3);
  expect(h.game()).toBeNull();
  both();
  act(() => g.room().confirm());
  expect(h.game()).toBeNull();
  act(() => h.room().confirm());
  expect(g.game().phase).toBe("count");
});

it("closes the ready screen if the other player leaves", async () => {
  const [h, g] = await pair();
  act(() => h.room().leave());
  expect(g.room().error).toMatch(/left|disconnected/);
  expect(g.room().check).toBeNull();
  expect(g.show).toHaveBeenLastCalledWith("online");
});

it("takes two room-code clients from portrait menus through Ready to the same serve", async () => {
  rotate(true);
  const device = () => {
    const { container } = render(
      <MemoryRouter>
        <PixelRally />
      </MemoryRouter>,
    );
    const ui = within(container);
    const tap = (name) => fireEvent.click(ui.getByRole("button", { name }));
    tap(/Online Multiplayer/);
    return { tap, ui, container };
  };
  const host = device();
  host.tap("Create Room");
  host.tap("Create Room");
  await host.ui.findByText(/Waiting for a friend/);
  const guest = device();
  const code = host.container.querySelector(".roomBox strong").textContent;
  fireEvent.change(guest.ui.getByLabelText("Room code"), { target: { value: code } });
  guest.tap("Join Room");
  await host.ui.findByRole("button", { name: "Start Match" });
  vi.useFakeTimers();
  host.tap("Start Match");
  expect(screen.getAllByText("Rotate to play")).toHaveLength(2);
  rotate(false);
  second();
  second();
  second();
  guest.tap("Ready");
  expect(host.ui.getByText("Your friend is ready!")).toBeTruthy();
  expect(document.querySelectorAll(".pr-court")).toHaveLength(0);
  host.tap("Ready");
  expect(document.querySelectorAll(".pr-court")).toHaveLength(2);
  rotate(true);
  expect(screen.getAllByText("Paused")).toHaveLength(2);
  rotate(false);
  host.tap("Ready to resume");
  expect(document.querySelectorAll(".pr-court")).toHaveLength(0);
  guest.tap("Ready to resume");
  expect(document.querySelectorAll(".pr-court")).toHaveLength(2);
});

it.each([true, false])("swaps the HUD during play and from pause, immersive %s", (immersive) => {
  localStorage.setItem("rally-v1", JSON.stringify({ immersive, left: false }));
  try {
    const { container } = render(
      <MemoryRouter>
        <PixelRally />
      </MemoryRouter>,
    );
    click(/Single Player/);
    click(/Endless/);
    const court = container.querySelector(".pr-court");
    const button = screen.getByRole("button", { name: "Switch to left-handed mode" });
    expect(button.closest(immersive ? "header" : "footer")).toBeTruthy();
    fireEvent.click(button);
    expect(container.querySelector(".lefty .pr-court")).toBe(court);
    expect(JSON.parse(localStorage.getItem("rally-v1")).left).toBe(true);
    click("Pause");
    click("Switch to right-handed mode");
    click("Resume");
    expect(container.querySelector(".lefty")).toBeNull();
    expect(JSON.parse(localStorage.getItem("rally-v1")).left).toBe(false);
  } finally {
    localStorage.removeItem("rally-v1");
  }
});

it.each([[/Single Player/, /Classic Mode/], [/Local Multiplayer/], [/Online Multiplayer/, /Create Room/]])(
  "steps the winning score on tap and hold in %s",
  (menu, next) => {
    vi.useFakeTimers();
    vi.stubGlobal("PointerEvent", MouseEvent);
    rotate(true);
    render(
      <MemoryRouter>
        <PixelRally />
      </MemoryRouter>,
    );
    click(menu);
    if (next) click(next);
    const input = screen.getByLabelText("Winning score");
    const up = screen.getByRole("button", { name: "Increase winning score" });
    const down = screen.getByRole("button", { name: "Decrease winning score" });
    const advance = (ms) => act(() => vi.advanceTimersByTime(ms));
    fireEvent.change(input, { target: { value: "5" } });
    sound.mockClear();
    fireEvent.pointerDown(up);
    fireEvent.pointerUp(up);
    fireEvent.click(up, { detail: 1 });
    advance(500);
    expect(input.value).toBe("6");
    expect(sound.mock.calls).toEqual([["press"]]);
    sound.mockClear();
    fireEvent.pointerDown(down);
    advance(359);
    expect(input.value).toBe("5");
    advance(171);
    expect(input.value).toBe("2");
    fireEvent.pointerCancel(down);
    advance(500);
    expect(input.value).toBe("2");
    expect(sound.mock.calls).toEqual([["press"], ["repeatPress"], ["repeatPress"], ["repeatPress"]]);
    fireEvent.click(down);
    expect(sound).toHaveBeenLastCalledWith("press");
    expect(down.disabled).toBe(true);
    fireEvent.change(input, { target: { value: "98" } });
    sound.mockClear();
    fireEvent.pointerDown(up);
    advance(1000);
    expect(sound.mock.calls).toEqual([["press"], ["repeatPress"]]);
    expect(input.value).toBe("100");
    expect(up.disabled).toBe(true);
    fireEvent.pointerUp(up);
    fireEvent.pointerDown(down);
    fireEvent(window, new Event("blur"));
    advance(500);
    expect(input.value).toBe("99");
    fireEvent.pointerDown(down);
    click("Back");
    advance(500);
    expect(JSON.parse(localStorage.getItem("rally-v1")).target).toBe(98);
  },
);

it("shows quick controls before play and remembers dismissal across modes and reloads", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const app = <MemoryRouter><PixelRally /></MemoryRouter>;
  const first = render(app);
  click(/Single Player/);
  const tips = screen.getByLabelText("Quick start");
  expect(tips.textContent).toMatch(/other net/);
  expect(tips.textContent).toMatch(/second finger on contact/);
  expect(tips.textContent).toMatch(/last hitter/);
  click("Got it");
  expect(screen.queryByLabelText("Quick start")).toBeNull();
  first.unmount();
  render(app);
  click(/Local Multiplayer/);
  expect(screen.queryByLabelText("Quick start")).toBeNull();
});

it("keeps the pause music toggle independent of the volume at both ends", () => {
  render(
    <MemoryRouter>
      <PixelRally />
    </MemoryRouter>,
  );
  click(/Single Player/);
  click(/Endless/);
  click("Pause");
  const music = within(screen.getByRole("region", { name: "Match music" }));
  const slider = music.getByRole("slider", { name: "Music volume" });
  for (const value of ["0", "1"]) {
    fireEvent.change(slider, { target: { value } });
    click("Music on");
    expect(slider.value).toBe(value);
    click("Music off");
    expect(slider.value).toBe(value);
  }
});
