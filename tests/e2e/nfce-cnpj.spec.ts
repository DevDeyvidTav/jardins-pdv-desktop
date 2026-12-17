import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron } from '@playwright/test'
import { test, expect, type Page } from '@playwright/test'
import { entrarComOperadorPadrao } from './helpers-operador'

const diretorioDesktop = join(__dirname, '../..')
const executavelMain = join(diretorioDesktop, 'out/main/index.js')
const CNPJ_TESTE = '11.222.333/0001-81'
const CNPJ_DIGITOS = '11222333000181'
const API_LOCAL = process.env.PDV_E2E_API_URL ?? 'http://localhost:3000'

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

async function abrirAplicativo(diretorioDados: string, comSync = false) {
  return electron.launch({
    args: [executavelMain, `--user-data-dir=${diretorioDados}`],
    cwd: diretorioDesktop,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      ...(comSync
        ? {
            PDV_SYNC_API_URL: API_LOCAL,
            PDV_DISPOSITIVO_ID:
              process.env.PDV_DISPOSITIVO_ID ?? '11111111-1111-4111-8111-111111111111',
            PDV_DISPOSITIVO_SEGREDO:
              process.env.PDV_DISPOSITIVO_SEGREDO ?? 'dev-secret-jardins',
            PDV_SYNC_INTERVALO_MS: '3000',
          }
        : {}),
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
  await janela.getByTestId('campo-nome-categoria').fill('Bebidas E2E')
  await janela.getByTestId('botao-criar-categoria').click()
  await expect(janela.getByTestId('feedback-sucesso-produtos')).toBeVisible({
    timeout: 10_000,
  })

  await janela.getByTestId('botao-toggle-produto').click()
  await janela.getByTestId('campo-nome-produto').fill('Refrigerante NFC-e')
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

  await janela.getByTestId('botao-cadastrar-mesas').click()
  await janela.getByTestId('campo-numero-inicial-mesa').fill('88')
  await janela.getByTestId('campo-numero-final-mesa').fill('88')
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
  await expect(janela.getByTestId('modal-adicionar-item')).toBeHidden()
}

async function pagarComNfceCnpj(janela: Page) {
  await janela.getByTestId('botao-abrir-pagamento').click()
  await expect(janela.getByTestId('modal-pagamento')).toBeVisible()

  await janela.getByTestId('campo-emitir-nfce').check()
  await janela.getByTestId('campo-cpf-nfce').fill(CNPJ_TESTE)
  await expect(janela.getByTestId('aviso-documento-nota')).toBeHidden()

  await janela.getByTestId('campo-forma-pagamento').selectOption('PIX_MAQUINETA')
  await janela.getByTestId('botao-confirmar-pagamento').click()
}

test.describe('NFC-e com CNPJ', () => {
  test('persiste CNPJ ao confirmar pagamento sem depender do resumo desatualizado', async () => {
    const diretorioDados = mkdtempSync(join(tmpdir(), 'pdv-e2e-cnpj-'))

    try {
      const aplicativo = await abrirAplicativo(diretorioDados)
      const janela = await aplicativo.firstWindow()

      await garantirCaixaAberto(janela)
      await cadastrarProdutoComFiscal(janela)
      await abrirMesaComUmItem(janela)
      await pagarComNfceCnpj(janela)

      await expect(janela.getByTestId('modal-emissao-nfce')).toBeVisible({ timeout: 15_000 })

      await expect
        .poll(async () => {
          return janela.evaluate(async () => {
            const itens = await window.pdv.pedidos.listarHistoricoPedidos({
              status: 'FINALIZADO',
            })
            const pedidoId = itens[0]?.pedido.id
            if (!pedidoId) return null
            const resumo = await window.pdv.pedidos.obterResumoPedido({ pedidoId })
            return resumo.pedido.fiscalCpfDestinatario
          })
        })
        .toBe(CNPJ_DIGITOS)

      await aplicativo.close()
    } finally {
      try {
        rmSync(diretorioDados, { recursive: true, force: true })
      } catch {
        // lock do userData no Windows
      }
    }
  })

  test('tenta emitir NFC-e com CNPJ via API local e Focus homologacao', async () => {
    const apiOk = await apiDisponivel()
    test.skip(!apiOk, `API indisponivel em ${API_LOCAL}`)

    test.setTimeout(180_000)

    const diretorioDados = mkdtempSync(join(tmpdir(), 'pdv-e2e-cnpj-emit-'))

    try {
      const aplicativo = await abrirAplicativo(diretorioDados, true)
      const janela = await aplicativo.firstWindow()

      await garantirCaixaAberto(janela)
      await cadastrarProdutoComFiscal(janela)
      await abrirMesaComUmItem(janela)
      await pagarComNfceCnpj(janela)

      await expect(janela.getByTestId('modal-emissao-nfce')).toBeVisible({ timeout: 15_000 })

      const autorizada = janela.getByTestId('nfce-autorizada')
      const rejeitada = janela.getByTestId('nfce-rejeitada')

      await expect(autorizada.or(rejeitada)).toBeVisible({ timeout: 120_000 })

      if (await rejeitada.isVisible()) {
        const texto = await rejeitada.innerText()
        expect(false, `NFC-e rejeitada na homologacao: ${texto}`).toBe(true)
      }

      await expect(autorizada).toBeVisible()

      await aplicativo.close()
    } finally {
      try {
        rmSync(diretorioDados, { recursive: true, force: true })
      } catch {
        // lock do userData no Windows
      }
    }
  })
})