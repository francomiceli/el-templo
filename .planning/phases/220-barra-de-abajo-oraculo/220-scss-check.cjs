const fs = require('fs'); const path = require('path')
const { parse } = require('@vue/compiler-sfc'); const sass = require('sass')
let bad = 0
for (const f of process.argv.slice(2)) {
  const { descriptor } = parse(fs.readFileSync(f, 'utf8'), { filename: f })
  for (const s of descriptor.styles) {
    if (s.lang !== 'scss') continue
    try { sass.compileString(s.content, { loadPaths: [process.cwd()], silenceDeprecations: ['import','global-builtin','mixed-decls'], quietDeps: true, logger: sass.Logger.silent }); console.log('OK  ', f) }
    catch (e) { bad++; console.log('FAIL', f, String(e.message).split('\n')[0]) }
  }
}
process.exit(bad ? 1 : 0)
