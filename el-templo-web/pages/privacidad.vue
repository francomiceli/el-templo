<script setup lang="ts">
// deploy: política con la dirección del socio, redeploy tras fix de tests me-address (paths-filter, 2026-11-05)
// deploy: política con la comunidad (214+215), redeploy tras dos CI rojos (el último push solo tocó api+admin, paths-filter, 2026-11-19)
// deploy: política con el consentimiento de la comunidad y España (fase 219.1)
// deploy: Comunidad 2 (218-221) a staging, redeploy tras CI rojo por tenancy en el test de la 0363 (paths-filter, 2026-12-02)
// deploy: Comunidad 2 a staging, 2º intento tras CI rojo por 2 tests (zona de España en admin-create, UUID con "42-" en avatares) (paths-filter, 2026-12-02)
useHead({
  title: "Política de Privacidad | El Templo",
  meta: [
    {
      name: "description",
      content:
        "Política de privacidad de El Templo Espacio Funcional S.A. Conocé cómo recopilamos, usamos y protegemos tus datos personales.",
    },
    { property: "og:title", content: "Política de Privacidad | El Templo" },
    {
      property: "og:description",
      content:
        "Conocé cómo recopilamos, usamos y protegemos tus datos personales.",
    },
    { property: "og:url", content: "https://eltemplo.org/privacidad" },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "El Templo" },
  ],
  link: [{ rel: "canonical", href: "https://eltemplo.org/privacidad" }],
});
</script>

<template>
  <main class="privacy">
    <div class="privacy__container">
      <h1 class="privacy__title">Política de Privacidad</h1>
      <p class="privacy__updated">
        Última actualización: 30 de noviembre de 2026
      </p>

      <section class="privacy__section">
        <h2>Quiénes somos</h2>
        <p>
          Somos El Templo, un espacio de entrenamiento funcional y calistenia.
          Operamos la app móvil "El Templo" y el sitio web eltemplo.org. Ante
          cualquier consulta podés escribirnos a
          <a href="mailto:comunidad@eltemplo.org">comunidad@eltemplo.org</a>.
        </p>
        <p>
          En España, el responsable de tus datos es El Templo, Av. Diagonal 368,
          Barcelona. Contacto:
          <a href="mailto:comunidad@eltemplo.org">comunidad@eltemplo.org</a>.
        </p>
      </section>

      <section class="privacy__section">
        <h2>Información que usamos</h2>
        <p>
          Al crear tu cuenta, te pedimos algunos datos básicos para
          identificarte y darte acceso a la app.
        </p>
        <p>
          Mientras la usás, registramos tu actividad (como reservas,
          entrenamientos y accesos) para mejorar tu experiencia, hacer
          seguimiento de tu progreso y personalizar el contenido según tus
          objetivos.
        </p>
        <p>
          Si querés, podés indicarnos tu calle y altura (sin piso ni
          departamento). Es opcional y la podés cambiar o borrar cuando quieras
          desde Mi Perfil.
        </p>
        <p>
          La app usa la cámara para escanear códigos QR de check-in y, si
          participás de Conquer, para las fotos de tu control físico y los
          videos que subís para pedir correcciones. Esas fotos y videos se
          guardan en un almacenamiento privado, sin enlaces públicos.
        </p>
        <p>
          Si querés, podés subir una foto de perfil. Es opcional: la elegís vos
          desde la cámara o la galería, y la podés cambiar o quitar cuando
          quieras desde Mi Perfil. Antes de guardarla le quitamos los datos
          ocultos que traen las fotos del teléfono, como el lugar donde se sacó.
          Se guarda en el mismo almacenamiento privado.
        </p>
        <p>
          El equipo de El Templo también puede cargar una foto en tu ficha. Tus
          compañeros la ven solo si aceptaste aparecer en Ágora y no subiste una
          propia. La podés cambiar o quitar desde Mi Perfil, y quitarla no
          cambia tu ficha.
        </p>
        <p>
          También usamos herramientas de diagnóstico para detectar errores
          técnicos, sin recopilar datos personales.
        </p>
      </section>

      <section class="privacy__section">
        <h2>Para qué usamos tus datos</h2>
        <p>
          Para gestionar tu cuenta, permitirte reservar clases y registrar
          asistencia, personalizar tu entrenamiento, llevar un registro de tu
          progreso y detectar errores técnicos en la app.
        </p>
        <p>
          Si nos indicás tu calle y altura, la usamos solo para conocer mejor a
          la comunidad: saber desde dónde vienen a entrenar nos ayuda a decidir
          dónde abrir sedes y qué horarios sumar.
        </p>
        <p>
          No accedemos a la ubicación de tu teléfono (GPS) ni a tus contactos.
          Solo guardamos las fotos y videos que vos elegís subir: tu foto de
          perfil y, si participás, los de Conquer. No usamos publicidad ni
          rastreo publicitario.
        </p>
      </section>

      <section class="privacy__section">
        <h2>Ágora: la comunidad de El Templo</h2>
        <p>
          Si participás en Ágora, los demás alumnos ven tu nombre de pila, la
          inicial de tu apellido, tu foto (si tenés una aprobada o, si no, la de
          tu ficha) y tu Aura, los puntos que se suman entrenando. Lo ven en
          quiénes van de las clases, en quiénes van de los encuentros y en el
          Olimpo, cuando esté disponible. Nunca se muestran tu email, tu
          teléfono ni otros datos.
        </p>
        <p>
          Lo ven solo los alumnos con plan vigente que también aparecen. Quien
          no aparece tampoco ve a los demás: si no participás, no ves quiénes
          van ni el Olimpo.
        </p>
        <p>
          La app te lo pregunta con un aviso que tiene dos botones, "Acepto" y
          "No acepto". Al aceptar confirmás que sos mayor de 18. No hace falta
          aceptar para usar la app, y tu entrenamiento y tu plan son los mismos
          en los dos casos. Tu Aura se suma igual.
        </p>
        <p>
          Lo podés cambiar cuando quieras desde Mi Perfil → Ágora: "Mostrarme a
          mis compañeros" prende o apaga todo, y con "Aparecer en quiénes van" y
          "Aparecer en el Olimpo" elegís cada parte.
        </p>
        <p>
          Si no respondés, dejás de aparecer 30 días después de publicada la
          actualización de la app. Hasta ese momento seguís como estabas. Si
          antes ya habías elegido mostrarte, seguís así hasta que respondas.
        </p>
        <p>
          Guardamos tu respuesta, la fecha en que la diste, la versión del texto
          que viste, la versión de la app y la sede y el país de tu cuenta en
          ese momento. También guardamos cada cambio que hacés después en Mi
          Perfil.
        </p>
        <p>
          En un encuentro no se ven entre sí los alumnos de Argentina y los de
          España.
        </p>
        <p>
          Cada foto la revisa el equipo de El Templo antes de que otro alumno
          pueda verla, y la puede quitar en cualquier momento. Cualquier alumno
          puede reportar una foto desde la lista: el reporte le llega al equipo,
          que la revisa.
        </p>
        <p>
          Los compañeros de una clase y los profes pueden regalarte Aura
          eligiendo un motivo de una lista (por ejemplo, "Buena energía"), sin
          mensajes escritos. Entre compañeros, quien no aparece en Ágora no
          regala ni recibe. Un profe sí puede regalarte Aura aunque no
          aparezcas. Ves quién te lo regaló, salvo que esa persona no aparezca
          en Ágora. El equipo de El Templo puede ver los regalos y anular uno si
          hace falta.
        </p>
      </section>

      <section class="privacy__section">
        <h2>No vendemos ni compartimos tus datos con terceros</h2>
        <p>
          Solo acceden a ellos los entrenadores y administradores de El Templo
          para gestionar tu entrenamiento, y una herramienta de diagnóstico para
          monitoreo técnico (sin datos personales). Los otros alumnos ven
          únicamente lo que se describe en "Ágora", y solo si aceptaste
          aparecer.
        </p>
      </section>

      <section class="privacy__section">
        <h2>España y el RGPD</h2>
        <p>
          Si estás en España, la base legal para que aparezcas en Ágora es tu
          consentimiento (RGPD, art. 6.1.a). Lo podés retirar cuando quieras
          desde Mi Perfil, tan fácil como lo diste, y no tiene consecuencias en
          tu entrenamiento ni en tu plan.
        </p>
        <p>
          Tenés derecho a acceder a tus datos, rectificarlos, suprimirlos,
          oponerte a su uso, pedir que limitemos su tratamiento y pedir su
          portabilidad. Escribinos a
          <a href="mailto:comunidad@eltemplo.org">comunidad@eltemplo.org</a>.
          También podés presentar una reclamación ante la Agencia Española de
          Protección de Datos (aepd.es).
        </p>
      </section>

      <section class="privacy__section">
        <h2>Tus derechos en Argentina</h2>
        <p>
          En Argentina, la Agencia de Acceso a la Información Pública es el
          órgano de control de la Ley 25.326 de Protección de los Datos
          Personales y atiende las denuncias y reclamos de quienes consideran
          vulnerados sus derechos.
        </p>
      </section>

      <section class="privacy__section">
        <h2>Menores de edad</h2>
        <p>
          La app no está dirigida a menores de 13 años. Si creés que un menor
          nos proporcionó datos personales, contactanos para que los eliminemos.
        </p>
        <p>
          Ágora es para mayores de 18 años. Los menores no ven el aviso y no
          aparecen en ningún lugar de Ágora. Al aceptar, declarás que sos mayor
          de 18.
        </p>
      </section>

      <section class="privacy__section">
        <h2>Descargo de responsabilidad</h2>
        <p>
          Las sesiones y recomendaciones de El Templo son orientativas y no
          reemplazan el asesoramiento médico profesional. Consultá con un
          profesional de la salud antes de iniciar cualquier programa de
          ejercicio. El Templo no se responsabiliza por lesiones derivadas del
          uso de la app.
        </p>
      </section>

      <section class="privacy__section">
        <h2>Conservación de datos</h2>
        <p>
          Conservamos tus datos personales mientras tu cuenta esté activa. Los
          registros de entrenamientos, asistencia y progreso se mantienen
          durante la vigencia de tu cuenta para que puedas consultar tu
          historial completo.
        </p>
        <p>
          Los avisos de la campana de notificaciones de la app se guardan 90
          días.
        </p>
        <p>
          Si solicitás la eliminación de tu cuenta, tus datos serán eliminados
          de forma permanente en un plazo máximo de 30 días a partir de la
          solicitud.
        </p>
        <p>
          El historial de tus respuestas a Ágora (qué elegiste, cuándo y con qué
          versión del texto) se conserva aunque borres tu cuenta, sin tus datos
          personales, como prueba de lo que elegiste.
        </p>
      </section>

      <section class="privacy__section">
        <h2>Eliminación de datos</h2>
        <p>
          Podés eliminar tu cuenta y todos tus datos personales directamente
          desde la app, en la sección Mi Perfil. También podés solicitarlo
          enviando un email a
          <a href="mailto:comunidad@eltemplo.org">comunidad@eltemplo.org</a>
          desde la dirección con la que te registraste, con el asunto "Eliminar
          mi cuenta".
        </p>
        <p>
          Al procesar tu solicitud, eliminamos de forma permanente: datos
          personales (nombre, email, teléfono, DNI, dirección), foto de perfil,
          historial de reservas y asistencia, sesiones de entrenamiento,
          progreso y preferencias. Desde el momento en que pedís la eliminación,
          dejás de aparecer en Ágora. El historial de tus respuestas a Ágora no
          se elimina: queda sin tus datos personales.
        </p>
        <p>
          Para más detalles, visitá nuestra página de
          <a href="/eliminar-cuenta">eliminación de cuenta</a>.
        </p>
      </section>

      <section class="privacy__section">
        <h2>Cambios en esta política</h2>
        <p>
          Si actualizamos esta política, lo publicamos acá con la nueva fecha.
          Seguir usando la app o el sitio después de un cambio implica aceptar
          la versión actualizada, salvo en lo que se refiere a Ágora, que
          necesita tu respuesta.
        </p>
        <p>
          Si cambia lo que se muestra en Ágora, la app te vuelve a preguntar.
        </p>
      </section>
    </div>
  </main>
</template>

<style scoped>
.privacy {
  background-color: #1a1714;
  min-height: 100vh;
  padding: 80px 24px 60px;
}

.privacy__container {
  max-width: 760px;
  margin: 0 auto;
  color: #f2ede5;
}

.privacy__title {
  font-family: "Montserrat", sans-serif;
  font-weight: 700;
  font-size: 2rem;
  letter-spacing: 0.04em;
  margin-bottom: 8px;
  color: #f2ede5;
}

.privacy__updated {
  font-size: 0.85rem;
  color: rgba(242, 237, 229, 0.45);
  margin-bottom: 40px;
}

.privacy__section {
  margin-bottom: 32px;
}

.privacy__section h2 {
  font-family: "Montserrat", sans-serif;
  font-weight: 600;
  font-size: 1.2rem;
  color: #f2ede5;
  margin-bottom: 12px;
  letter-spacing: 0.02em;
}

.privacy__section h3 {
  font-family: "Montserrat", sans-serif;
  font-weight: 600;
  font-size: 1rem;
  color: rgba(242, 237, 229, 0.8);
  margin: 16px 0 8px;
}

.privacy__section p {
  font-size: 0.95rem;
  line-height: 1.7;
  color: rgba(242, 237, 229, 0.7);
  margin-bottom: 12px;
}

.privacy__section ul {
  padding-left: 20px;
  margin-bottom: 12px;
}

.privacy__section li {
  font-size: 0.95rem;
  line-height: 1.7;
  color: rgba(242, 237, 229, 0.7);
  margin-bottom: 6px;
}

.privacy__section a {
  color: #c45a3c;
  text-decoration: none;
  transition: color 0.2s ease;
}

.privacy__section a:hover {
  color: #d4a843;
}

.privacy__section strong {
  color: rgba(242, 237, 229, 0.9);
}
</style>
