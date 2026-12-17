/**
 * Demonstracao visivel: Electron aberto + NFC-e com CNPJ + registro no Postgres Docker.
 *
 * Pre-requisitos:
 *   cd apps/api && docker compose up -d && npm run start:dev
 *   cd apps/desktop && npm run test:e2e:nfce-demo
 *
 * Variaveis opcionais:
 *   PDV_E2E_PAUSA_SECS=45   — segundos com a janela aberta apos autorizar (padrao 45)
 *   PDV_E2E_API_URL=http://localhost:3000
 *   E2E_PG_CONTAINER=api-postgres-1
 */
import { existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron } from '@playwright/test'
import { test, expect, type Page } from '@playwright/test'
import { entrarComOperadorPadrao } from './helpers-operador'
import {
  consultarNotaFiscalNoDocker,
  dockerPostgresDisponivel,
} from './helpers-postgres-docker'

const diretorioDesktop = join(__dirname, '../..')
const executavelMain = join(diretorioDesktop, 'out/main/index.js')
const CNPJ_TESTE = '11.222.333/0001-81'
const CNPJ_DIGITOS = '11222333000181'
const API_LOCAL = process.env.PDV_E2E_API_URL ?? 'http://localhost:3000'
const PAUSA_MS =
  Math.max(0, Number(process.env.PDV_E2E_PAUSA_SECS ?? 45)) * 1000

async function apiDisponivel(): Promise<boolean> {
  try {
    const resposta = await fetch(`${API_LOCAL}/health`, { signal: AbortSignal.timeout(3_000) })
    if (!resposta.ok) return false
    const corpo = (await resposta.json()) as { database?: string }
    return corpo.database === 'up'
  } catch {
    return false
  }
}

async function abrirAplicativo(diretorioDados: string) {
  return electron.launch({
    args: [executavelMain, `--user-data-dir=${diretorioDados}`],
    cwd: diretorioDesktop,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PDV_SYNC_API_URL: API_LOCAL,
      PDV_DISPOSITIVO_ID:
        process.env.PDV_DISPOSITIVO_ID ?? '11111111-1111-4111-8111-111111111111',
      PDV_DISPOSITIVO_SEGREDO:
        process.env.PDV_DISPOSITIVO_SEGREDO ?? 'dev-secret-jardins',
      PDV_SYNC_INTERVALO_MS: '2500',
    },
  })
}

async function garantirCaixaAberto(janela: Page) {
  await expect(janela.getByTestId('app-carregando')).toBeHidden({ timeout: 15_000 })
  await entrarComOperadorPadrao(janela)

  if (await janela.getByTestId('pagina-abertura-caixa').isVisible().catch(() => false)) {
    await janela.getByTestId('campo-saldo-inicial').fill('0,00')
    await janela.getByTestId('botao-abrir-caixa').click()
  }

  await expect(janela.getByTestId('pagina-caixa-atual')).toBeVisible({ timeout: 10_000 })
}

async function cadastrarProdutoComFiscal(janela: Page) {
  await janela.getByTestId('nav-produtos').click()
  await expect(janela.getByTestId('pagina-produtos')).toBeVisible()

  await janela.getByTestId('botao-toggle-categoria').click()
  await janela.getByTestId('campo-nome-categoria').fill('Bebidas demo NFC-e')
  await janela.getByTestId('botao-criar-categoria').click()
  await expect(janela.getByTestId('feedback-sucesso-produtos')).toBeVisible({
    timeout: 10_000,
  })

  await janela.getByTestId('botao-toggle-produto').click()
  await janela.getByTestId('campo-nome-produto').fill('Refrigerante demo CNPJ')
  await janela.getByTestId('campo-preco-produto').fill('12,00')
  await janela.getByTestId('campo-fiscal-ncm-produto').fill('22021000')
  await janela.getByTestId('campo-fiscal-cfop-produto').fill('5102')
  await janela.getByTestId('campo-fiscal-origem-produto').fill('0')
  await janela.getByTestId('campo-fiscal-csosn-produto').selectOption('102')
  await janela.getByTestId('campo-fiscal-pis-produto').fill('07')
  await janela.getByTestId('campo-fiscal-cofins-produto').fill('07')
  await janela.getByTestId('botao-criar-produto').click()
  await expect(janela.getByTestId('feedback-sucesso-produtos')).toBeVisible({
    timeout: 10_000,
  })
}

async function abrirMesaComUmItem(janela: Page) {
  await janela.getByTestId('nav-pedidos').click()
  await expect(janela.getByTestId('pagina-pedidos')).toBeVisible({ timeout: 15_000 })

  const numeroMesa = String(70 + Math.floor(Math.random() * 20))
  await janela.getByTestId('botao-cadastrar-mesas').click()
  await janela.getByTestId('campo-numero-inicial-mesa').fill(numeroMesa)
  await janela.getByTestId('campo-numero-final-mesa').fill(numeroMesa)
  await janela.getByTestId('botao-criar-mesas').click()
  await expect(janela.getByTestId('item-mesa')).toHaveCount(1)

  await janela.getByTestId('item-mesa').click()
  await janela.getByTestId('botao-abrir-mesa').click()
  await expect(janela.getByTestId('pagina-pedido-aberto')).toBeVisible({ timeout: 10_000 })

  await janela.getByTestId('botao-adicionar-item-painel').click()
  await janela.getByTestId('campo-categoria-produto-pedido').click()
  await janela.getByTestId('opcao-categoria-pedido').first().click()
  await janela.getByTestId('opcao-produto-pedido').first().click()
  await expect(janela.getByTestId('item-pedido')).toHaveCount(1)
  await janela.getByTestId('botao-fechar-adicionar-item').click()
}

async function pagarComNfceCnpj(janela: Page) {
  await janela.getByTestId('botao-abrir-pagamento').click()
  await expect(janela.getByTestId('modal-pagamento')).toBeVisible()
  await janela.getByTestId('campo-emitir-nfce').check()
  await janela.getByTestId('campo-cpf-nfce').fill(CNPJ_TESTE)
  await janela.getByTestId('campo-forma-pagamento').selectOption('PIX_MAQUINETA')
  await janela.getByTestId('botao-confirmar-pagamento').click()
}

async function obterPedidoIdFinalizado(janela: Page): Promise<string> {
  let pedidoId: string | null = null
  await expect
    .poll(
      async () => {
        pedidoId = await janela.evaluate(async () => {
          const itens = await window.pdv.pedidos.listarHistoricoPedidos({
            status: 'FINALIZADO',
          })
          return itens[0]?.pedido.id ?? null
        })
        return pedidoId
      },
      { timeout: 15_000 },
    )
    .not.toBeNull()
  return pedidoId!
}

test.describe('Demo NFC-e CNPJ (visual + Postgres Docker)', () => {
  test.describe.configure({ mode: 'serial' })
  test.setTimeout(300_000)

  test('abre o PDV, emite com CNPJ e valida documento_fiscal no Postgres', async () => {
    test.skip(!dockerPostgresDisponivel(), 'Postgres Docker (api-postgres-1) indisponivel')
    test.skip(!(await apiDisponivel()), `API indisponivel em ${API_LOCAL}`)

    const diretorioDados = join(tmpdir(), 'pdv-playwright-demo-cnpj')
    if (!existsSync(diretorioDados)) {
      mkdirSync(diretorioDados, { recursive: true })
    }

    const aplicativo = await abrirAplicativo(diretorioDados)
    const janela = await aplicativo.firstWindow()

    try {
      await garantirCaixaAberto(janela)
      await cadastrarProdutoComFiscal(janela)
      await abrirMesaComUmItem(janela)
      await pagarComNfceCnpj(janela)

      await expect(janela.getByTestId('modal-emissao-nfce')).toBeVisible({ timeout: 20_000 })
      await expect(janela.getByTestId('nfce-autorizada')).toBeVisible({ timeout: 120_000 })

      const pedidoId = await obterPedidoIdFinalizado(janela)

      await expect
        .poll(
          () => {
            const nota = consultarNotaFiscalNoDocker(pedidoId)
            return (
              nota?.status === 'AUTORIZADO' &&
              nota.fiscalCpfDestinatario === CNPJ_DIGITOS
            )
          },
          { timeout: 90_000, intervals: [2_000, 3_000, 5_000] },
        )
        .toBe(true)

      const notaAutorizada = consultarNotaFiscalNoDocker(pedidoId)
      expect(notaAutorizada).not.toBeNull()
      if (!notaAutorizada) {
        return
      }
      expect(notaAutorizada.chaveAcesso?.length).toBeGreaterThanOrEqual(44)

      // eslint-disable-next-line no-console
      console.log('\n--- Nota no Postgres (Docker) ---')
      // eslint-disable-next-line no-console
      console.log(`pedido_id: ${pedidoId}`)
      // eslint-disable-next-line no-console
      console.log(`status: ${notaAutorizada.status}`)
      // eslint-disable-next-line no-console
      console.log(`cnpj_destinatario: ${notaAutorizada.fiscalCpfDestinatario}`)
      // eslint-disable-next-line no-console
      console.log(`chave_acesso: ${notaAutorizada.chaveAcesso}`)
      // eslint-disable-next-line no-console
      console.log('Consulta: docker exec api-postgres-1 psql -U pdv -d pdv_jardins -c "SELECT status, chave_acesso FROM documento_fiscal ORDER BY criado_em DESC LIMIT 3"')
      // eslint-disable-next-line no-console

      if (PAUSA_MS > 0) {
        await janela.waitForTimeout(PAUSA_MS)
      }
    } finally {
      await aplicativo.close()
    }
  })
})