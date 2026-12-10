import { describe, it, expect } from "vitest";
import {
  SUFFIX_ALPHABET,
  SUFFIX_LENGTH,
  randomReferralSuffix,
} from "../../src/modules/referrals/referral-suffix";

describe("referral-suffix (fase 224, D-07)", () => {
  it("el alfabeto tiene 36 caracteres sin repetir y el largo es 4", () => {
    expect(SUFFIX_ALPHABET).toHaveLength(36);
    expect(new Set(SUFFIX_ALPHABET.split("")).size).toBe(36);
    expect(SUFFIX_LENGTH).toBe(4);
  });

  it("2000 sufijos: todos A-Z0-9 de 4 caracteres y no es un valor fijo", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const suffix = randomReferralSuffix();
      expect(suffix).toMatch(/^[A-Z0-9]{4}$/);
      for (const ch of suffix) seen.add(ch);
    }
    expect(seen.size).toBeGreaterThanOrEqual(30);
  });

  it("con pick fijo en 0 sale AAAA", () => {
    expect(randomReferralSuffix(() => 0)).toBe("AAAA");
  });

  it("con pick fijo en 35 sale 9999", () => {
    expect(randomReferralSuffix(() => 35)).toBe("9999");
  });

  it("le pide a pick un máximo igual al largo del alfabeto", () => {
    const maxes: number[] = [];
    randomReferralSuffix((max) => {
      maxes.push(max);
      return 0;
    });
    expect(maxes).toEqual([36, 36, 36, 36]);
  });
});
