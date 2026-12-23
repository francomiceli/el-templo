{
  const $ = (s, r = document) => r.querySelector(s);
  const I = {
    baja: "M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z",
    x: "M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
    cam: "M12 8.8a3.2 3.2 0 100 6.4 3.2 3.2 0 000-6.4zM9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z",
    gal: "M22 16V4c0-1.1-.9-2-2-2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2zm-11-4l2.03 2.71L16 11l4 5H8l3-4zM2 6v14c0 1.1.9 2 2 2h14v-2H4V6H2z",
    vid: "M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z",
    sh: "M16 5l-1.42 1.42-1.59-1.59V16h-1.98V4.83L9.42 6.42 8 5l4-4 4 4zm4 5v11c0 1.1-.9 2-2 2H6c-1.11 0-2-.9-2-2V10c0-1.11.89-2 2-2h3v2H6v11h12V10h-3V8h3c1.1 0 2 .89 2 2z",
    cp: "M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z",
    ok: "M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
    play: "M8 5v14l11-7z",
    ojo: "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z",
    no: "M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.74 2.74C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84L19.73 22 21 20.73 3.27 3 2 4.27z",
    sw: "M12 6v3l4-4-4-4v3c-4.42 0-8 3.58-8 8 0 1.57.46 3.03 1.24 4.26L6.7 14.8c-.45-.83-.7-1.79-.7-2.8 0-3.31 2.69-6 6-6zm6.76 1.74L17.3 9.2c.44.84.7 1.79.7 2.8 0 3.31-2.69 6-6 6v-3l-4 4 4 4v-3c4.42 0 8-3.58 8-8 0-1.57-.46-3.03-1.24-4.26z",
  };
  const ic = (n) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
  const R = [
    ["anillas", "Anillas"],
    ["barra", "Barra"],
    ["templo", "Templo"],
  ];
  const tel = $("#tel");
  let S = null,
    log = [],
    t0 = 0,
    timer = 0;
  const nueva = (dir, haz) => ({
    dir,
    haz,
    rel: "anillas",
    on: "anillas",
    own: null,
    code: true,
    panel: null,
    pct: null,
    err: null,
    menu: false,
    done: false,
    cop: false,
  });
  const b = (a, html, cls = "", label = "") =>
    `<button type="button" data-a="${a}" class="${cls}"${label ? ` aria-label="${label}"` : ""}>${html}</button>`;
  const esMia = () => S.on === "mia" && S.own;
  const media = (o) =>
    o.t === "video"
      ? `<video src="${o.src}#t=0.1" muted playsinline preload="auto"></video>`
      : `<img src="${o.src}" alt="">`;
  const pieza = (on) => {
    const c = S.code ? "con" : "sin";
    return on === "mia"
      ? `<div class="pz" data-p="mia">${media(S.own)}<img src="assets/${S.haz ? "hazana-" : ""}sticker-${c}.webp" alt="Tu semana, con tu ${S.own.t === "video" ? "video" : "foto"}">${S.own.t === "video" ? `<span class="dur">${ic("play")}${S.own.dur}</span>` : ""}</div>`
      : `<div class="pz" data-p="${on}"><img src="assets/${S.haz ? "hazana" : "semana"}-${on}-${c}.webp" alt="Tu pieza, fondo ${on}"></div>`;
  };
  const camara = () =>
    S.panel === "cam"
      ? `<div class="velo" data-a="cerrarpanel"></div><div class="pop cam">${b("foto", ic("cam") + "Sacar una foto")}${b("grabar", ic("vid") + "<span>Grabar un video<br><small>Hasta 30 segundos</small></span>")}</div>`
      : "";
  const avisos = () =>
    S.pct !== null
      ? `<div class="card" role="status"><p>Armando tu video. No cierres la app.</p><div class="dos">${b("cancelar", "Cancelar")}</div></div>`
      : S.err === "red"
        ? `<div class="card" role="alert"><p>No pudimos preparar tu pieza. Revisá tu conexión y probá de nuevo.</p><div class="dos">${b("reint", "Reintentar", "si")}</div></div>`
        : S.err
          ? `<div class="card" role="alert"><p>No pudimos armar tu video. Probá de nuevo o elegí una foto.</p><div class="dos">${b("compartir", "Reintentar", "si")}${b("galeria", "Elegir otro")}</div></div>`
          : "";
  const pie = (
    antes = "",
    junto = "",
  ) => `<div class="foot">${S.flash ? `<div class="flash" role="status">${S.flash}</div>` : ""}${antes}${S.dir === "A" ? '<div class="junta">' : ""}<div class="cinta"><i aria-hidden="true">@</i><div>Etiquetá o mencioná a<b>@eltemplomdp</b><small>y compartimos tu historia</small></div>${b("copiar", ic(S.cop ? "ok" : "cp") + (S.dir === "A" ? "" : S.cop ? "Copiado" : "Copiar"), S.cop ? "ya" : "", "Copiar la cuenta @eltemplomdp")}</div>${S.dir === "A" ? b("sticker", ic("baja") + "Sticker", "stk", "Descargar el sticker") + "</div>" : ""}
<div class="fila">${junto}<button type="button" class="go" data-a="compartir">${S.pct !== null ? `<u style="width:${S.pct}%"></u><span>Armando… ${S.pct}%</span>` : `<span>${ic("sh")}Compartir</span>`}</button>${S.pct === null ? `<span class="aura">${S.done ? "✓ sumado" : "✦ +2"}</span>` : ""}</div></div>`;
  const X = () => b("salir", ic("x"), "x", "Cerrar");
  const menu = () =>
    S.menu
      ? `<div class="menu"><div><p>Menú del teléfono (simulado)</p><section>${["Historia", "Mensaje", "Estado", "Más"].map((n) => b("mando", ic("sh") + n)).join("")}</section>${b("nomando", "Cancelar", "no")}</div></div>`
      : "";
  const V = {
    A() {
      const ps = [...(S.own ? ["mia"] : []), ...R.map((r) => r[0])];
      const nom =
        S.on === "mia"
          ? S.own.t === "video"
            ? "Tu video"
            : "Tu foto"
          : R.find((r) => r[0] === S.on)[1];
      const quieto = S.pct !== null || S.err;
      return `<div class="fondo" style="background-image:url(${S.own && S.on === "mia" && S.own.t === "photo" ? S.own.src : `assets/semana-${S.rel}-sin.webp`})"></div>
  <div class="stage"><div class="riel" tabindex="0" aria-label="Fondos: deslizá para cambiar">${ps.map(pieza).join("")}</div>
  ${X()}${quieto ? "" : esMia() ? b("galeria", ic("sw") + "Cambiar", "camb") : `<div class="pill">${b("galeria", `<b>${ic("gal")}</b>Poné tu foto <br>o video`, "g")}${b("cam", ic("cam"), "c", "Abrir la cámara")}</div>`}
  ${camara()}${S.panel === "code" ? `<div class="velo" data-a="cerrarpanel"></div><div class="pop" style="left:50%;bottom:17%;transform:translateX(-50%)">${b("code", ic(S.code ? "no" : "ojo") + (S.code ? "Ocultar mi código" : "Mostrar mi código"))}</div>` : ""}${avisos()}</div>
  ${pie(`<div class="guia">${ps.map((p) => `<s class="${p === S.on ? "on" : ""}"></s>`).join("")}<em>${nom} · deslizá para cambiar</em></div>`)}`;
    },
    B() {
      const hoja =
        S.panel === "hoja"
          ? `<div class="velo" style="background:#0007" data-a="cerrarpanel"></div><div class="hoja" role="dialog" aria-label="Qué va detrás"><header><h2>${S.haz ? "Elegí el fondo" : "¿Qué va detrás de tus datos?"}</h2>${b("cerrarpanel", ic("x"), "", "Cerrar")}</header>
  ${S.haz ? "" : `<div class="tres">${b("galeria", ic("gal") + "Galería <small>Foto o video</small>")}${b("foto", ic("cam") + "Sacar foto")}${b("grabar", ic("vid") + "Grabar <small>Hasta 30 s</small>")}</div><h3>O un fondo de El Templo</h3>`}
  <div class="tres">${R.map(([k, n]) => b("r-" + k, `<img src="assets/semana-${k}-sin.webp" alt="">${n}`, "r" + (S.on === k ? " on" : ""))).join("")}</div>${b("code", "Mostrar mi código<i></i>", "sw" + (S.code ? " on" : ""))}</div>`
          : "";
      return `<div class="stage">${pieza(S.on)}${X()}${avisos()}</div>${pie("", S.pct !== null ? "" : b("hoja", ic(esMia() ? "sw" : S.haz ? "gal" : "cam") + (esMia() ? "Cambiar" : S.haz ? "Fondo" : "<span>Foto o video <small>o un fondo</small></span>"), "B-abrir"))}${hoja}`;
    },
    C() {
      const mia = esMia();
      const tira = `<div class="tira">${S.haz ? "" : b("cam", `<b>${ic("cam")}</b>Cámara`) + b("galeria", `<b>${mia ? media(S.own) : ic("gal")}</b>${mia ? (S.own.t === "video" ? "Tu video" : "Tu foto") : "Galería"}`, mia ? "on" : "")}${R.map(([k, n]) => b("r-" + k, `<b><img src="assets/semana-${k}-sin.webp" alt=""></b>${n}`, S.on === k ? "on" : "")).join("")}</div>`;
      return `<div class="stage">${pieza(S.on)}${X()}${b("code", ic(S.code ? "ojo" : "no") + "Código", "camb", S.code ? "Ocultar mi código" : "Mostrar mi código")}${camara()}${avisos()}</div>${pie(tira)}`;
    },
  };
  let mudo = false;
  function pinta() {
    tel.className =
      S.dir +
      (S.err === "red" ? " red" : "") +
      (S.dir === "A" && !esMia() ? " vacia" : "") +
      (S.haz ? " haz" : "") +
      (S.vista ? "" : " entra") +
      (S.recien ? " lista" : "");
    S.vista = true;
    S.recien = false;
    tel.innerHTML = V[S.dir]() + menu();
    const riel = $(".riel", tel);
    if (!riel) return;
    const ps = [...riel.children],
      ir = () => {
        const p = ps.find((e) => e.dataset.p === S.on);
        riel.scrollLeft = p.offsetLeft - (riel.clientWidth - p.offsetWidth) / 2;
      };
    mudo = true;
    ir();
    requestAnimationFrame(() => {
      ir();
      setTimeout(() => (mudo = false), 120);
    });
    let q = 0;
    riel.addEventListener("scroll", () => {
      if (mudo) return;
      clearTimeout(q);
      q = setTimeout(() => {
        const c = riel.scrollLeft + riel.clientWidth / 2,
          p = ps.reduce((m, e) =>
            Math.abs(e.offsetLeft + e.offsetWidth / 2 - c) <
            Math.abs(m.offsetLeft + m.offsetWidth / 2 - c)
              ? e
              : m,
          );
        if (p.dataset.p !== S.on) {
          log.push("deslizó");
          poner(p.dataset.p);
        }
      }, 130);
    });
    let x0 = 0;
    riel.addEventListener("pointerdown", (e) => (x0 = e.clientX));
    riel.addEventListener("click", (e) => {
      const p = e.target.closest(".pz");
      if (!p || Math.abs(e.clientX - x0) > 8) return;
      const r = p.getBoundingClientRect();
      if (p.dataset.p === S.on && e.clientY > r.bottom - r.height * 0.17) {
        log.push("código");
        S.panel = "code";
        pinta();
      }
    });
    riel.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      const n = ps[ps.findIndex((p) => p.dataset.p === S.on) + d];
      if (d && n) {
        e.preventDefault();
        poner(n.dataset.p);
      }
    });
  }
  function poner(k) {
    S.on = k;
    if (k !== "mia") S.rel = k;
    S.err = null;
    pinta();
  }
  function flash(t) {
    S.flash = t;
    pinta();
    const s = S;
    setTimeout(() => {
      if (S === s) {
        S.flash = "";
        pinta();
      }
    }, 2200);
  }
  function armar(falla) {
    let p = 0;
    S.pct = 0;
    pinta();
    clearInterval(timer);
    timer = setInterval(() => {
      p += 5;
      S.pct = p;
      if (falla && p > 40) {
        clearInterval(timer);
        S.pct = null;
        S.err = "video";
        return pinta();
      }
      if (p >= 100) {
        clearInterval(timer);
        S.pct = null;
        S.menu = true;
        return pinta();
      }
      $(".go u", tel).style.width = p + "%";
      $(".go span", tel).textContent = `Armando… ${p}%`;
    }, 180);
  }
  const archivo = (id) => {
    const i = $("#" + id);
    i.value = "";
    i.click();
  };
  const H = {
    salir() {
      clearInterval(timer);
      location.hash = "inicio";
    },
    galeria() {
      archivo("f-gal");
    },
    foto() {
      archivo("f-foto");
    },
    grabar() {
      archivo("f-video");
    },
    cam() {
      S.panel = S.panel === "cam" ? null : "cam";
      pinta();
    },
    hoja() {
      S.panel = "hoja";
      pinta();
    },
    cerrarpanel() {
      S.panel = null;
      pinta();
    },
    code() {
      S.code = !S.code;
      if (S.panel === "code") S.panel = null;
      if (S.dir === "B") pinta();
      else flash(S.code ? "Tu código se ve" : "Tu código no se ve");
    },
    sticker() {
      const h = document.createElement("div");
      h.className = "hojastk";
      h.setAttribute("role", "dialog");
      h.setAttribute("aria-label", "Tu sticker");
      h.innerHTML = `<div><b>Tu sticker</b><img src="assets/suelto-${S.haz ? "hazana" : "semana"}-${S.code ? "con" : "sin"}.png" alt="Tu sticker"><p>Mantené apretada la imagen para guardarla. En la app se guarda sola con un toque.</p><button type="button">Listo</button></div>`;
      h.addEventListener("click", (e) => {
        e.stopPropagation();
        if (e.target === h || e.target.tagName === "BUTTON") h.remove();
      });
      addEventListener("hashchange", () => h.remove(), { once: true });
      document.body.append(h);
      h.querySelector("button").focus();
    },
    copiar() {
      S.cop = true;
      navigator.clipboard?.writeText("@eltemplomdp").catch(() => {});
      flash("✓ @eltemplomdp copiado");
    },
    compartir() {
      if (S.pct !== null || S.err === "red") return;
      S.err = null;
      S.panel = null;
      if (esMia() && S.own.t === "video") armar(false);
      else {
        S.menu = true;
        pinta();
      }
    },
    cancelar() {
      clearInterval(timer);
      S.pct = null;
      pinta();
    },
    reint() {
      S.err = null;
      pinta();
    },
    nomando() {
      S.menu = false;
      pinta();
    },
    mando() {
      S.menu = false;
      S.done = true;
      fin();
      flash("Pieza enviada (simulado)");
    },
  };
  tel.addEventListener("click", (e) => {
    const n = e.target.closest("[data-a]");
    if (!n || n.getAttribute("aria-disabled")) return;
    const a = n.dataset.a;
    if (n.tagName === "BUTTON" && !S.menu)
      log.push(
        (n.getAttribute("aria-label") || n.textContent)
          .trim()
          .replace(/\s+/g, " "),
      );
    if (S.pct !== null && !["cancelar", "salir", "copiar"].includes(a)) return;
    if (a.startsWith("r-")) {
      S.panel = null;
      poner(a.slice(2));
    } else H[a]();
  });
  for (const id of ["f-gal", "f-foto", "f-video"])
    $("#" + id).addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (!f || !S) return;
      const src = URL.createObjectURL(f),
        t = f.type.startsWith("video") ? "video" : "photo";
      let dur = "";
      if (t === "video") {
        const v = document.createElement("video");
        v.preload = "metadata";
        v.src = src;
        await new Promise((r) => {
          v.onloadedmetadata = v.onerror = r;
          setTimeout(r, 4000);
        });
        const s = Math.min(30, Math.floor(v.duration || 0));
        dur = `0:${String(s).padStart(2, "0")}`;
      }
      if (S.own) URL.revokeObjectURL(S.own.src);
      log.push(t === "video" ? "(eligió un video)" : "(eligió una foto)");
      S.own = { t, src, dur };
      S.on = "mia";
      S.recien = true;
      S.panel = null;
      S.err = null;
      pinta();
    });
  function fin() {
    const seg = Math.round((Date.now() - t0) / 1000),
      con = esMia()
        ? S.own.t === "video"
          ? "con video"
          : "con foto"
        : "con un fondo";
    const txt = `${S.dir} · salió ${con} · ${log.filter((l) => l[0] !== "(").length} toques · ${seg} s: ${log.join(" → ")}`;
    const li = document.createElement("li");
    li.textContent = txt;
    const ul = $("#corridas");
    ul.prepend(li);
  }
  const MUESTRA = { t: "photo", src: "assets/foto.webp" };
  const E = {
    entrada() {},
    elegir() {
      S.panel = S.dir === "B" ? "hoja" : "cam";
    },
    foto() {
      S.own = MUESTRA;
      S.on = "mia";
    },
    video() {
      S.own = { t: "video", src: "assets/muestra.mp4", dur: "0:24" };
      S.on = "mia";
    },
    armando() {
      E.video();
      S.pct = 43;
    },
    error() {
      E.video();
      S.err = "video";
    },
    red() {
      S.err = "red";
    },
    hazana() {
      S.haz = true;
    },
    medalla() {
      S.haz = true;
      E.foto();
    },
    medallavideo() {
      S.haz = true;
      E.video();
    },
    clara() {
      S.own = { t: "photo", src: "assets/foto-clara.webp" };
      S.on = "mia";
    },
    ruido() {
      S.own = { t: "photo", src: "assets/foto-ruido.webp" };
      S.on = "mia";
    },
  };
  function ruta() {
    const m = /^#([abc])(?:-([a-z]+))?$/.exec(location.hash);
    clearInterval(timer);
    const v = !!m && (!m[2] || !!E[m[2]]);
    tel.hidden = !v;
    $("main").inert = v;
    document.body.style.overflow = v ? "hidden" : "";
    if (!v) {
      tel.innerHTML = "";
      S = null;
      return;
    }
    S = nueva(m[1].toUpperCase());
    log = [];
    t0 = Date.now();
    if (m[2]) E[m[2]]();
    pinta();
  }
  addEventListener("hashchange", ruta);
  ruta();
}
