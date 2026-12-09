/**
 * Unit tests del link por pieza (fase 223, plan 06).
 *
 * Puros, sin DB: el link se arma con el código y la pieza.
 */

import { describe, it, expect } from "vitest";
import { buildPieceShareUrl } from "../../src/modules/share/share-url";

describe("buildPieceShareUrl (fase 223)", () => {
  it("sin pieza es el link base de invitación, sin query", () => {
    const url = buildPieceShareUrl("FRANCO-MICELI", null);
    expect(url.endsWith("/invitacion/FRANCO-MICELI")).toBe(true);
    expect(url).not.toContain("?");
  });

  it("con pieza agrega exactamente los cuatro utm en orden", () => {
    const url = buildPieceShareUrl("FRANCO-MICELI", {
      kind: "week",
      ref: 20261130,
    });
    expect(
      url.endsWith(
        "/invitacion/FRANCO-MICELI?utm_source=app&utm_medium=compartir&utm_campaign=week&utm_content=week-20261130",
      ),
    ).toBe(true);
  });

  it("la invitación lleva ref 0 en utm_content", () => {
    const url = buildPieceShareUrl("ABC-1", { kind: "invite", ref: 0 });
    expect(url).toContain("utm_campaign=invite&utm_content=invite-0");
  });

  it("nunca apunta a una tienda de apps (D-19)", () => {
    const kinds = ["invite", "week", "month", "year", "achievement"] as const;
    for (const kind of kinds) {
      const url = buildPieceShareUrl("FRANCO-MICELI", { kind, ref: 1 });
      expect(url).not.toContain("apps.apple.com");
      expect(url).not.toContain("play.google.com");
    }
  });
});
