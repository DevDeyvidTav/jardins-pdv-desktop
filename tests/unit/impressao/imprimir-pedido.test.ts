import { describe, expect, it, vi } from 'vitest'
import { REGRA_PRECIFICACAO_PIZZA } from '../../../src/shared/types/pizza'
import { TIPO_DOCUMENTO_IMPRESSAO } from '../../../src/shared/types/impressao'
import { CODIGOS_ERRO_IMPRESSAO } from '../../../src/main/modules/impressao/errors/erros-impressao'
import { criarImprimirPedido } from '../../../src/main/modules/impressao/use-cases/imprimir-pedido'
import { CODIGOS_ERRO_PEDIDOS, ErroPedidos } from '../../../src/main/modules/pedidos/errors/erros-pedidos'

const agora = '2026-08-17T22:40:00.000Z'

const resumo = {
  pedido: {
    id: 'ped-1',
    referencia: 59,
    sessaoCaixaId: 'cx-1',
    mesaId: 'mesa-1',
    clienteId: null,
    mesaAgrupamentoId: null,
    tipo: 'MESA' as const,
    status: 'ABERTO' as const,
    subtotalCentavos: 5000,
    descontoCentavos: 0,
    descontoItensCentavos: 0,
    descontoPedidoCentavos: 0,
    taxaEntregaCentavos: 0,
    totalCentavos: 5000,
    valorPagoCentavos: 0,
    valorCortesiaCentavos: 0,
    valorRestanteCentavos: 5000,
    criadoEm: agora,
    atualizadoEm: agora,
    finalizadoEm: null,
    canceladoEm: null,
    motivoCancelamento: null,
    fiscalSolicitado: false,
    fiscalCpfDestinatario: null,
  },
  itens: [
    {
      id: 'item-1',
      pedidoId: 'ped-1',
      produtoId: 'prod-1',
      tipo: 'PRODUTO' as const,
      produtoNome: 'Combo 2',
      quantidade: 1,
      precoUnitarioCentavos: 5000,
      subtotalCentavos: 5000,
      descontoCentavos: 0,
      totalCentavos: 5000,
      observacao: null,
      criadoEm: agora,
      atualizadoEm: agora,
      canceladoEm: null,
      motivoCancelamento: null,
      fiscalNcm: null,
      fiscalCfop: null,
      fiscalIcmsOrigem: null,
      fiscalIcmsCsosn: null,
      fiscalPisCst: null,
      fiscalCofinsCst: null,
    },
  ],
  entrega: null,
  divisao: null,
}

const mesaMock = { buscarPorId: () => ({ numero: 1 }) } as never
const pagamentoMock = { listarPorPedido: () => [] } as never

function consultarCategoria(produtoId: string): string | null {
  if (produtoId === 'prod-bebida') {
    return 'Bebidas'
  }

  return 'Pratos'
}

function itemBebida() {
  return {
    id: 'item-bebida',
    pedidoId: 'ped-1',
    produtoId: 'prod-bebida',
    tipo: 'PRODUTO' as const,
    produtoNome: 'Coca-Cola',
    quantidade: 2,
    precoUnitarioCentavos: 800,
    subtotalCentavos: 1600,
    descontoCentavos: 0,
    totalCentavos: 1600,
    observacao: null,
    criadoEm: agora,
    atualizadoEm: agora,
    canceladoEm: null,
    motivoCancelamento: null,
    fiscalNcm: null,
    fiscalCfop: null,
    fiscalIcmsOrigem: null,
    fiscalIcmsCsosn: null,
    fiscalPisCst: null,
    fiscalCofinsCst: null,
  }
}

function itemPizzaFrango(itemId: string, enviadoCozinhaEm: string | null = null) {
  return {
    id: itemId,
    pedidoId: 'ped-1',
    produtoId: null,
    tipo: 'PIZZA' as const,
    produtoNome: 'Pizza G',
    quantidade: 1,
    precoUnitarioCentavos: 6500,
    subtotalCentavos: 6500,
    descontoCentavos: 0,
    totalCentavos: 6500,
    observacao: 'sem cebola',
    criadoEm: agora,
    atualizadoEm: agora,
    canceladoEm: null,
    motivoCancelamento: null,
    enviadoCozinhaEm,
    fiscalNcm: '19059090',
    fiscalCfop: '5102',
    fiscalIcmsOrigem: 0,
    fiscalIcmsCsosn: '102',
    fiscalPisCst: '07',
    fiscalCofinsCst: '07',
    pizza: {
      id: `pizza-${itemId}`,
      pedidoItemId: itemId,
      pizzaCategoriaId: 'pizza-cat-tradicional',
      pizzaTamanhoId: 'pizza-tamanho-g',
      regraPrecificacaoSnapshot: REGRA_PRECIFICACAO_PIZZA.MAIOR_SABOR,
      valorCalculadoCentavos: 6500,
      observacao: 'sem cebola',
      categoriaNomeSnapshot: 'Tradicional',
      tamanhoNomeSnapshot: 'G',
      sabores: [
        {
          id: `sabor-${itemId}`,
          pizzaSaborId: 'sabor-frango',
          saborNomeSnapshot: 'Frango',
          valorSaborSnapshotCentavos: 6500,
          ordem: 1,
        },
      ],
    },
  }
}

describe('imprimirPedido', () => {
  it('imprime conta do pedido com precos', () => {
    const enviar = vi.fn()
    const imprimir = criarImprimirPedido(
      () => resumo,
      enviar,
      mesaMock,
      pagamentoMock,
    )

    const resultado = imprimir({ pedidoId: 'ped-1' }, TIPO_DOCUMENTO_IMPRESSAO.CONTA)

    expect(enviar).toHaveBeenCalledOnce()
    expect(resultado.impresso).toBe(true)
    expect(resultado.texto).toContain('CONTA')
    expect(resultado.texto).toContain('Combo 2')
    expect(resultado.texto).toContain('Mesa 1')
    expect(resultado.texto).toMatch(/50,00/)
  })

  it('imprime comanda sem precos', () => {
    const imprimir = criarImprimirPedido(
      () => resumo,
      vi.fn(),
      mesaMock,
      pagamentoMock,
      consultarCategoria,
    )

    const resultado = imprimir({ pedidoId: 'ped-1' }, TIPO_DOCUMENTO_IMPRESSAO.COMANDA)

    expect(resultado.texto).toContain('COZINHA')
    expect(resultado.texto).toContain('NOVO')
    expect(resultado.texto).toContain('COMBO 2')
    expect(resultado.texto).not.toMatch(/R\$/)
  })

  it('omite bebidas na comanda e mantem na conta', () => {
    const resumoComBebida = {
      ...resumo,
      itens: [...resumo.itens, itemBebida()],
    }
    const enviar = vi.fn()
    const imprimir = criarImprimirPedido(
      () => resumoComBebida,
      enviar,
      mesaMock,
      pagamentoMock,
      consultarCategoria,
    )

    const comanda = imprimir({ pedidoId: 'ped-1' }, TIPO_DOCUMENTO_IMPRESSAO.COMANDA)
    const conta = imprimir({ pedidoId: 'ped-1' }, TIPO_DOCUMENTO_IMPRESSAO.CONTA)

    expect(comanda.texto).toContain('NOVO')
    expect(comanda.texto).toContain('COMBO 2')
    expect(comanda.texto).not.toContain('COCA-COLA')
    expect(conta.texto).toContain('Combo 2')
    expect(conta.texto).toContain('Coca-Cola')
    expect(enviar).toHaveBeenCalledTimes(2)
  })

  it('mantem itens identicos separados quando entram juntos na mesma comanda', () => {
    const marcar = vi.fn()
    const imprimir = criarImprimirPedido(
      () => ({
        ...resumo,
        itens: [itemPizzaFrango('pizza-1'), itemPizzaFrango('pizza-2')],
      }),
      vi.fn(),
      mesaMock,
      pagamentoMock,
      consultarCategoria,
      undefined,
      undefined,
      undefined,
      marcar,
    )

    const resultado = imprimir({ pedidoId: 'ped-1' }, TIPO_DOCUMENTO_IMPRESSAO.COMANDA)

    expect(resultado.texto.match(/1x PIZZA G/g)).toHaveLength(2)
    expect(resultado.texto.match(/^NOVO$/gm)).toHaveLength(2)
    expect(resultado.texto).not.toContain('2x PIZZA G')
    expect(resultado.texto).toContain('OBS: sem cebola')
    expect(marcar).toHaveBeenCalledWith(['pizza-1', 'pizza-2'])
  })

  it('nao imprime comanda quando o pedido so tem bebidas', () => {
    const imprimir = criarImprimirPedido(
      () => ({ ...resumo, itens: [itemBebida()] }),
      vi.fn(),
      mesaMock,
      pagamentoMock,
      consultarCategoria,
    )

    expect(() =>
      imprimir({ pedidoId: 'ped-1' }, TIPO_DOCUMENTO_IMPRESSAO.COMANDA),
    ).toThrowError(/Bebidas nao saem na comanda/)
  })

  it('falha sem itens ativos', () => {
    const imprimir = criarImprimirPedido(
      () => ({ ...resumo, itens: [] }),
      vi.fn(),
      { buscarPorId: () => null } as never,
      { listarPorPedido: () => [] } as never,
    )

    expect(() =>
      imprimir({ pedidoId: 'ped-1' }, TIPO_DOCUMENTO_IMPRESSAO.CONTA),
    ).toThrowError(/nao tem itens/)
  })

  it('imprime apenas o item novo quando um igual ja foi enviado antes', () => {
    const marcar = vi.fn()
    const itemEnviado = itemPizzaFrango('pizza-enviada', agora)
    const itemNovo = itemPizzaFrango('pizza-nova')
    const comboJaEnviado = { ...resumo.itens[0]!, enviadoCozinhaEm: agora }
    const imprimir = criarImprimirPedido(
      () => ({ ...resumo, itens: [comboJaEnviado, itemEnviado, itemNovo] }),
      vi.fn(),
      mesaMock,
      pagamentoMock,
      consultarCategoria,
      undefined,
      undefined,
      undefined,
      marcar,
    )

    const resultado = imprimir({ pedidoId: 'ped-1' }, TIPO_DOCUMENTO_IMPRESSAO.COMANDA)

    expect(resultado.texto.match(/1x PIZZA G/g)).toHaveLength(1)
    expect(resultado.texto.match(/^NOVO$/gm)).toHaveLength(1)
    expect(resultado.texto).not.toContain('2x PIZZA G')
    expect(resultado.texto).not.toContain('COMBO 2')
    expect(resultado.texto).toContain('OBS: sem cebola')
    expect(marcar).toHaveBeenCalledWith(['pizza-nova'])
  })

  it('nao reimprime comanda quando todos os itens da cozinha ja foram enviados', () => {
    const imprimir = criarImprimirPedido(
      () => ({
        ...resumo,
        itens: [{ ...resumo.itens[0]!, enviadoCozinhaEm: agora }],
      }),
      vi.fn(),
      mesaMock,
      pagamentoMock,
      consultarCategoria,
    )

    expect(() =>
      imprimir({ pedidoId: 'ped-1' }, TIPO_DOCUMENTO_IMPRESSAO.COMANDA),
    ).toThrowError(/itens novos para a cozinha/)
  })

  it('converte pedido inexistente em erro de impressao', () => {
    const imprimir = criarImprimirPedido(
      () => {
        throw new ErroPedidos(CODIGOS_ERRO_PEDIDOS.PEDIDO_NAO_ENCONTRADO, 'Pedido nao encontrado.')
      },
      vi.fn(),
      { buscarPorId: () => null } as never,
      { listarPorPedido: () => [] } as never,
    )

    try {
      imprimir({ pedidoId: 'x' }, TIPO_DOCUMENTO_IMPRESSAO.CONTA)
      throw new Error('deveria ter falhado')
    } catch (erro) {
      expect(erro).toMatchObject({ codigo: CODIGOS_ERRO_IMPRESSAO.PEDIDO_NAO_ENCONTRADO })
    }
  })
})
