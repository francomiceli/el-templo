// Fase 193 Plan 01 (COM-01) — test unitario de `destinations.ts`. Sin DB: es
// un módulo puro (tipos + validación + resolución).
import { describe, it, expect } from "vitest";
import {
  APP_SECTIONS,
  CONTACT_SALES_ROUTE,
  FALLBACK_ROUTE,
  DEFAULT_WHATSAPP_TEXT,
  WHATSAPP_TEXT_MAX_LENGTH,
  isAppSectionKey,
  appSectionForRoute,
  resolveDestinationRoute,
  fallbackRouteFor,
  appPayloadRouteFor,
  validateWhatsAppText,
  validateDestination,
  type Destination,
} from "../../src/modules/communications/destinations";

describe("communications/destinations", () => {
  // 2026-10-22 (Fase 201 D-11): 9 -> 10 con el destino `conquer`.
  // 2026-11-11 (Fase 213 D-12): 10 -> 11 con el destino `estirar`.
  // 2026-12-13: 11 -> 19 con los destinos que faltaban en el selector del admin.
  it("APP_SECTIONS tiene exactamente 19 entradas", () => {
    expect(APP_SECTIONS).toHaveLength(19);
  });

  it("no hay dos secciones con la misma key", () => {
    const keys = APP_SECTIONS.map((section) => section.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  describe("destinos nuevos del 2026-12-13 (Tu 2026, Ágora, Oráculo…)", () => {
    // key, ruta de la sección, ruta que viaja para un build que no la conoce.
    const NUEVOS: Array<[string, string, string]> = [
      ["mi_2026", "/mi-2026", "/mi-templo"],
      ["mis_hazanas", "/mis-hazanas", "/mi-templo"],
      ["agora", "/agora", "/mi-templo"],
      ["olimpo", "/agora/olimpo", "/mi-templo"],
      ["encuentros", "/agora/encuentros", "/mi-templo"],
      ["oraculo", "/training/guia/inicio", "/mi-templo"],
      // Entrenar y Perfil existen en todos los builds: viaja su propia ruta.
      ["entrenar", "/training", "/training"],
      ["perfil", "/profile", "/profile"],
    ];

    it.each(NUEVOS)(
      "%s es una key válida y resuelve %s",
      (key, route) => {
        const destination = {
          type: "app_section",
          section: key,
          whatsappText: null,
        } as Destination;
        expect(isAppSectionKey(key)).toBe(true);
        expect(resolveDestinationRoute(destination)).toBe(route);
        expect(validateDestination(destination)).toEqual({
          ok: true,
          value: destination,
        });
      },
    );

    it.each(NUEVOS)(
      "%s: a un build que no la conoce le viaja la ruta segura (push y avisos)",
      (key, _route, legacy) => {
        const destination = {
          type: "app_section",
          section: key,
          whatsappText: null,
        } as Destination;
        expect(fallbackRouteFor(destination)).toBe(legacy);
        expect(appPayloadRouteFor(destination)).toBe(legacy);
      },
    );

    it("«Tu 2026» tiene ese rótulo en el selector", () => {
      const section = APP_SECTIONS.find((s) => s.key === "mi_2026");
      expect(section?.label).toBe("Tu 2026");
    });

    it("toda legacyRoute es la ruta de una sección anterior al 2026-12-13 (existe en los builds viejos)", () => {
      const viejas = new Set(
        APP_SECTIONS.filter((s) => s.legacyRoute === undefined).map(
          (s) => s.route,
        ),
      );
      for (const section of APP_SECTIONS) {
        if (section.legacyRoute === undefined) continue;
        expect(viejas.has(section.legacyRoute)).toBe(true);
      }
    });
  });

  describe("fallbackRouteFor y appPayloadRouteFor", () => {
    it("las secciones sin legacyRoute siguen viajando con su propia ruta", () => {
      for (const section of APP_SECTIONS) {
        if (section.legacyRoute !== undefined) continue;
        const destination: Destination = {
          type: "app_section",
          section: section.key,
          whatsappText: null,
        };
        expect(fallbackRouteFor(destination)).toBe(section.route);
        expect(appPayloadRouteFor(destination)).toBe(section.route);
      }
    });

    it("WhatsApp: la push lleva /mi-templo de respaldo y el aviso lleva /contacto-ventas", () => {
      const destination: Destination = {
        type: "whatsapp_sales",
        section: null,
        whatsappText: null,
      };
      expect(fallbackRouteFor(destination)).toBe(FALLBACK_ROUTE);
      expect(appPayloadRouteFor(destination)).toBe(CONTACT_SALES_ROUTE);
    });

    it("una key desconocida cae en /mi-templo en las dos (nunca lanza)", () => {
      const destination = {
        type: "app_section",
        section: "no-existe",
        whatsappText: null,
      } as unknown as Destination;
      expect(fallbackRouteFor(destination)).toBe(FALLBACK_ROUTE);
      expect(appPayloadRouteFor(destination)).toBe(FALLBACK_ROUTE);
      const sinSeccion: Destination = {
        type: "app_section",
        section: null,
        whatsappText: null,
      };
      expect(fallbackRouteFor(sinSeccion)).toBe(FALLBACK_ROUTE);
      expect(appPayloadRouteFor(sinSeccion)).toBe(FALLBACK_ROUTE);
    });
  });

  it("el destino estirar lleva al player de estiramiento y es una key válida", () => {
    const destination: Destination = {
      type: "app_section",
      section: "estirar",
      whatsappText: null,
    };
    expect(isAppSectionKey("estirar")).toBe(true);
    expect(resolveDestinationRoute(destination)).toBe(
      "/training/estirar?from=push",
    );
    expect(fallbackRouteFor(destination)).toBe("/training/estirar?from=push");
    expect(validateDestination(destination)).toEqual({
      ok: true,
      value: destination,
    });
  });

  it("el destino conquer lleva a Entrenar ▸ Conquer y es una key válida", () => {
    const destination: Destination = {
      type: "app_section",
      section: "conquer",
      whatsappText: null,
    };
    expect(isAppSectionKey("conquer")).toBe(true);
    expect(resolveDestinationRoute(destination)).toBe("/training?tab=conquer");
    expect(fallbackRouteFor(destination)).toBe("/training?tab=conquer");
    expect(validateDestination(destination)).toEqual({
      ok: true,
      value: destination,
    });
  });

  it("cada key de app_section resuelve su ruta curada", () => {
    for (const section of APP_SECTIONS) {
      const destination: Destination = {
        type: "app_section",
        section: section.key,
        whatsappText: null,
      };
      expect(resolveDestinationRoute(destination)).toBe(section.route);
    }
  });

  it("whatsapp_sales resuelve /contacto-ventas y su fallback es /mi-templo", () => {
    const destination: Destination = {
      type: "whatsapp_sales",
      section: null,
      whatsappText: null,
    };
    expect(resolveDestinationRoute(destination)).toBe(CONTACT_SALES_ROUTE);
    expect(fallbackRouteFor(destination)).toBe(FALLBACK_ROUTE);
  });

  it("fallbackRouteFor de un app_section es su propia ruta (no /mi-templo)", () => {
    const destination: Destination = {
      type: "app_section",
      section: "reservas",
      whatsappText: null,
    };
    expect(fallbackRouteFor(destination)).toBe("/reservas");
  });

  it("una key desconocida cae en /mi-templo (fail-closed, nunca lanza)", () => {
    const destination = {
      type: "app_section",
      section: "no-existe",
      whatsappText: null,
    } as unknown as Destination;
    expect(() => resolveDestinationRoute(destination)).not.toThrow();
    expect(resolveDestinationRoute(destination)).toBe(FALLBACK_ROUTE);
  });

  it("isAppSectionKey distingue keys válidas de inválidas", () => {
    expect(isAppSectionKey("mi_templo")).toBe(true);
    expect(isAppSectionKey("no-existe")).toBe(false);
    expect(isAppSectionKey(42)).toBe(false);
    expect(isAppSectionKey(null)).toBe(false);
  });

  describe("appSectionForRoute (fix destino NULL, 2026-09-24)", () => {
    it("mapea las 4 rutas conocidas a su sección curada", () => {
      expect(appSectionForRoute("/mi-templo")).toBe("mi_templo");
      expect(appSectionForRoute("/reservas")).toBe("reservas");
      expect(appSectionForRoute("/mis-referidos")).toBe("referidos");
      expect(appSectionForRoute("/mi-camino")).toBe("programas");
    });

    it("la ruta de Planes (plan_loaded) mapea a mi_plan, no al fallback", () => {
      expect(appSectionForRoute("/planes")).toBe("mi_plan");
    });

    it("la ruta de Conquer mapea a conquer", () => {
      expect(appSectionForRoute("/training?tab=conquer")).toBe("conquer");
    });

    it("la ruta del estiramiento mapea a estirar", () => {
      expect(appSectionForRoute("/training/estirar?from=push")).toBe("estirar");
    });

    it("cualquier otra ruta (o desconocida) cae a mi_templo", () => {
      expect(appSectionForRoute("/no-existe")).toBe("mi_templo");
      expect(appSectionForRoute("")).toBe("mi_templo");
    });

    it("el resultado siempre es una AppSectionKey válida (nunca rompe validateDestination)", () => {
      for (const route of ["/mi-templo", "/reservas", "/mis-referidos", "/mi-camino", "/otra"]) {
        expect(isAppSectionKey(appSectionForRoute(route))).toBe(true);
      }
    });
  });

  describe("validateWhatsAppText", () => {
    it("rechaza texto con https://", () => {
      const result = validateWhatsAppText("Mirá esto: https://evil.example");
      expect(result.ok).toBe(false);
    });

    it("rechaza texto con http://", () => {
      const result = validateWhatsAppText("Mirá esto: http://evil.example");
      expect(result.ok).toBe(false);
    });

    it("rechaza texto con wa.me", () => {
      const result = validateWhatsAppText("Escribinos a wa.me/123456");
      expect(result.ok).toBe(false);
    });

    it("rechaza texto vacío", () => {
      const result = validateWhatsAppText("   ");
      expect(result.ok).toBe(false);
    });

    it("rechaza texto de 301 caracteres", () => {
      const text = "a".repeat(WHATSAPP_TEXT_MAX_LENGTH + 1);
      const result = validateWhatsAppText(text);
      expect(result.ok).toBe(false);
    });

    it("acepta texto de exactamente 300 caracteres", () => {
      const text = "a".repeat(WHATSAPP_TEXT_MAX_LENGTH);
      const result = validateWhatsAppText(text);
      expect(result.ok).toBe(true);
    });

    it("rechaza más de 3 saltos de línea", () => {
      const result = validateWhatsAppText("a\nb\nc\nd\ne");
      expect(result.ok).toBe(false);
    });

    it("acepta hasta 3 saltos de línea", () => {
      const result = validateWhatsAppText("a\nb\nc\nd");
      expect(result.ok).toBe(true);
    });

    it("acepta el texto por defecto global", () => {
      const result = validateWhatsAppText(DEFAULT_WHATSAPP_TEXT);
      expect(result.ok).toBe(true);
    });
  });

  describe("validateDestination", () => {
    it("rechaza { type: 'app_section', section: 'no-existe' }", () => {
      const result = validateDestination({
        type: "app_section",
        section: "no-existe",
      });
      expect(result.ok).toBe(false);
    });

    it("rechaza { type: 'app_section', section: 'reservas', whatsappText: 'x' }", () => {
      const result = validateDestination({
        type: "app_section",
        section: "reservas",
        whatsappText: "x",
      });
      expect(result.ok).toBe(false);
    });

    it("acepta un app_section válido sin whatsappText", () => {
      const result = validateDestination({
        type: "app_section",
        section: "mi_templo",
        whatsappText: null,
      });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toEqual({
          type: "app_section",
          section: "mi_templo",
          whatsappText: null,
        });
      }
    });

    it("acepta whatsapp_sales sin texto propio (usa el default)", () => {
      const result = validateDestination({
        type: "whatsapp_sales",
        section: null,
        whatsappText: null,
      });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.whatsappText).toBeNull();
      }
    });

    it("acepta whatsapp_sales con texto propio válido", () => {
      const result = validateDestination({
        type: "whatsapp_sales",
        section: null,
        whatsappText: "Hola, quiero info",
      });
      expect(result.ok).toBe(true);
    });

    it("rechaza whatsapp_sales con section no nula", () => {
      const result = validateDestination({
        type: "whatsapp_sales",
        section: "mi_templo",
        whatsappText: null,
      });
      expect(result.ok).toBe(false);
    });

    it("rechaza whatsapp_sales con texto inválido (link)", () => {
      const result = validateDestination({
        type: "whatsapp_sales",
        section: null,
        whatsappText: "mirá https://evil.example",
      });
      expect(result.ok).toBe(false);
    });

    it("rechaza un tipo desconocido", () => {
      const result = validateDestination({ type: "carta_documento" });
      expect(result.ok).toBe(false);
    });

    it("rechaza input que no es un objeto", () => {
      expect(validateDestination(null).ok).toBe(false);
      expect(validateDestination("string").ok).toBe(false);
      expect(validateDestination(42).ok).toBe(false);
    });
  });
});
