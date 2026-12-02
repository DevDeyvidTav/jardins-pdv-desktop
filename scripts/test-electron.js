/**
 * Roda o vitest dentro do runtime do Electron (ELECTRON_RUN_AS_NODE).
 *
 * O better-sqlite3 do projeto e compilado para o Electron (`npm run rebuild:native`).
 * Com o Node do terminal, a ABI e outra e os testes de banco falham com
 * NODE_MODULE_VERSION. Aqui usamos o mesmo binario do app, sem recompilar nada.
 *
 * Uso: npm run test:electron -- [argumentos do vitest, ex.: tests/unit/pedidos]
 */
const { spawnSync } = require('node:child_process')
const path = require('node:path')

const raiz = path.resolve(__dirname, '..')
const electron = require('electron')
const vitest = path.join(raiz, 'node_modules', 'vitest', 'vitest.mjs')
const argumentos = process.argv.slice(2)
const comando = argumentos.length > 0 && argumentos[0].startsWith('-') ? argumentos : ['run', ...argumentos]

const resultado = spawnSync(electron, [vitest, ...comando], {
  cwd: raiz,
  stdio: 'inherit',
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
})

process.exit(resultado.status ?? 1)
