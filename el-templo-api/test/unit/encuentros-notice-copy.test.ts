/**
 * Unit tests de los textos de los avisos de encuentros (fase 219, plan 02, D-21).
 *
 * Los textos salen del UI-SPEC ("Avisos push y de la bandeja"). Nunca dicen
 * "evento" ni "ranking" (D-25).
 */

import { describe, it, expect } from "vitest";
import { ENCUENTRO_NOTICE_COPY } from "../../src/modules/notifications/types";

const title = "Fiesta de fin de año";
const place = "Salón Arenas";
const dateLong = "sábado 19 de diciembre";

describe("ENCUENTRO_NOTICE_COPY.published", () => {
  it("arma el aviso de una sola fecha con la primera letra en mayúscula", () => {
    expect(
      ENCUENTRO_NOTICE_COPY.published({
        title,
        dateLong,
        time: "21:00",
        place,
      }),
    ).toEqual({
      title: "Nuevo encuentro: Fiesta de fin de año",
      body: "Sábado 19 de diciembre, 21:00 · Salón Arenas. Sumate a la lista.",
    });
  });
});

describe("ENCUENTRO_NOTICE_COPY.publishedGroup", () => {
  it("arma el aviso de un grupo con la cantidad y la primera fecha", () => {
    expect(
      ENCUENTRO_NOTICE_COPY.publishedGroup({
        title,
        count: 3,
        firstDateLong: "sábado 5 de diciembre",
        place,
      }),
    ).toEqual({
      title: "Nuevo encuentro: Fiesta de fin de año",
      body: "3 fechas desde el sábado 5 de diciembre · Salón Arenas. Anotate en las que puedas.",
    });
  });
});

describe("ENCUENTRO_NOTICE_COPY.reminder", () => {
  it("con hora de llegada la suma al final", () => {
    expect(
      ENCUENTRO_NOTICE_COPY.reminder({
        title,
        time: "21:00",
        place,
        arrival: "20:45",
      }),
    ).toEqual({
      title: "Mañana: Fiesta de fin de año",
      body: "21:00 en Salón Arenas. Llegá a las 20:45.",
    });
  });

  it("sin hora de llegada el cuerpo termina en el lugar", () => {
    expect(
      ENCUENTRO_NOTICE_COPY.reminder({
        title,
        time: "21:00",
        place,
        arrival: null,
      }).body,
    ).toBe("21:00 en Salón Arenas.");
  });
});

describe("ENCUENTRO_NOTICE_COPY.change", () => {
  const base = {
    title,
    place: "Playa Varese",
    time: "21:30",
    dateLong: "sábado 26 de diciembre",
  };

  it("cambio de lugar", () => {
    expect(
      ENCUENTRO_NOTICE_COPY.change({ ...base, fields: ["lugar"] }),
    ).toEqual({
      title: "Cambió el lugar: Fiesta de fin de año",
      body: "Ahora es en Playa Varese.",
    });
  });

  it("cambio de hora", () => {
    expect(ENCUENTRO_NOTICE_COPY.change({ ...base, fields: ["hora"] })).toEqual(
      {
        title: "Cambió la hora: Fiesta de fin de año",
        body: "Ahora empieza a las 21:30.",
      },
    );
  });

  it("cambio de fecha", () => {
    expect(
      ENCUENTRO_NOTICE_COPY.change({ ...base, fields: ["fecha"] }),
    ).toEqual({
      title: "Cambió la fecha: Fiesta de fin de año",
      body: "Ahora es el sábado 26 de diciembre.",
    });
  });

  it("dos o más cambios van juntos", () => {
    expect(
      ENCUENTRO_NOTICE_COPY.change({ ...base, fields: ["hora", "lugar"] }),
    ).toEqual({
      title: "Cambiaron los datos: Fiesta de fin de año",
      body: "Revisá la fecha, la hora y el lugar.",
    });
  });
});

describe("ENCUENTRO_NOTICE_COPY.cancelled", () => {
  it("avisa la fecha que no se hace", () => {
    expect(ENCUENTRO_NOTICE_COPY.cancelled({ title, dateLong })).toEqual({
      title: "Se canceló: Fiesta de fin de año",
      body: "El encuentro del sábado 19 de diciembre no se hace.",
    });
  });
});

describe("ENCUENTRO_NOTICE_COPY.lastCall", () => {
  it("cuenta cuántos van", () => {
    expect(
      ENCUENTRO_NOTICE_COPY.lastCall({
        title,
        weekdayDay: "sábado 19",
        going: 12,
      }),
    ).toEqual({
      title: "Fiesta de fin de año, el sábado 19",
      body: "Ya hay 12 en lista. ¿Te sumás?",
    });
  });

  it("sin anotados dice que todavía hay lugar", () => {
    expect(
      ENCUENTRO_NOTICE_COPY.lastCall({
        title,
        weekdayDay: "sábado 19",
        going: 0,
      }).body,
    ).toBe("Todavía hay lugar. ¿Te sumás?");
  });
});

describe("ENCUENTRO_NOTICE_COPY.promoted", () => {
  it("avisa que se liberó un lugar", () => {
    expect(
      ENCUENTRO_NOTICE_COPY.promoted({ title, weekdayDay: "sábado 19" }),
    ).toEqual({
      title: "¡Conseguiste lugar!",
      body: "Se liberó un lugar en Fiesta de fin de año del sábado 19. Ya tenés tu lugar.",
    });
  });
});

describe("vocabulario (D-25)", () => {
  it("ningún aviso dice 'evento' ni 'ranking'", () => {
    const all = [
      ENCUENTRO_NOTICE_COPY.published({
        title,
        dateLong,
        time: "21:00",
        place,
      }),
      ENCUENTRO_NOTICE_COPY.publishedGroup({
        title,
        count: 2,
        firstDateLong: dateLong,
        place,
      }),
      ENCUENTRO_NOTICE_COPY.reminder({
        title,
        time: "21:00",
        place,
        arrival: null,
      }),
      ENCUENTRO_NOTICE_COPY.change({
        title,
        fields: ["fecha"],
        place,
        time: "21:00",
        dateLong,
      }),
      ENCUENTRO_NOTICE_COPY.cancelled({ title, dateLong }),
      ENCUENTRO_NOTICE_COPY.lastCall({
        title,
        weekdayDay: "sábado 19",
        going: 3,
      }),
      ENCUENTRO_NOTICE_COPY.promoted({ title, weekdayDay: "sábado 19" }),
    ];
    for (const n of all) {
      expect(`${n.title} ${n.body}`).not.toMatch(/evento|ranking/i);
    }
  });
});
