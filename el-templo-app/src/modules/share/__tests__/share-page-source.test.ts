import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 223, plan 12 (T-223-50 a T-223-54): la pantalla de compartir no se puede montar en un test
// (no hay @vue/test-utils y no se instala), así que se lee como texto, igual que los demás tests de
// fuente de la app. Lo que fija: la única salida es `runShare`, la pieza se arma con el generador
// único, el tamaño sale solo de CSS, la foto y la URL de objeto se sueltan al salir, y no hay
// atajos a redes sociales.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

const SOURCE = read('../../../pages/SharePage.vue')
const NOTICE_CARD = read('../components/ShareNoticeCard.vue')
const ROUTES = read('../../../router/routes.ts')

function stripScriptComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

// La plantilla y el script se separan ANTES de pelar comentarios: `accept="image/*"` de la plantilla
// parece el inicio de un comentario de bloque.
const TEMPLATE = SOURCE.slice(0, SOURCE.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '')
const SCRIPT = stripScriptComments(
  SOURCE.slice(SOURCE.indexOf('<script'), SOURCE.indexOf('</script>')),
)

describe('SharePage.vue (fuente)', () => {
  it('el único manejador de Compartir pasa por runShare', () => {
    expect(SCRIPT).toContain('runShare(')
    expect(SCRIPT.match(/runShare\(/g)).toHaveLength(1)
    expect(TEMPLATE).toContain('@click="onShare"')
  })

  it('arma la pieza con composePieceCard y buildPieceSpec', () => {
    expect(SCRIPT).toContain('composePieceCard(pieceCardOf(spec), spec.invite')
    expect(SCRIPT).toContain('buildPieceSpec(')
  })

  it('la franja «Etiquetá o mencioná» va fija arriba de Compartir, con la cuenta de la sede (sketch 062)', () => {
    expect(SCRIPT).toContain('tagHandle(context.value?.instagramHandle ?? null)')
    expect(TEMPLATE).toContain('<ShareTagBand v-if="tagHandleOf" :handle="tagHandleOf"')
    expect(TEMPLATE.indexOf('<ShareTagBand')).toBeLessThan(
      TEMPLATE.indexOf('data-testid="share-go"'),
    )
    // La línea chica de antes se fue: la franja la reemplaza.
    expect(SOURCE).not.toContain('share-tag-hint')
    expect(SOURCE).not.toContain('tagHint')
  })

  it('Compartir abre el menú de una: ningún diálogo ni paso entre el toque y runShare (sketch 062, ronda 1 descartada)', () => {
    expect(TEMPLATE).not.toContain('q-dialog')
    expect(SCRIPT).not.toMatch(/Dialog/)
    const onShare = SCRIPT.slice(
      SCRIPT.indexOf('async function onShare'),
      SCRIPT.indexOf('async function onShareLink'),
    )
    expect(onShare).toContain('runShare(')
    expect(onShare).not.toMatch(/copyWithFallback\(tag|tagClipboardText/)
  })

  it('ya no usa el generador de la 223 ni le pasa el género del alumno (225.1)', () => {
    expect(SOURCE).not.toContain("compose-piece'")
    expect(SOURCE).not.toMatch(/gender/i)
  })

  it('cada pieza se arma con su fondo, y la propia con la foto o el cuadro (usePieceSlides)', () => {
    expect(SCRIPT).toContain('usePieceSlides(')
    expect(SCRIPT).toContain("photo: id === 'own' ? ownImage.value : null")
    expect(SCRIPT).toContain("relief: id === 'own' ? DEFAULT_PIECE_RELIEF : id")
    expect(SCRIPT).toContain("from 'src/modules/share/piece-card-layout'")
  })

  it('vuelve a armar solo lo que cambió: la propia con otra foto o cuadro, todo con el código', () => {
    const own = SCRIPT.slice(SCRIPT.indexOf('watch(ownImage'), SCRIPT.indexOf('watch(withCode'))
    expect(own).toContain('slides.setOwn(image !== null)')
    expect(own).toContain("slides.refresh(['own'])")
    expect(SCRIPT).toMatch(/watch\(withCode, \(\) => \{\s*void slides\.refresh\(\)\s*\}\)/)
  })

  it('el interruptor del código es un switch accesible', () => {
    expect(TEMPLATE).toContain('role="switch"')
    expect(TEMPLATE).toContain(':aria-checked="withCode"')
  })

  it('suelta las URL de objeto, la foto y la pieza pendiente al salir', () => {
    // La URL de objeto la maneja `usePieceSlides`: la página solo le da cómo crearla y soltarla.
    expect(SCRIPT).toContain('createUrl: (blob) => URL.createObjectURL(blob)')
    expect(SCRIPT).toContain('revokeUrl: (url) => URL.revokeObjectURL(url)')
    for (const call of [
      'slides.cleanup()',
      'media.cleanup()',
      'photoState.cleanup()',
      'pieceStore.clear()',
    ]) {
      const body = SCRIPT.slice(SCRIPT.indexOf('onBeforeUnmount(() => {'))
      expect(body).toContain(call)
    }
  })

  it('descarta todo lo que llega después del desmontaje', () => {
    expect(SCRIPT).toContain('if (disposed) return')
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{\s*disposed = true/)
  })

  it('un doble toque no entra dos veces: sharing se pone antes de la primera espera', () => {
    const body = SCRIPT.slice(SCRIPT.indexOf('async function onShare'))
    expect(body.indexOf('sharing.value = true')).toBeGreaterThan(-1)
    expect(body.indexOf('sharing.value = true')).toBeLessThan(body.indexOf('await '))
    expect(body).toMatch(/sharing\.value[^)]*\)\s*return/)
  })

  it('el link no se pierde: el resultado downloaded lo copia', () => {
    expect(SCRIPT).toContain('copyWithFallback(')
    expect(SCRIPT).toContain("outcome.kind === 'downloaded'")
    expect(SCRIPT).toContain("outcome.kind === 'failed'")
  })

  it('no mide el layout con JavaScript (cuelga iOS en bucle)', () => {
    expect(SOURCE).not.toMatch(
      /getBoundingClientRect|offsetHeight|offsetWidth|clientHeight|ResizeObserver/,
    )
  })

  it('no abre redes sociales ni llama al menú del teléfono por su cuenta', () => {
    expect(SOURCE).not.toMatch(/instagram:\/\/|whatsapp:\/\/|Share\.share|navigator\.share/)
    expect(SOURCE).not.toContain('@capacitor/share')
  })

  it('no usa toasts ni menús flotantes (quedarían detrás de esta pantalla)', () => {
    expect(SCRIPT).not.toContain('$q.notify')
    expect(TEMPLATE).not.toContain('<q-menu')
  })

  it('no tiene botones por canal', () => {
    expect(TEMPLATE).not.toMatch(/Instagram|WhatsApp/i)
  })

  it('no usa palabras prohibidas en textos para alumnos', () => {
    expect(SOURCE).not.toMatch(/wrapped|ranking|promo/i)
    expect(TEMPLATE).not.toMatch(/\bclase/i)
  })

  it('respeta las áreas seguras del teléfono', () => {
    expect(SOURCE).toContain('env(safe-area-inset-top')
    expect(SOURCE).toContain('env(safe-area-inset-bottom')
  })

  it('no loguea la foto ni usa console', () => {
    expect(SOURCE).not.toMatch(/console\./)
    expect(SCRIPT).not.toMatch(/log\.\w+\([^)]*photo/)
  })
})

describe('SharePage.vue: el relieve de fondo (D-02, D-03)', () => {
  const ON_STEP = SCRIPT.slice(
    SCRIPT.indexOf('function onStep'),
    SCRIPT.indexOf('function showFlash'),
  )

  it('se cambia deslizando la pieza: sin chips y sin nombres a mano', () => {
    expect(TEMPLATE).toContain('<PieceRail')
    expect(TEMPLATE).toContain('@step="onStep"')
    expect(TEMPLATE).not.toContain('share-relief-')
    expect(SOURCE).not.toMatch(/chooseRelief|Las anillas|La barra|El templo/)
  })

  it('pasar a un fondo lo guarda; la pieza propia no, y compartiendo no se mueve', () => {
    expect(ON_STEP).toMatch(/if \(sharing\.value \|\| !slides\.step\(delta\)\) return/)
    expect(ON_STEP).toContain("if (id !== 'own') void reliefStorage.save(id)")
    expect(SCRIPT.match(/\.save\(/g)).toHaveLength(1)
  })

  it('la preferencia sale del composable: la página no toca el almacenamiento', () => {
    expect(SCRIPT).toContain('useShareReliefStorage(')
    expect(SCRIPT).toContain("from 'src/composables/useShareReliefStorage'")
    expect(SOURCE).not.toMatch(/localStorage|Preferences/)
  })

  it('se carga junto con el contexto y el primer armado espera a los dos, una sola vez', () => {
    const body = SCRIPT.slice(SCRIPT.indexOf('async function loadContext'))
    expect(body).toMatch(
      /Promise\.all\(\[\s*fetchShareContext\(piece\.key\),\s*reliefStorage\.load\(\)/,
    )
    const ready = body.indexOf('context.value = loaded')
    expect(ready).toBeGreaterThan(-1)
    expect(body.indexOf('await slides.start(savedRelief)')).toBeGreaterThan(ready)
    expect(SCRIPT.match(/slides\.start\(/g)).toHaveLength(1)
  })
})

describe('SharePage.vue: si la pieza no se puede armar, error y «Reintentar» (UAT 15)', () => {
  const CARD = SCRIPT.slice(
    SCRIPT.indexOf('const card = computed'),
    SCRIPT.indexOf('function leave'),
  )

  it('la tarjeta dice el error y «Reintentar» vuelve a armar la que se ve', () => {
    expect(CARD).toContain('if (slides.failed.value)')
    expect(CARD).toContain(
      'return { text: SHARE_COPY.composeError, retry: retryCompose, linkOnly: true }',
    )
    expect(SCRIPT).toContain('void slides.refresh([slides.current.value])')
    expect(TEMPLATE).toContain('@retry="card.retry?.()"')
    expect(NOTICE_CARD).toContain('@click="emit(\'retry\')"')
    expect(NOTICE_CARD).toContain('{{ SHARE_COPY.retry }}')
  })

  it('sin imagen «Compartir» no sale: la que se ve no tiene blob', () => {
    expect(TEMPLATE).toContain(':disabled="!slides.blob.value || slides.composing.value || busy"')
  })
})

describe('SharePage.vue: compartir solo el link cuando la imagen falla', () => {
  it('lo ofrece la tarjeta del error de la imagen y solo si hay link', () => {
    expect(TEMPLATE).toContain(':share-link="card.linkOnly && !!context?.shareUrl"')
    expect(TEMPLATE).toContain('@link="onShareLink"')
    expect(SCRIPT.match(/linkOnly: true/g)).toHaveLength(1)
    expect(NOTICE_CARD).toContain('data-testid="share-link-only"')
    expect(NOTICE_CARD).toContain('v-if="shareLink"')
    expect(NOTICE_CARD).toContain('SHARE_COPY.shareLinkOnly')
  })

  it('sale por runShareLink (mismo evento que el botón normal) y arma el texto con shareText', () => {
    expect(SCRIPT.match(/runShareLink\(/g)).toHaveLength(1)
    expect(SCRIPT).toMatch(
      /onShareLink[\s\S]*shareText\(piece\.content\.messageLead, ctx\.shareUrl, inviteForText\(ctx\)\)/,
    )
  })

  it('el texto respeta «Mostrar mi código»: sin código si el alumno lo ocultó', () => {
    expect(SCRIPT).toMatch(/code: withCode\.value \? ctx\.code : null/)
    expect(SCRIPT).not.toContain('ctx.shareUrl, ctx.code)')
  })

  it('no abre otro camino al menú del teléfono', () => {
    expect(SCRIPT).not.toContain('Share.share')
    expect(SCRIPT).not.toContain('navigator.share')
  })
})

describe('ruta compartir', () => {
  it('está registrada con nombre y apunta a SharePage', () => {
    expect(ROUTES).toContain("name: 'compartir'")
    expect(ROUTES).toContain("path: 'compartir'")
    expect(ROUTES).toContain('pages/SharePage.vue')
  })
})

describe('SharePage.vue: anota lo compartido para la tanda (fase 227, D-08)', () => {
  it('applyShareResult anota la pieza en el store, solo si hay pieza', () => {
    const start = SCRIPT.indexOf('function applyShareResult')
    const body = SCRIPT.slice(start, SCRIPT.indexOf('\n}', start))
    expect(body).toContain('pieceStore.markShared(')
    expect(body).toMatch(/if \(piece\)|piece !== null|piece\s*&&/)
  })

  it('solo un menú que terminó en compartido marca la pieza y el Aura (cancelar no cuenta)', () => {
    const calls = SCRIPT.match(/^.*applyShareResult\(auraAwarded\).*$/gm) ?? []
    expect(calls).toHaveLength(2)
    for (const line of calls) expect(line).toContain("outcome.kind === 'shared'")
  })
})

describe('SharePage.vue: la semana o el mes ya cerraron (fase 227, A11)', () => {
  it('si el evento volvió rechazado y la pieza es semana o mes, avisa con el texto corto', () => {
    expect(SCRIPT).toContain('SHARE_COPY.periodClosedWeek')
    expect(SCRIPT).toContain('SHARE_COPY.periodClosedMonth')
    expect(SCRIPT).toMatch(/rejected/)
    expect(SCRIPT).toMatch(/kind === 'week'/)
    expect(SCRIPT).toMatch(/kind === 'month'/)
  })

  it('el aviso es informativo (no es un error) y los dos caminos lo usan', () => {
    const uses = SCRIPT.match(/periodClosedNotice\(/g) ?? []
    expect(uses.length).toBeGreaterThanOrEqual(3)
    expect(SCRIPT).toMatch(/tone: 'info', text: SHARE_COPY\.periodClosed|periodClosedNotice/)
  })
})

describe('SharePage.vue: volver acá si el teléfono cierra la app con la cámara abierta', () => {
  const PICK = SCRIPT.slice(
    SCRIPT.indexOf('async function pickPhoto('),
    SCRIPT.indexOf('const stopRestoredPhoto'),
  )

  it('anota la pieza ANTES de abrir la cámara o la galería, con el origen correcto', () => {
    const save = PICK.indexOf(
      "await saveResumePoint(piece, source === 'camera' ? 'camera' : 'photos')",
    )
    expect(save).toBeGreaterThanOrEqual(0)
    expect(PICK.indexOf('photoState.pickFromCamera()')).toBeGreaterThan(save)
    expect(PICK.indexOf('photoState.pickFromGallery()')).toBeGreaterThan(save)
  })

  it('lo anotado se borra cuando la foto vuelve, falle o no', () => {
    expect(PICK).toMatch(/finally \{[\s\S]*await clearResumePoint\(\)[\s\S]*\}/)
  })

  it('un segundo toque mientras se abre la cámara no entra', () => {
    expect(PICK).toContain('if (!piece || choosingPhoto) return')
    expect(PICK.indexOf('choosingPhoto = true')).toBeLessThan(PICK.indexOf('await saveResumePoint'))
    expect(PICK).toMatch(/finally \{[\s\S]*choosingPhoto = false/)
  })

  it('lo que se anota es la pieza: la foto no pasa por ahí', () => {
    const calls = SCRIPT.match(/saveResumePoint\([^)]*\)/g) ?? []
    // La foto, la cámara/galería del video, el armado (fase 229) y la galería única (fase 232): los
    // cuatro anotan solo la pieza.
    expect(calls).toHaveLength(4)
    for (const call of calls) {
      expect(call).toMatch(/^saveResumePoint\(piece, /)
      expect(call).not.toMatch(/photoState|videoState|photo\.value|dataUrl|base64|posterPath/)
    }
  })

  it('toma la foto recuperada y deja de esperarla al salir', () => {
    expect(SCRIPT).toContain(
      'const stopRestoredPhoto = claimRestoredPhoto((restored) => photoState.adopt(restored))',
    )
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*stopRestoredPhoto\(\)[\s\S]*\}\)/)
  })

  it('al salir de la pantalla no queda nada anotado', () => {
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*clearResumePoint\(\)[\s\S]*\}\)/)
  })

  it('la página no toca el almacenamiento a mano: pasa por share-resume', () => {
    expect(SCRIPT).toContain("from 'src/modules/share/share-resume'")
    expect(SOURCE).not.toMatch(/localStorage|Preferences/)
  })
})

/** El cuerpo de una función del script, hasta su llave de cierre. */
function functionBody(name: string): string {
  const at = SCRIPT.indexOf(`function ${name}(`)
  expect(at, `no se encontró ${name}`).toBeGreaterThan(-1)
  return SCRIPT.slice(at, SCRIPT.indexOf('\n}', at))
}

describe('SharePage.vue: se comparte la pieza que se ve (fase 232)', () => {
  const ON_SHARE = functionBody('onShare')

  it('el video sale solo si la que se ve es la propia', () => {
    expect(SCRIPT).toContain("const ownActive = computed(() => slides.current.value === 'own')")
    expect(ON_SHARE).toContain('if (ownActive.value && videoState.video.value !== null)')
  })

  it('el registro dice lo que se ve, no si hay una foto cargada', () => {
    expect(ON_SHARE).toContain('const current: SlideId = slides.current.value')
    expect(ON_SHARE).toMatch(
      /current === 'own' \? \{ media: 'photo' \} : \{ media: 'none', background: current \}/,
    )
    const look = ON_SHARE.slice(ON_SHARE.indexOf('const look'), ON_SHARE.indexOf('await runShare('))
    expect(look).not.toContain('photoState')
  })

  it('lo que sale es la imagen de la que se ve', () => {
    expect(ON_SHARE).toContain('const blob = slides.blob.value')
  })
})

describe('SharePage.vue: la galería única (D-09)', () => {
  const PICK = functionBody('pickFromLibrary')

  it('anota la pieza antes de abrirla y lo borra al volver', () => {
    const save = PICK.indexOf("await saveResumePoint(piece, 'media')")
    expect(save).toBeGreaterThan(-1)
    expect(PICK.indexOf('await media.pick()')).toBeGreaterThan(save)
    expect(PICK).toMatch(/finally \{[\s\S]*await clearResumePoint\(\)/)
  })

  it('un segundo toque no entra: se prende antes de la primera espera', () => {
    expect(PICK).toContain('if (!piece || sharing.value || opening.value) return')
    expect(PICK.indexOf('opening.value = true')).toBeLessThan(PICK.indexOf('await saveResumePoint'))
  })

  it('en la web abre el selector en el mismo toque, sin esperas antes', () => {
    const click = PICK.indexOf('fileInput.value?.click()')
    expect(click).toBeGreaterThan(-1)
    expect(click).toBeLessThan(PICK.indexOf('await '))
  })

  it('una app vieja cae a los dos caminos de antes, sin parecer vieja antes de saberlo', () => {
    expect(PICK).toContain("if (result === 'unsupported') mediaButton.value?.openOld()")
    expect(SCRIPT).toContain(
      'const legacy = computed(() => isNative && mediaReady.value && !media.features.value.pickMedia)',
    )
    expect(SCRIPT).toMatch(/media\.ready\.then\([\s\S]{0,80}mediaReady\.value = true/)
    expect(TEMPLATE).toContain('@old-photo="pickPhoto(\'gallery\')"')
    expect(TEMPLATE).toContain('@old-video="pickVideo(\'gallery\')"')
  })

  it('la cámara no se unifica', () => {
    expect(TEMPLATE).toContain('@take-photo="pickPhoto(\'camera\')"')
    expect(TEMPLATE).toContain('@record="pickVideo(\'camera\')"')
  })

  it('empezar otra elección apaga los avisos de la anterior', () => {
    const dismiss = functionBody('dismissCards')
    expect(dismiss).toContain('media.failed.value = false')
    expect(dismiss).toContain('media.lost.value = false')
    for (const name of ['pickFromLibrary', 'pickPhoto', 'pickVideo']) {
      expect(functionBody(name)).toContain('dismissCards()')
    }
  })

  it('el teléfono devuelve lo elegido tras un reinicio y se deja de esperar al salir', () => {
    expect(SCRIPT).toContain('claimRestoredMedia((restored) => void media.adoptRestored(restored))')
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*stopRestoredMedia\(\)/)
  })
})

describe('SharePage.vue: «Sticker» (D-05)', () => {
  const BUTTON = TEMPLATE.slice(
    TEMPLATE.lastIndexOf('<button', TEMPLATE.indexOf('data-testid="share-sticker"')),
    TEMPLATE.indexOf('data-testid="share-sticker"'),
  )
  const ON_STICKER = functionBody('onSticker')

  it('aparece solo si el teléfono puede guardarlo', () => {
    expect(BUTTON).toContain('v-if="media.features.value.saveImage"')
  })

  it('no es un compartido: ni menú, ni registro, ni Aura', () => {
    expect(ON_STICKER).not.toMatch(/runShare|postShareEvent|applyShareResult|auraTapped|markShared/)
  })

  it('sale del mismo diseño, respetando el código oculto', () => {
    expect(ON_STICKER).toContain('buildPieceSpec(piece, ctx, withCode.value)')
    expect(ON_STICKER).toContain('composePieceCutout(pieceCardOf(spec), spec.invite)')
    expect(ON_STICKER).toContain('media.saveSticker(cutout)')
  })

  it('un doble toque no guarda ni avisa dos veces', () => {
    expect(ON_STICKER).toContain('stickerBusy.value || media.saving.value) return')
    expect(ON_STICKER.indexOf('stickerBusy.value = true')).toBeLessThan(
      ON_STICKER.indexOf('await '),
    )
  })
})

describe('SharePage.vue: la pantalla (D-01 a D-03)', () => {
  it('no hay título arriba: el nombre queda en el diálogo', () => {
    expect(TEMPLATE).not.toContain('<h1')
    expect(TEMPLATE).toContain(':aria-label="SHARE_COPY.title"')
  })

  it('«Cerrar» está fuera de los estados de carga y de error', () => {
    expect(TEMPLATE.indexOf('data-testid="share-close"')).toBeLessThan(
      TEMPLATE.indexOf('v-if="phase === \'loading\'"'),
    )
  })

  it('el texto de los puntos sale del nombre corto del fondo y de slideHint', () => {
    expect(SCRIPT).toContain('PIECE_RELIEFS[id].short')
    expect(TEMPLATE).toContain('{{ currentName }} · {{ SHARE_COPY.slideHint }}')
  })

  it('«Compartir» es terracota solo si la que se ve es la propia', () => {
    expect(TEMPLATE).toContain("'share__go--own': ownActive,")
  })

  it('en pantalla angosta «✓ sumado» no tapa la palabra: el rótulo le hace lugar', () => {
    expect(TEMPLATE).toContain("'share__go--got': auraGot,")
    expect(SOURCE).toMatch(
      /@media \(max-width: 374px\) \{\s*\.share \.share__go--got \.share__go-label \{\s*margin-right: 60px;/,
    )
  })

  it('a 320 px la fila le hace lugar a la cuenta para que no se parta a la mitad', () => {
    const narrow = SOURCE.slice(SOURCE.indexOf('@media (max-width: 340px)'))
    expect(narrow).toMatch(/^@media \(max-width: 340px\) \{\s*\.share \.share__row \{\s*gap: 6px;/)
    expect(narrow).toMatch(
      /\.share \.share__sticker \{\s*flex-direction: column;\s*gap: 2px;\s*padding: 0 7px;/,
    )
  })

  it('mientras arma el video no se apaga, aunque Quasar apague todo lo deshabilitado', () => {
    // El CSS global de Quasar pone `[disabled] { opacity: 0.6 !important }`.
    expect(SOURCE).toMatch(/&--building:disabled \{\s*opacity: 1 !important;\s*\}/)
  })
})

describe('SharePage.vue: los avisos sobre la pieza (fase 232)', () => {
  const CARD = SCRIPT.slice(
    SCRIPT.indexOf('const card = computed'),
    SCRIPT.indexOf('function leave'),
  )

  it('lo que falla en la galería o se pierde ofrece «Elegir otro», sin «Reintentar»', () => {
    expect(CARD).toContain(
      'if (media.failed.value) return { text: SHARE_COPY.mediaFailed, other: true }',
    )
    expect(CARD).toContain(
      'if (media.lost.value) return { text: SHARE_COPY.mediaLost, other: true }',
    )
  })

  it('el aviso del video solo ofrece «Reintentar» si es del armado', () => {
    expect(CARD).toContain('retry: buildFailed.value ? onShare : undefined')
    const share = SCRIPT.slice(SCRIPT.indexOf('async function shareVideoPiece'))
    expect(share).toContain('buildFailed.value = videoState.notice.value !== null')
  })

  it('no se corre nada de lugar: la tarjeta y el aviso de una línea flotan', () => {
    expect(TEMPLATE).toContain('<ShareNoticeCard')
    for (const [source, selector] of [
      [NOTICE_CARD, '.notice {'],
      [SOURCE, '&__flash {'],
    ] as const) {
      const rule = source.slice(source.indexOf(selector))
      expect(rule.slice(0, rule.indexOf('}'))).toContain('position: absolute')
    }
  })
})
