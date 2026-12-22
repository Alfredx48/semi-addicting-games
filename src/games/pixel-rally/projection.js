import { C } from "./config";

// The far half occupies less screen space. Apply the same perspective to
// posts, paddles, particles and pointer input, never to simulation velocities.
export const projectY = (y) => (C.top * y) / (1 - ((1 - C.top) * y) / C.height);
export const unprojectY = (y) => y / (C.top + ((1 - C.top) * y) / C.height);
export const projectX = (x, y, width) =>
  width / 2 + ((x - width / 2) * C.top) / (1 - ((1 - C.top) * y) / C.height);
