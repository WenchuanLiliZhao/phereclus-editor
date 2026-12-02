import { describe, expect, test } from "vitest";
import { tabDropIndex } from "./order.ts";

describe("tabDropIndex", () => {
    const centers = [10, 30, 50];

    test("keeps a tab while the pointer has not passed a neighbour", () => {
        expect(tabDropIndex(0, centers, 10)).toBe(0);
        expect(tabDropIndex(1, centers, 30)).toBe(1);
        expect(tabDropIndex(1, centers, 31)).toBe(1);
        expect(tabDropIndex(2, centers, 50)).toBe(2);
    });

    test("counts the tabs whose centres the pointer has passed", () => {
        expect(tabDropIndex(2, centers, 9)).toBe(0);
        expect(tabDropIndex(2, centers, 11)).toBe(1);
        expect(tabDropIndex(2, centers, 31)).toBe(2);
        expect(tabDropIndex(0, centers, 31)).toBe(1);
        expect(tabDropIndex(0, centers, 51)).toBe(2);
        expect(tabDropIndex(1, centers, 9)).toBe(0);
        expect(tabDropIndex(1, centers, 51)).toBe(2);
    });
});
