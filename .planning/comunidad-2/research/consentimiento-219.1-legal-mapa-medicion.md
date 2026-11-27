# Consentimiento de la comunidad: base para el discuss de la 219.1

2026-11-27. Tres insumos: (A) informe legal con fuentes primarias, hecho por un subagente sin usar el nombre de la empresa en las búsquedas; (B) mapa de qué ve un alumno de otro, sacado del código; (C) medición de prod por SSH, solo lectura, con OK de Franco. **No es asesoramiento legal.** Lo marcado [interpretación] es lectura nuestra, no texto de la norma.

Contexto: la decisión es D-16 en `../DECISIONES.md` y los requisitos son VIS-05 a VIS-08 en `../REQUISITOS.md`.

---

## C. Medición de prod (2026-11-27)

| Qué | Cuántos |
|---|---|
| Fotos de ficha que se muestran sin que el alumno las haya subido | 2 (AR, activos). 3 espejos `ficha` aprobados en total |
| Fotos subidas por el alumno, aprobadas, con normas aceptadas | 116 |
| AR adultos activos que nunca eligieron, visibles por defecto | 777, de los que 171 vieron el aviso |
| AR adultos activos que eligieron | 3 se mostraron y 3 se ocultaron |
| AR menores activos que eligieron mostrarse | 5 |
| AR adultos en prueba / freemium / wellhub que nunca eligieron | 1253 / 609 / 21 (aparecen si reservan) |
| ES activos | 20 eligieron mostrarse, 2 se ocultaron, 89 nunca eligieron (ocultos) |

La subida de foto propia nació el 18/11 con la 214, y la pantalla dice "La ven tus compañeros cuando la aprobemos". No hay fotos propias anteriores a la función.

---

## B. Mapa de exposición (código)

Prod = `origin/master`. Rama = `feat/comunidad-2`.

| Lugar | Qué ve | Quién | Regla |
|---|---|---|---|
| Quiénes van (`scheduling/attendees-service.ts`) y caras del día | nombre de pila, inicial, foto, Aura | mismo horario, mismo país | `effectiveVisible` + `listAccess` (reciprocidad y plan vigente). En la rama, `appearsInAttendees` |
| Candidatos para regalar Aura (`aura/gift-eligibility.ts`) | nombre, inicial, foto | compañeros de la misma clase | `effectiveVisible`. En la rama el profe ve también a los ocultos (218 D-06) |
| Quién te regaló (movimientos, celebración, bandeja, push) | nombre e inicial de quien dio; foto solo en la bandeja | el que recibe | quien dio y hoy está oculto sale anónimo; la push ya entregada no se puede corregir |
| Referidos (`referrals/invitation-overview.ts`) | quien invita ve a sus invitados (id, nombre, inicial, estado); el invitado recibe el apellido **completo** de quien invitó, y la app lo recorta en pantalla | quien invita y su invitado | **ninguna regla de comunidad** |
| Reportar foto (`members/profile-photo-routes.ts:135`) | no devuelve datos, pero 404 o 204 revela si existe una foto aprobada con ese id (los ids son secuenciales) | cualquier autenticado | **no comprueba que se pueda ver a esa persona** |
| Quiénes van de un encuentro (rama, `encuentros/member-read-service.ts:341`) | nombre, inicial, foto, Aura | convocados | `appearsInAttendees` + `listAccess`, **sin control de país** |
| Olimpo | todavía no existe el endpoint (221) | — | `olimpoAccess` sin llamadores |

Huecos que la 219.1 tiene que cerrar para que el "no" sea cierto (VIS-07 y VIS-08):

1. **Foto de ficha.** `ficha-photo-mirror.ts` la espeja como `aprobada`, sin normas ni revisión, y `pickCommunityPhotos` la muestra.
2. **Referidos** fuera de la regla, con el apellido completo en la API.
3. **Reportar foto** sin control de alcance.
4. **Encuentros** que mezclan países.
5. **Sin historial.** La preferencia (`member_profiles.community_visible`) se pisa. `community_notice_seen_at` solo guarda la primera vez y `updated_at` cambia con cualquier columna, así que nada de eso prueba qué eligió el alumno.
6. **El aviso de la 214** solo lo ve quien abre la lista. Fue a propósito (lanzamiento del 19/11, decisión 3a): los que nunca abren la app aparecen igual.

Textos que vieron los alumnos:

- **Política de privacidad de la web** (`el-templo-web/pages/privacidad.vue`, actualizada el 18/11). Describe la comunidad completa: qué se ve, la foto de ficha, cómo ocultarse y que los menores arrancan ocultos. No dice que el adulto de AR es visible sin haber elegido, ni nombra el Olimpo, España o el RGPD. Nadie la acepta.
- **Borrador con RGPD y Barcelona** (`docs/privacidad-con-medicion.vue.txt`). Sin publicar, y le falta razón social, NIF y domicilio del responsable.
- **Términos y condiciones: no existen** (el enlace del footer está desactivado). El registro de la app no tiene casilla ni enlace a la política.
- **Interruptor de Perfil**: "Tus compañeros ven tu nombre de pila, la inicial de tu apellido, tu foto y tu Aura. Si lo apagás, vos tampoco ves quiénes van."
- **Normas de la foto**: es lo único que se acepta en forma explícita (`rules_accepted_at`).
- **Data safety de Google Play y etiqueta de Apple**, enviadas el 18/11: "Fotos: recopiladas, no compartidas". La razón: que otros alumnos las vean no cuenta como compartir.

---

## A. Informe legal

Lo que no se pudo verificar: los PDF de la AEPD (el sitio dio 503), así que los precedentes salen del GDPR Enforcement Tracker; la EDPB 2/2019 (leída por resúmenes); el art. 35 del RGPD (no leído); las cifras actuales de multas de la AAIP; y si la decisión de adecuación de Argentina sigue vigente (fuentes secundarias).

### Argentina

**Ley 25.326** ([InfoLEG](https://servicios.infoleg.gob.ar/infolegInternet/anexos/60000-64999/64790/texact.htm))

- **Art. 2.** El tratamiento incluye la "cesión a terceros a través de comunicaciones, consultas...". Mostrar un alumno a otros es cesión. [interpretación]
- **Art. 4.** Datos "adecuados, pertinentes y no excesivos" para la finalidad, y no usarlos para fines incompatibles (4.3, leído por resumen).
- **Art. 5.1.** El consentimiento tiene que ser "libre, expreso e informado, el que deberá constar por escrito, o por otro medio que permita se le equipare".
- **Art. 5.2, excepciones.**
  - c) "Listados cuyos datos se limiten a nombre, documento nacional de identidad, identificación tributaria o previsional, ocupación, fecha de nacimiento y domicilio".
  - d) Datos que derivan de una relación contractual "y resulten necesarios para su desarrollo o cumplimiento".
- **Art. 6.** Hay que informar finalidad, destinatarios, responsable, consecuencias y derechos.
- **Art. 11.** Ceder exige consentimiento previo, y "el consentimiento para la cesión es revocable".

¿Entra en la excepción de listados? **Probablemente no** [interpretación]. La lista del 5.2.c es cerrada: el nombre entra, pero el Aura, la pertenencia a una clase con día, hora y sede, y la foto la sacan de "se limiten a". La excepción contractual tampoco sirve, porque mostrar al alumno no es necesario para darle la clase. No hay criterio de la AAIP ni fallos que digan otra cosa.

**Decreto 1558/2001.** El consentimiento se puede revocar "en cualquier tiempo", sin efecto retroactivo. Para medios no escritos, los requisitos los fija la autoridad; no encontramos ninguno específico para un pop-up.

**Res. AAIP 4/2019, Anexo I.**
- **Criterio 5.** Hay que acreditar que quien consintió es el titular. Una sesión autenticada alcanza. [interpretación]
- **Menores.** Autonomía progresiva (CCyC arts. 26 y 639): el menor consiente si tiene madurez suficiente; si no, consienten los padres. El responsable hace "esfuerzos razonables para verificar".
- **Criterio 1.** La imagen personal es un dato personal.

**CCyC art. 53.** Reproducir la imagen de una persona requiere su consentimiento. Ninguna de las excepciones aplica a la foto de un gimnasio. [interpretación]

**Reformas de la Ley 25.326.** Hay proyectos con reglas para menores; ninguno es ley (no verificado en el Congreso).

### España / UE

**RGPD** ([BOE](https://www.boe.es/buscar/doc.php?id=DOUE-L-2016-80807))

- **Art. 6.1.a / 6.1.f.** Consentimiento, o interés legítimo "salvo que prevalezcan los derechos... en especial cuando es un niño".
- **Art. 7.1.** "El responsable deberá ser capaz de demostrar que aquel consintió".
- **Art. 7.3.** Retirar el consentimiento tiene que ser tan fácil como darlo.
- **Art. 7.4.** No se puede condicionar el servicio a un consentimiento que no hace falta para darlo.
- **Art. 25.2.** Por defecto, los datos no deben ser accesibles "a un número indeterminado de personas" sin intervención de la persona.
- **Art. 33.** Notificación de brechas en 72 h.
- **Considerando 32.** "El silencio, las casillas ya marcadas o la inacción no deben constituir consentimiento".
- **Considerando 43.** Tiene que poder consentirse por separado cada operación distinta.

**LOPDGDD art. 7.** El menor consiente solo desde los 14 años; antes, los padres.

**LO 1/1982.**
- Art. 2.2: hace falta consentimiento expreso para la imagen.
- Art. 2.3: es revocable.
- Art. 3: el menor con madurez consiente por sí mismo.

**¿Es una brecha del art. 33?** No [interpretación, EDPB 9/2022 paras 15-17]. Una visibilidad diseñada a propósito sin base suficiente es un problema de licitud, no de seguridad. Sí sería brecha un fallo que muestre a alguien que debía estar oculto (un alumno de España, un menor, o una API que devuelve campos de más), y ahí corren las 72 h.

**EDPB 05/2020 (consentimiento)**

- **Libertad.** No vale si el interesado se siente obligado o sufre consecuencias negativas por negarse (paras 46-47).
- **Por separado.** Cada finalidad se consiente aparte (paras 42-44).
- **Acto afirmativo.** Deslizar o hacer scroll no cuenta.
- **Prueba (paras 104-108).** Hay que poder mostrar cómo y cuándo se dio el consentimiento, la información que se mostró en ese momento (una copia del texto) y que el flujo cumplía las reglas. Se conserva mientras dure el tratamiento y después lo mínimo necesario. Conviene refrescar el consentimiento cada tanto (para 111).
- **Retiro (paras 113-117).** Desde la misma pantalla y sin perjuicio para el alumno.
- **Para 123.** No se puede pasar retroactivamente de consentimiento a interés legítimo si el consentimiento resultó defectuoso. La base se elige antes.

**EDPB 03/2022 (patrones engañosos)**

- **Igual peso visual.** No exige botones idénticos, pero si se resalta uno tiene que ser el más protector ("Prefiero no aparecer"), según 4.2.1 y el ejemplo 9.
- **Continuous prompting (4.1.1).** No volver a preguntarle a quien ya dijo que no.
- **Emotional steering (4.3.1).** Sin textos que hagan sentir culpa o prometan recompensa.
- **Dead end / Longer than necessary (4.4.x).** Retirar el consentimiento no puede ser un camino sin salida ni más largo de lo necesario.
- No prohíbe un pop-up que obliga a elegir.

**EDPB 1/2024 (interés legítimo), v2 del 10/11/2026**

- Tres condiciones que hay que evaluar y documentar antes: interés legítimo, necesidad y balance.
- Las expectativas razonables del interesado pesan en el balance.
- Mitigante: un opt-out incondicional desde el principio (paras 53-54).
- Con niños, el balance se recalibra (paras 91-93).

### Precedentes

- **AEPD PS/00114/2015, Persavi Sport.** Fotos de socios en monitores del gimnasio; 2.500 €, régimen anterior al RGPD. Es el caso más parecido.
- **AEPD PS/00457/2021, Gymoogimnasios.** Reservas que obligaban a consentir datos de salud; 10.000 € (arts. 5.1.c y 7).
- **AEPD PS/00021/2025, School Fitness.** Clases grabadas y publicadas con un consentimiento mal hecho; 21.600 €.
- **AEPD PS/00468/2021, Club Deportivo Ritmo.** Arts. 7 y 13; entre 2.000 y 4.000 €.
- **Sidecu / Supera 2025.** Reconocimiento facial obligatorio sin alternativa; 96.000 €.
- **AAIP.** Ninguna sanción en algo parecido. Las que se conocen son por no responder pedidos de acceso. La AAIP actúa por reclamo.
- **Rankings o listas de socios.** Ninguna resolución específica.

### Análisis por función

| | AR adulto | AR menor | ES adulto | ES menor |
|---|---|---|---|---|
| Quiénes van (misma sede) | Consentimiento expreso. Listado y contrato son débiles; el opt-out no es "expreso" | El suyo si tiene madurez, si no el de los padres | Consentimiento. El interés legítimo con opt-out es defendible pero más débil. Oculto por defecto (25.2) | Desde 14 el suyo; antes, los padres |
| Olimpo general (entre países) | Consentimiento aparte | ídem | Consentimiento aparte; el interés legítimo es más débil todavía | ídem |
| Foto | Consentimiento (5.1 + CCyC 53). Subirla después del aviso es un acto afirmativo | CCyC 26, Res. 4/2019 | Consentimiento + LO 1/1982 | LO 1/1982 art. 3, LOPDGDD 7 |

**Reciprocidad** ("quien se oculta no ve la lista"): riesgo moderado frente al art. 7.4 [interpretación]. Lo mitiga que se pierde solo la función social y no el servicio del gimnasio. Para sostenerla ayuda que lista, Olimpo y foto se consientan por separado.

**Pop-up que obliga a elegir: es defendible si**
- hasta que responde, el alumno queda oculto (**esto choca con la opción A de D-16**);
- no hay nada premarcado;
- los dos botones tienen el mismo peso, o se resalta el protector;
- el texto es neutral;
- hay una decisión por finalidad;
- no se le vuelve a preguntar a quien dijo que no;
- cambiarlo desde Perfil cuesta lo mismo que darlo.

**Registro de consentimiento.** Tiene que guardar:
- cuenta y sesión;
- fecha y hora;
- finalidad y respuesta;
- el texto exacto con su versión e idioma, como copia o hash;
- cada cambio y retiro, en un historial que solo crece;
- sede y país;
- en menores, la edad y el tutor cuando corresponda.

Sin datos de más.

**Período desde el 19/11 en Argentina: riesgo real pero moderado y fácil de corregir** [interpretación].
- **Lo agrava:** "expreso" no se cumple; se muestran Aura y asistencia; la reciprocidad presiona a no ocultarse; hay adultos que nunca vieron el aviso (606 de 777).
- **Lo mitiga:** el aviso y el opt-out; datos mínimos; solo lo ven alumnos con plan; ningún dato sensible; pocos días; la AAIP actúa por reclamo.
- **No tapar el pasado** cambiando la base legal (EDPB para 123).
- **Revisar** si desde el 19/11 alguna API devolvió a alguien que debía estar oculto (posible brecha).

### Preguntas para abogados

**España**

1. ¿Qué entidad es responsable de los datos de los alumnos de Barcelona y del Olimpo general? ¿Hay responsables conjuntos?
2. ¿Consentimiento o interés legítimo con oposición para la lista de la misma sede? ¿Cómo documentar el test de tres pasos?
3. ¿La reciprocidad viola el art. 7.4?
4. ¿Es válido el pop-up que obliga a elegir? ¿Qué diseño minimiza el riesgo?
5. Menores de 14 a 17: ¿alcanza su consentimiento, o hace falta el de los padres para la foto?
6. ¿Hace falta una evaluación de impacto (art. 35) o actualizar el registro de actividades (art. 30)?
7. ¿Que alumnos de AR vean a alumnos de ES es una transferencia internacional? ¿Alcanza la adecuación de Argentina?
8. ¿Cuánto tiempo conservar el registro de consentimiento y cada cuánto refrescarlo?
9. ¿Cuándo un fallo que muestra a un oculto es una brecha notificable?
10. ¿Qué hacer con el Aura histórica de quien retira el consentimiento (art. 17)?
11. ¿Modelo de texto del aviso del art. 13 que nombre a los otros alumnos como destinatarios?

**Argentina**

1. ¿Es cesión? ¿Aplica el 5.2.c o el 5.2.d, o solo el consentimiento?
2. ¿Un aviso con opt-out cumple el "expreso" del art. 5.1?
3. ¿Hay requisitos para el consentimiento por medios no escritos (Decreto 1558/2001)? ¿Un botón alcanza?
4. ¿Qué hacer con el período desde el 19/11?
5. ¿Qué responsabilidad hay (art. 31, Res. 126/2024, hábeas data, CCyC 53)?
6. Menores de 13 a 17: ¿hasta dónde llega la autonomía progresiva?
7. ¿Hay que actualizar la inscripción en el Registro Nacional de Bases de Datos?
8. ¿Qué dice el art. 12 sobre la visibilidad entre alumnos de AR y de ES?
9. ¿Hay que notificar brechas?
10. ¿El aviso del art. 6 tiene que nombrar a los demás alumnos como destinatarios?
11. ¿Cómo leer las reformas en curso?
