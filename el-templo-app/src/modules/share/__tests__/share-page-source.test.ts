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

  it('el fondo sin foto es el relieve elegido, pasado al generador', () => {
    expect(SCRIPT).toContain('relief: relief.value')
    expect(SCRIPT).not.toContain('relief: DEFAULT_PIECE_RELIEF')
    expect(SCRIPT).toContain('ref<PieceRelief>(DEFAULT_PIECE_RELIEF)')
    expect(SCRIPT).toContain("from 'src/modules/share/piece-card-layout'")
  })

  it('vuelve a armar la imagen solo al cambiar la foto, el interruptor del código o el relieve', () => {
    expect(SCRIPT).toMatch(/watch\(\s*\[\s*photoState\.photo\s*,\s*withCode\s*,\s*relief\s*\]/)
  })

  it('el interruptor del código es un switch accesible', () => {
    expect(TEMPLATE).toContain('role="switch"')
    expect(TEMPLATE).toContain(':aria-checked="withCode"')
  })

  it('suelta la URL de objeto, la foto y la pieza pendiente al salir', () => {
    expect(SCRIPT).toContain('URL.revokeObjectURL')
    expect(SCRIPT).toContain('URL.createObjectURL')
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*photoState\.cleanup\(\)[\s\S]*\}\)/)
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*releaseImageUrl\(\)[\s\S]*\}\)/)
    expect(SCRIPT).toMatch(/onBeforeUnmount\(\(\) => \{[\s\S]*pieceStore\.clear\(\)[\s\S]*\}\)/)
  })

  it('descarta lo que llega tarde: armados viejos y todo lo posterior al desmontaje', () => {
    expect(SCRIPT).toContain('myTurn !== turn')
    expect(SCRIPT).toContain('disposed')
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
  const GROUP = TEMPLATE.slice(
    TEMPLATE.indexOf('SHARE_COPY.reliefGroup') - 200,
    TEMPLATE.indexOf('@click="chooseRelief(id)"') + 120,
  )

  it('hay un grupo accesible con el nombre del copy, solo cuando no hay foto', () => {
    expect(TEMPLATE).toContain(':aria-label="SHARE_COPY.reliefGroup"')
    expect(GROUP).toContain('role="group"')
    expect(GROUP).toContain('v-if="!photoState.photo.value"')
  })

  it('los chips recorren PIECE_RELIEF_IDS y muestran la etiqueta del relieve, sin nombres a mano', () => {
    expect(GROUP).toContain('v-for="id in PIECE_RELIEF_IDS"')
    expect(GROUP).toContain('PIECE_RELIEFS[id].label')
    expect(SOURCE).not.toMatch(/Las anillas|La barra|El templo/)
  })

  it('cada chip dice si está elegido, se puede probar por id y se frena mientras se comparte', () => {
    expect(GROUP).toContain(':aria-pressed="relief === id"')
    expect(GROUP).toContain(`:data-testid="'share-relief-' + id"`)
    expect(GROUP).toContain(':disabled="sharing"')
    expect(GROUP).toContain('@click="chooseRelief(id)"')
  })

  it('el grupo va debajo de la fila de la foto y arriba del selector de cámara o galería', () => {
    const photoRow = TEMPLATE.indexOf('data-testid="share-photo"')
    const group = TEMPLATE.indexOf('SHARE_COPY.reliefGroup')
    const picker = TEMPLATE.indexOf('pickPhoto(')
    expect(photoRow).toBeGreaterThan(-1)
    expect(group).toBeGreaterThan(photoRow)
    expect(picker).toBeGreaterThan(group)
  })

  it('elegir uno distinto lo asigna y lo guarda; el ya elegido (o compartiendo) no hace nada', () => {
    const body = SCRIPT.slice(SCRIPT.indexOf('function chooseRelief'))
    expect(body).toMatch(/id === relief\.value \|\| sharing\.value\) return/)
    expect(body.indexOf('relief.value = id')).toBeGreaterThan(body.indexOf('return'))
    expect(body).toContain('reliefStorage.save(id)')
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
    const assign = body.indexOf('relief.value = savedRelief')
    const settled = body.indexOf('await nextTick()')
    const ready = body.indexOf('context.value = loaded')
    const first = body.indexOf('await rebuild()')
    expect(assign).toBeGreaterThan(-1)
    expect(settled).toBeGreaterThan(assign)
    expect(ready).toBeGreaterThan(settled)
    expect(first).toBeGreaterThan(ready)
    expect(body.match(/rebuild\(\)/g)).toHaveLength(1)
  })
})

describe('SharePage.vue: si la pieza no se puede armar, error y «Reintentar» (UAT 15)', () => {
  const rebuildBody = SCRIPT.slice(
    SCRIPT.indexOf('async function rebuild'),
    SCRIPT.indexOf('watch([photoState.photo'),
  )
  const FAIL_BLOCK = TEMPLATE.slice(TEMPLATE.indexOf('v-else-if="composeFailed"'))

  it('el rechazo del compositor (relieve, logo o foto) marca el error y no deja imagen vieja', () => {
    const catchBlock = rebuildBody.slice(rebuildBody.indexOf('catch (err: unknown)'))
    expect(catchBlock).toContain('log.error(')
    expect(catchBlock).toContain('setImage(null)')
    expect(catchBlock).toContain('composeFailed.value = true')
    // Nada se traga en silencio: el armado no tiene otro catch ni deja pasar la pieza sin recursos.
    expect(rebuildBody.match(/catch/g)).toHaveLength(1)
  })

  it('muestra el texto de error con «Reintentar», que vuelve a armar la pieza', () => {
    expect(FAIL_BLOCK).toContain('SHARE_COPY.composeError')
    expect(FAIL_BLOCK).toMatch(/@click="rebuild"[^>]*>\s*\{\{ SHARE_COPY\.retry \}\}/)
    // Al reintentar se baja el error y se vuelve a pedir la imagen con la misma pieza.
    expect(rebuildBody).toContain('composeFailed.value = false')
    expect(rebuildBody).toContain('composePieceCard(')
  })
})

describe('SharePage.vue: compartir solo el link cuando la imagen falla', () => {
  const FAIL_BLOCK = TEMPLATE.slice(TEMPLATE.indexOf('v-else-if="composeFailed"'))

  it('el botón vive en el estado de error de la imagen y solo si hay link', () => {
    expect(FAIL_BLOCK).toContain('data-testid="share-link-only"')
    expect(FAIL_BLOCK).toContain('v-if="context?.shareUrl"')
    expect(FAIL_BLOCK).toContain('@click="onShareLink"')
    expect(FAIL_BLOCK).toContain('SHARE_COPY.shareLinkOnly')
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
    // La foto, la cámara/galería del video y el armado del video (fase 229): los tres anotan solo la pieza.
    expect(calls).toHaveLength(3)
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
