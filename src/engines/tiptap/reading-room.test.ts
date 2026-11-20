import { describe, expect, test } from "vitest";
import { WRITING_FOOT, WRITING_ROOM, writingScrollDelta } from "./reading-room.ts";

describe("writing room", () => {
  test("a line already clear of the window does not scroll", () => {
    expect(writingScrollDelta(WRITING_ROOM, 0)).toBe(0);
    expect(writingScrollDelta(WRITING_ROOM + 40, 0)).toBe(0);
  });

  test("a line at the end of the writing scrolls until the room is under it", () => {
    expect(writingScrollDelta(0, 0)).toBe(WRITING_ROOM);
    expect(writingScrollDelta(120, 10)).toBe(WRITING_ROOM - 120);
  });

  test("a line above the end of a long page does not scroll", () => {
    expect(writingScrollDelta(20, WRITING_FOOT + 1)).toBe(0);
  });

  test("a line within the threshold of the end still scrolls", () => {
    expect(writingScrollDelta(0, WRITING_FOOT)).toBe(WRITING_ROOM);
  });
});
