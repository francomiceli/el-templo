/**
 * Unit tests de los textos de los accionables del profe (fase 222, plan 01).
 *
 * Los literales esperados están copiados de D-11 (222-CONTEXT.md): Franco los
 * aprobó palabra por palabra. Puro, sin base de datos.
 */

import { describe, it, expect } from "vitest";
import {
  ACCIONABLE_GROUP_KEYS,
  type AccionableGroupKey,
  type AccionableText,
} from "../../src/modules/accionables/types";
import {
  ACCIONABLE_GROUP_TITLES,
  ACCIONABLE_TEXT_LIMITS,
  DEFAULT_ACCIONABLE_TEXTS,
  GYM_NAME_FALLBACK,
  GYM_PLACEHOLDER,
  isAccionableGroupKey,
  normalizeAccionableText,
  normalizeRestTitle,
  DEFAULT_REST_TITLE,
  REST_TITLE_MAX_LENGTH,
  resolveGymName,
} from "../../src/modules/accionables/texts";

/** D-11 con "El Templo" como nombre del gimnasio. */
const D11: Record<AccionableGroupKey, AccionableText> = {
  prueba: {
    context: "Es su primera vez en El Templo.",
    bullets: [
      {
        lead: "Al llegar",
        body: "preguntale qué lo trae, si tiene alguna lesión o dolor y si entrenó antes.",
      },
      {
        lead: "Si le falta entrenamiento",
        body: "no le exijas el bloque completo: dale ejercicios para que muestre su fuerza y vaya entendiendo su cuerpo.",
      },
      { lead: "Al terminar", body: "preguntale cómo se sintió." },
    ],
  },
  celebrar: {
    context: "Hay algo para festejar.",
    bullets: [
      {
        lead: "Al llegar",
        body: "saludalo por su cumpleaños o su aniversario en El Templo.",
      },
      {
        lead: "Durante la clase",
        body: "que el grupo se entere: una mención o un aplauso al empezar.",
      },
      { lead: "Al terminar", body: "regalale Aura desde la lista." },
    ],
  },
  nuevo: {
    context: "Está en su primer mes en El Templo.",
    bullets: [
      {
        lead: "Al llegar",
        body: "saludalo por su nombre y preguntale cómo viene con las clases.",
      },
      {
        lead: "Durante la clase",
        body: "asegurate de que entienda la mecánica: qué bloque toca, qué formato es y qué versión del ejercicio le conviene.",
      },
      {
        lead: "Al terminar",
        body: 'recordale que en la app tiene la guía "Tu camino empieza acá" para seguir aprendiendo.',
      },
    ],
  },
  vuelve: {
    context: "Volvió después de una pausa.",
    bullets: [
      {
        lead: "Al llegar",
        body: "dale la bienvenida y preguntale por qué paró, sin reproche.",
      },
      {
        lead: "Durante la clase",
        body: "que arranque más suave: menos carga o una versión más simple del ejercicio.",
      },
      {
        lead: "Al terminar",
        body: "preguntale cómo se sintió y animalo a reservar la próxima.",
      },
    ],
  },
  molestia: {
    context: "Hoy no viene al 100 %.",
    bullets: [
      {
        lead: "Al llegar",
        body: "preguntale cómo está la zona o cómo se siente.",
      },
      {
        lead: "Durante la clase",
        body: "dale una versión que no cargue la zona, o bajale la intensidad si durmió mal o tiene poca energía.",
      },
      { lead: "Al terminar", body: "preguntale cómo terminó." },
    ],
  },
};

function validText(): AccionableText {
  return {
    context: "Contexto de prueba.",
    bullets: [
      { lead: "Uno", body: "primera." },
      { lead: "Dos", body: "segunda." },
      { lead: "Tres", body: "tercera." },
    ],
  };
}

describe("claves y títulos de los grupos (D-02)", () => {
  it("ACCIONABLE_GROUP_KEYS es el orden de D-02", () => {
    expect([...ACCIONABLE_GROUP_KEYS]).toEqual([
      "prueba",
      "celebrar",
      "nuevo",
      "vuelve",
      "molestia",
    ]);
  });

  it("ACCIONABLE_GROUP_TITLES tiene los 5 títulos del contrato", () => {
    expect(ACCIONABLE_GROUP_TITLES).toEqual({
      prueba: "Sesión de prueba",
      celebrar: "Para celebrar",
      nuevo: "Nuevo",
      vuelve: "Vuelve tras ausencia",
      molestia: "Molestia o mal día",
    });
  });

  it("isAccionableGroupKey acepta las 5 claves y rechaza el resto", () => {
    for (const k of ACCIONABLE_GROUP_KEYS) {
      expect(isAccionableGroupKey(k)).toBe(true);
    }
    expect(isAccionableGroupKey("resto")).toBe(false);
    expect(isAccionableGroupKey("")).toBe(false);
    expect(isAccionableGroupKey(1)).toBe(false);
    expect(isAccionableGroupKey(null)).toBe(false);
  });

  it("los límites son los del contrato", () => {
    expect(ACCIONABLE_TEXT_LIMITS).toEqual({
      context: 160,
      lead: 40,
      body: 280,
      bullets: 3,
    });
  });
});

describe("textos por defecto (D-11, D-12)", () => {
  it("con 'El Templo' dicen exactamente lo de D-11, grupo por grupo", () => {
    for (const k of ACCIONABLE_GROUP_KEYS) {
      const resolved = resolveGymName(DEFAULT_ACCIONABLE_TEXTS[k], "El Templo");
      expect(resolved.context, `${k} contexto`).toBe(D11[k].context);
      expect(resolved.bullets, `${k} viñetas`).toEqual(D11[k].bullets);
    }
  });

  it("todos tienen exactamente 3 viñetas", () => {
    for (const k of ACCIONABLE_GROUP_KEYS) {
      expect(DEFAULT_ACCIONABLE_TEXTS[k].bullets).toHaveLength(3);
    }
  });

  it("'El Templo' no está escrito en los textos: va como {gimnasio} en tres lugares (DP-10)", () => {
    const withPlaceholder: string[] = [];
    for (const k of ACCIONABLE_GROUP_KEYS) {
      const t = DEFAULT_ACCIONABLE_TEXTS[k];
      const all = [t.context, ...t.bullets.flatMap((b) => [b.lead, b.body])];
      for (const s of all) {
        expect(s).not.toContain("El Templo");
        if (s.includes(GYM_PLACEHOLDER)) withPlaceholder.push(s);
      }
    }
    expect(withPlaceholder).toEqual([
      "Es su primera vez en {gimnasio}.",
      "saludalo por su cumpleaños o su aniversario en {gimnasio}.",
      "Está en su primer mes en {gimnasio}.",
    ]);
  });

  it("D-12: la tercera viñeta de 'Nuevo' nombra la guía \"Tu camino empieza acá\" con comillas rectas", () => {
    expect(DEFAULT_ACCIONABLE_TEXTS.nuevo.bullets[2].body).toBe(
      'recordale que en la app tiene la guía "Tu camino empieza acá" para seguir aprendiendo.',
    );
  });

  it("D-20: la sesión de prueba dice que no se le exija el bloque completo", () => {
    expect(DEFAULT_ACCIONABLE_TEXTS.prueba.bullets[1].body).toContain(
      "no le exijas el bloque completo: dale ejercicios para que muestre su fuerza",
    );
  });

  it("molestia usa el espacio normal en '100 %'", () => {
    expect(DEFAULT_ACCIONABLE_TEXTS.molestia.context).toBe(
      "Hoy no viene al 100 %.",
    );
  });

  it("idempotencia: normalizar un original no le cambia nada (crudo y resuelto)", () => {
    for (const k of ACCIONABLE_GROUP_KEYS) {
      const raw = DEFAULT_ACCIONABLE_TEXTS[k];
      expect(normalizeAccionableText(raw), `${k} crudo`).toEqual(raw);
      const resolved = resolveGymName(raw, "El Templo");
      expect(normalizeAccionableText(resolved), `${k} resuelto`).toEqual(
        resolved,
      );
    }
  });
});

describe("resolveGymName", () => {
  it("con otro nombre, los tres textos dicen ese nombre y no queda ni 'El Templo' ni el marcador", () => {
    for (const k of ACCIONABLE_GROUP_KEYS) {
      const r = resolveGymName(DEFAULT_ACCIONABLE_TEXTS[k], "Gimnasio Kaia");
      const all = [r.context, ...r.bullets.flatMap((b) => [b.lead, b.body])];
      for (const s of all) {
        expect(s).not.toContain("El Templo");
        expect(s).not.toContain(GYM_PLACEHOLDER);
      }
    }
    expect(
      resolveGymName(DEFAULT_ACCIONABLE_TEXTS.prueba, "Gimnasio Kaia").context,
    ).toBe("Es su primera vez en Gimnasio Kaia.");
    expect(
      resolveGymName(DEFAULT_ACCIONABLE_TEXTS.celebrar, "Gimnasio Kaia")
        .bullets[0].body,
    ).toBe("saludalo por su cumpleaños o su aniversario en Gimnasio Kaia.");
    expect(
      resolveGymName(DEFAULT_ACCIONABLE_TEXTS.nuevo, "Gimnasio Kaia").context,
    ).toBe("Está en su primer mes en Gimnasio Kaia.");
  });

  it("nombre vacío o solo espacios usa 'el gimnasio'", () => {
    expect(GYM_NAME_FALLBACK).toBe("el gimnasio");
    expect(resolveGymName(DEFAULT_ACCIONABLE_TEXTS.prueba, "").context).toBe(
      "Es su primera vez en el gimnasio.",
    );
    expect(resolveGymName(DEFAULT_ACCIONABLE_TEXTS.prueba, "   ").context).toBe(
      "Es su primera vez en el gimnasio.",
    );
  });

  it("reemplaza TODAS las apariciones, también en el comienzo y en varias viñetas", () => {
    const t = validText();
    t.context = "{gimnasio} y {gimnasio}";
    t.bullets[0].lead = "En {gimnasio}";
    t.bullets[2].body = "{gimnasio}.";
    const r = resolveGymName(t, "Kaia");
    expect(r.context).toBe("Kaia y Kaia");
    expect(r.bullets[0].lead).toBe("En Kaia");
    expect(r.bullets[2].body).toBe("Kaia.");
  });

  it("no muta la entrada", () => {
    const before = JSON.stringify(DEFAULT_ACCIONABLE_TEXTS.prueba);
    resolveGymName(DEFAULT_ACCIONABLE_TEXTS.prueba, "Kaia");
    expect(JSON.stringify(DEFAULT_ACCIONABLE_TEXTS.prueba)).toBe(before);
  });
});

describe("normalizeAccionableText (T-222-01)", () => {
  it("acepta un texto válido y recorta los espacios", () => {
    const out = normalizeAccionableText({
      context: "  Hola  ",
      bullets: [
        { lead: " A ", body: " a. " },
        { lead: "B", body: "b." },
        { lead: "C", body: "c." },
      ],
    });
    expect(out).toEqual({
      context: "Hola",
      bullets: [
        { lead: "A", body: "a." },
        { lead: "B", body: "b." },
        { lead: "C", body: "c." },
      ],
    });
  });

  it("solo devuelve las propiedades del contrato", () => {
    const input = {
      ...validText(),
      extra: "x",
      bullets: validText().bullets.map((b) => ({ ...b, otro: 1 })),
    };
    expect(normalizeAccionableText(input)).toEqual(validText());
  });

  it("rechaza 2 y 4 viñetas", () => {
    const t = validText();
    expect(
      normalizeAccionableText({ ...t, bullets: t.bullets.slice(0, 2) }),
    ).toBeNull();
    expect(
      normalizeAccionableText({
        ...t,
        bullets: [...t.bullets, { lead: "Cuatro", body: "cuarta." }],
      }),
    ).toBeNull();
  });

  it("rechaza contexto vacío o solo espacios", () => {
    expect(normalizeAccionableText({ ...validText(), context: "" })).toBeNull();
    expect(
      normalizeAccionableText({ ...validText(), context: "   " }),
    ).toBeNull();
  });

  it("rechaza comienzo o resto vacíos", () => {
    for (const field of ["lead", "body"] as const) {
      for (const idx of [0, 1, 2]) {
        for (const empty of ["", "  "]) {
          const t = validText();
          t.bullets[idx][field] = empty;
          expect(
            normalizeAccionableText(t),
            `${field}[${idx}]="${empty}"`,
          ).toBeNull();
        }
      }
    }
  });

  it("rechaza contexto de 161, comienzo de 41 y resto de 281", () => {
    expect(
      normalizeAccionableText({ ...validText(), context: "a".repeat(161) }),
    ).toBeNull();
    const lead = validText();
    lead.bullets[1].lead = "a".repeat(41);
    expect(normalizeAccionableText(lead)).toBeNull();
    const body = validText();
    body.bullets[2].body = "a".repeat(281);
    expect(normalizeAccionableText(body)).toBeNull();
  });

  it("acepta exactamente los máximos (160, 40, 280)", () => {
    const t = validText();
    t.context = "a".repeat(160);
    t.bullets[0].lead = "b".repeat(40);
    t.bullets[0].body = "c".repeat(280);
    expect(normalizeAccionableText(t)).toEqual(t);
  });

  it("el largo se mide después de recortar", () => {
    const t = validText();
    t.context = ` ${"a".repeat(160)} `;
    expect(normalizeAccionableText(t)?.context).toBe("a".repeat(160));
  });

  it("rechaza campos que no son string", () => {
    expect(normalizeAccionableText({ ...validText(), context: 5 })).toBeNull();
    const t = validText();
    (t.bullets[0] as unknown as { lead: unknown }).lead = 7;
    expect(normalizeAccionableText(t)).toBeNull();
    const u = validText();
    (u.bullets[1] as unknown as { body: unknown }).body = null;
    expect(normalizeAccionableText(u)).toBeNull();
  });

  it("rechaza viñetas que no son objetos y bullets que no es array", () => {
    const t = validText();
    expect(
      normalizeAccionableText({ ...t, bullets: ["a", "b", "c"] }),
    ).toBeNull();
    expect(
      normalizeAccionableText({ ...t, bullets: { 0: 1, length: 3 } }),
    ).toBeNull();
    expect(
      normalizeAccionableText({ ...t, bullets: [null, null, null] }),
    ).toBeNull();
  });

  it("rechaza null, undefined, string, número y array", () => {
    expect(normalizeAccionableText(null)).toBeNull();
    expect(normalizeAccionableText(undefined)).toBeNull();
    expect(normalizeAccionableText("texto")).toBeNull();
    expect(normalizeAccionableText(42)).toBeNull();
    expect(normalizeAccionableText([])).toBeNull();
  });
});

describe("normalizeRestTitle (título del bloque sin grupo, 2026-12-07)", () => {
  it("el original es 'Sin novedades' y es válido", () => {
    expect(DEFAULT_REST_TITLE).toBe("Sin novedades");
    expect(normalizeRestTitle(DEFAULT_REST_TITLE)).toBe(DEFAULT_REST_TITLE);
  });

  it("recorta los bordes y junta los espacios de adentro", () => {
    expect(normalizeRestTitle("  Como \n  siempre\t")).toBe("Como siempre");
  });

  it("vacío, solo espacios, no texto o más largo que el máximo → null", () => {
    expect(normalizeRestTitle("")).toBeNull();
    expect(normalizeRestTitle("   ")).toBeNull();
    expect(normalizeRestTitle(null)).toBeNull();
    expect(normalizeRestTitle(12)).toBeNull();
    expect(
      normalizeRestTitle("x".repeat(REST_TITLE_MAX_LENGTH + 1)),
    ).toBeNull();
  });

  it("justo el máximo pasa, también con espacios de más en los bordes", () => {
    const justo = "x".repeat(REST_TITLE_MAX_LENGTH);
    expect(normalizeRestTitle(`  ${justo}  `)).toBe(justo);
  });
});
