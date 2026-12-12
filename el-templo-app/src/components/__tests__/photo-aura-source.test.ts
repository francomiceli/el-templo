import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 220.1 (plan 05, D-12, D-13, UI-SPEC §2): el "+5" de la foto en Mi Templo y en Perfil. No hay
// @vue/test-utils (y no se instala), así que se leen los .vue como texto (mismo método que
// encuentro-card-source). La plantilla se compara con los espacios colapsados y sin comentarios.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripHtmlComments(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, '')
}

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

interface Sfc {
  template: string
  script: string
  style: string
}

function split(source: string): Sfc {
  const scriptStart = source.indexOf('<script')
  const styleStart = source.indexOf('<style')
  return {
    template: stripHtmlComments(source.slice(0, scriptStart)).replace(/\s+/g, ' '),
    script: stripCodeComments(source.slice(scriptStart, styleStart)),
    style: stripCodeComments(source.slice(styleStart)),
  }
}

const HEADER = split(read('../MiTemploHeader.vue'))
const AVATAR = split(read('../MemberAvatar.vue'))
const PROFILE = split(read('../../pages/ProfilePage.vue'))

/** Etiqueta de apertura (hasta su `>`) que contiene `marker`. */
function openingTag(text: string, marker: string): string {
  const at = text.indexOf(marker)
  expect(at, `no se encontró ${marker}`).toBeGreaterThanOrEqual(0)
  return text.slice(text.lastIndexOf('<', at), text.indexOf('>', at) + 1)
}

/** Verdadero si cada texto aparece en `text`, uno después del otro (por posición). */
function inOrder(text: string, parts: string[]): boolean {
  let cursor = -1
  for (const part of parts) {
    const at = text.indexOf(part, cursor + 1)
    if (at < 0) return false
    cursor = at
  }
  return true
}

describe('MiTemploHeader: el +5 en el círculo de la foto (lectura del .vue)', () => {
  it('el script toma el Aura de la foto del store y la usa en la línea de abajo y en el botón', () => {
    expect(HEADER.script).toMatch(
      /const photoAura = computed\(\(\) => userStore\.profilePhotoAura\)/,
    )
    // Dentro de la llamada a headerSubline (no vale el que va a photoButtonAria).
    const call = HEADER.script.slice(
      HEADER.script.indexOf('headerSubline({'),
      HEADER.script.indexOf('})', HEADER.script.indexOf('headerSubline({')),
    )
    expect(call).toContain('photoAura: photoAura.value')
    expect(HEADER.script).toContain('photoButtonAria(')
    expect(HEADER.script).toMatch(
      /import \{[^}]*\bphotoButtonAria\b[^}]*\} from 'src\/utils\/photo-aura-hint'/,
    )
  })

  it('el círculo vacío es decorativo y suma la clase del +5 atada a photoAura', () => {
    const tag = openingTag(HEADER.template, 'class="mth__photo-empty"')
    expect(tag).toContain('aria-hidden="true"')
    expect(tag).toMatch(/:class="\{[^}]*'mth__photo-empty--aura': photoAura !== null[^}]*\}"/)
  })

  it('el número sale de photoAura y ningún "+" con un dígito escrito a mano', () => {
    expect(HEADER.template).toContain('+{{ photoAura }}')
    expect(HEADER.template).not.toMatch(/\+\s*\d/)
  })

  it('el +5 va solo (sin insignia de cámara); el ícono add_a_photo queda en la rama v-else', () => {
    const empty = HEADER.template.slice(
      HEADER.template.indexOf('class="mth__photo-empty"'),
      HEADER.template.indexOf('</button>', HEADER.template.indexOf('class="mth__photo-empty"')),
    )
    expect(empty).not.toContain('photo_camera')
    expect(HEADER.template).not.toContain('mth__photo-cam')
    expect(
      inOrder(empty, [
        `<span v-if="photoAura !== null" class="mth__photo-plus">`,
        'v-else',
        'add_a_photo',
      ]),
    ).toBe(true)
  })

  it('el nombre del botón sale de photoButtonAria y no queda ningún texto repetido a mano', () => {
    expect(HEADER.script).not.toContain('Subí tu foto de perfil')
    expect(HEADER.template).not.toContain('Subí tu foto de perfil')
  })

  it('estilos: gris oscuro punteado con el número en dorado, y no se mueve', () => {
    const from = HEADER.style.indexOf('&__photo-empty--aura')
    const to = HEADER.style.indexOf('&__text {')
    expect(from).toBeGreaterThanOrEqual(0)
    expect(to).toBeGreaterThan(from)
    const styles = HEADER.style.slice(from, to)
    // Franco, 2026-12-12: círculo gris oscuro con borde punteado («que dé sensación de falta»).
    const aura = styles.slice(0, styles.indexOf('}'))
    expect(aura).toContain('dashed')
    expect(aura).toContain('$pd-ink-2')
    expect(aura).toContain('$pd-gold-bright')
    expect(styles).not.toContain('animation')
    expect(styles).not.toContain('transition')
    expect(styles).not.toContain('@keyframes')
    expect(styles).not.toMatch(/blue|azul/i)
  })

  it('ni el botón de la foto ni el encabezado recortan la insignia que se sale 4 px', () => {
    const root = HEADER.style.indexOf('.mth {')
    const photo = HEADER.style.indexOf('&__photo {')
    const empty = HEADER.style.indexOf('&__photo-empty {')
    expect(root).toBeGreaterThanOrEqual(0)
    expect(photo).toBeGreaterThan(root)
    expect(empty).toBeGreaterThan(photo)
    // El encabezado y el botón de la foto: del `.mth {` hasta el círculo vacío.
    expect(HEADER.style.slice(root, empty)).not.toContain('overflow')
  })
})

describe('MemberAvatar: la variante con el Aura (lectura del .vue)', () => {
  it('la prop auraHint vale null por defecto', () => {
    expect(AVATAR.script).toMatch(/auraHint\?: number \| null/)
    expect(AVATAR.script).toMatch(/withDefaults\([\s\S]*auraHint: null/)
  })

  it('el número se dibuja decorativo, entre la imagen y las iniciales', () => {
    const tag = openingTag(AVATAR.template, 'class="member-avatar__aura"')
    expect(tag).toContain('v-else-if="auraHint !== null"')
    expect(tag).toContain('aria-hidden="true"')
    expect(AVATAR.template).toContain('+{{ auraHint }}')
    expect(AVATAR.template).not.toMatch(/\+\s*\d/)
    expect(
      inOrder(AVATAR.template, [
        'v-if="showImage"',
        'class="member-avatar__aura"',
        'class="member-avatar__initials"',
      ]),
    ).toBe(true)
  })

  it('la raíz suma member-avatar--aura solo sin imagen y con auraHint', () => {
    expect(AVATAR.template).toMatch(/'member-avatar--aura': !showImage && auraHint !== null/)
  })

  it('en los estilos, &--aura va DESPUÉS de &--initials (si no, el terracota de las iniciales lo pisa)', () => {
    const initials = AVATAR.style.indexOf('&--initials')
    const aura = AVATAR.style.indexOf('&--aura')
    expect(initials).toBeGreaterThanOrEqual(0)
    expect(aura).toBeGreaterThan(initials)
    const block = AVATAR.style.slice(aura)
    expect(block).toContain('$pd-gold')
    expect(block).toContain('$pd-aura-deep')
  })
})

describe('ProfilePage: el avatar del encabezado con el +5 (lectura del .vue)', () => {
  it('el MemberAvatar del encabezado lleva :aura-hint="photoAura" y conserva la insignia', () => {
    const tag = openingTag(PROFILE.template, ':size="64"')
    expect(tag).toContain('<MemberAvatar')
    expect(tag).toContain(':aura-hint="photoAura"')
    expect(tag).toContain(':badge="avatarBadge"')
  })

  it('el script toma el Aura de la foto del store y arma el nombre del botón con photoButtonAria', () => {
    expect(PROFILE.script).toMatch(
      /const photoAura = computed\(\(\) => userStore\.profilePhotoAura\)/,
    )
    expect(PROFILE.script).toContain('photoButtonAria(')
    expect(PROFILE.script).toMatch(
      /import \{[^}]*\bphotoButtonAria\b[^}]*\} from 'src\/utils\/photo-aura-hint'/,
    )
    expect(PROFILE.script).not.toContain('Subí tu foto de perfil')
  })

  it('solo el avatar del encabezado recibe aura-hint', () => {
    expect(PROFILE.template.match(/:aura-hint=/g) ?? []).toHaveLength(1)
    expect(PROFILE.template).not.toMatch(/\+\s*\d/)
  })
})
