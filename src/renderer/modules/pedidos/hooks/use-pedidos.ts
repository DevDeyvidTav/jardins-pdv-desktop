import { useCallback, useEffect, useState } from 'react'
import type { Mesa, PedidoMesaMovimentacao, ResumoMesaAgrupamento } from '@shared/types/mesa'
import type {
  CriarPedidoDeliveryEntrada,
  FiltroStatusHistoricoPedido,
  ItemDeliveryAberto,
  ItemHistoricoPedido,
  Pedido,
  ResumoPedido,
} from '@shared/types/pedido'
import { FILTRO_STATUS_HISTORICO_PEDIDO } from '@shared/types/filtro-historico-pedido'
import type { ProdutoComCategoria } from '@shared/types/produto'
import type { CategoriaProduto } from '@shared/types/categoria-produto'
import type { Cliente } from '@shared/types/cliente'
import type { FormaPagamento, PagamentoInformado } from '@shared/types/pagamento-pedido'
import type {
  CriarParteDivisaoEntrada,
  PedidoDivisaoMovimentacao,
} from '@shared/types/divisao-conta'
import type { SessaoCaixa } from '@shared/types/sessao-caixa'
import { STATUS_MESA, TIPO_USO_MESA, type TipoUsoMesa } from '@shared/types/mesa'
import {
  FILTROS_STATUS_MESA,
  type FiltroStatusMesa,
} from '../constants/mesa-status-cores'
import { extrairMensagemErroIpc } from '@shared/utils/erro-ipc'

export type AbaPedidos = 'mesas' | 'historico'

export interface UsePedidosResultado {
  mesas: Mesa[]
  mesaSelecionada: Mesa | null
  filtroStatusMesas: FiltroStatusMesa
  pedidosAbertos: Pedido[]
  resumoPedido: ResumoPedido | null
  produtosAtivos: ProdutoComCategoria[]
  categoriasAtivas: CategoriaProduto[]
  sessaoCaixa: SessaoCaixa | null
  carregando: boolean
  carregandoPedido: boolean
  exibirFormularioItem: boolean
  exibirCadastroMesas: boolean
  abaAtiva: AbaPedidos
  historicoPedidos: ItemHistoricoPedido[]
  historicoPedidoSelecionadoId: string | null
  filtroHistoricoStatus: FiltroStatusHistoricoPedido
  filtroHistoricoFormaPagamento: FormaPagamento | ''
  erro: string | null
  sucesso: string | null
  criarMesasPorIntervalo: (
    numeroInicial: number,
    numeroFinal: number,
    tipoUso?: TipoUsoMesa,
  ) => Promise<boolean>
  excluirSequenciaMesas: (
    numeroInicial: number,
    numeroFinal: number,
    tipoUso: TipoUsoMesa,
  ) => Promise<boolean>
  abrirPedidoMesa: (mesaId: string) => Promise<boolean>
  abrirPedidoBalcao: () => Promise<boolean>
  criarPedidoDelivery: (entrada: CriarPedidoDeliveryEntrada) => Promise<boolean>
  selecionarDelivery: (pedidoId: string) => Promise<boolean>
  deliveriesAbertos: ItemDeliveryAberto[]
  taxaEntregaPadraoCentavos: number
  definirTaxaEntregaPadrao: (taxaCentavos: number) => Promise<boolean>
  selecionarMesaNoGrid: (mesa: Mesa) => Promise<void>
  abrirPedidoDaMesaSelecionada: () => Promise<boolean>
  adicionarItem: (
    produtoId: string,
    quantidade: number,
    observacao?: string,
  ) => Promise<boolean>
  adicionarPizza: (
    tamanhoId: string,
    saborIds: string[],
    observacao?: string,
  ) => Promise<boolean>
  alterarQuantidadeItem: (itemId: string, quantidade: number) => Promise<boolean>
  definirObservacaoItem: (itemId: string, observacao: string) => Promise<boolean>
  removerItem: (itemId: string, motivoCancelamento?: string) => Promise<boolean>
  aplicarDescontoPedido: (descontoCentavos: number, motivoDesconto?: string) => Promise<boolean>
  cancelarPedido: (motivoCancelamento: string) => Promise<boolean>
  excluirPedido: () => Promise<boolean>
  registrarPagamento: (pagamento: PagamentoInformado) => Promise<boolean>
  atualizarSolicitacaoFiscal: (solicitado: boolean, cpf: string) => Promise<boolean>
  emissaoNfcePedidoId: string | null
  fecharEmissaoNfce: () => void
  criarDivisaoConta: (partes: CriarParteDivisaoEntrada[]) => Promise<boolean>
  registrarPagamentoParte: (
    parteId: string,
    pagamento: PagamentoInformado,
  ) => Promise<boolean>
  cancelarDivisaoConta: (motivo?: string) => Promise<boolean>
  definirFiltroStatusMesas: (filtro: FiltroStatusMesa) => void
  definirAbaAtiva: (aba: AbaPedidos) => void
  definirFiltroHistoricoStatus: (status: FiltroStatusHistoricoPedido) => void
  definirFiltroHistoricoFormaPagamento: (forma: FormaPagamento | '') => void
  selecionarHistoricoPedido: (item: ItemHistoricoPedido) => Promise<void>
  abrirFormularioItem: () => void
  fecharFormularioItem: () => void
  alternarCadastroMesas: () => void
  limparSelecaoMesa: () => void
  recarregar: () => Promise<void>
  recarregarPedido: (pedidoId: string) => Promise<unknown>
  limparFeedback: () => void
  transferirPedidoMesa: (mesaDestinoId: string, motivo: string) => Promise<boolean>
  agruparMesasPedido: (mesaIds: string[], motivo?: string) => Promise<boolean>
  encerrarAgrupamentoManual: (observacao?: string) => Promise<boolean>
  resumoAgrupamento: ResumoMesaAgrupamento | null
  historicoMovimentacaoPedido: PedidoMesaMovimentacao[]
  historicoDivisaoConta: PedidoDivisaoMovimentacao[]
  clientes: Cliente[]
  vincularClientePedido: (clienteId: string | null) => Promise<boolean>
}

function extrairMensagemErro(causa: unknown): string {
  return extrairMensagemErroIpc(causa)
}

export function usePedidos(): UsePedidosResultado {
  const [mesas, setMesas] = useState<Mesa[]>([])
  const [mesaSelecionada, setMesaSelecionada] = useState<Mesa | null>(null)
  const [filtroStatusMesas, setFiltroStatusMesas] = useState<FiltroStatusMesa>(
    FILTROS_STATUS_MESA.TODAS,
  )
  const [pedidosAbertos, setPedidosAbertos] = useState<Pedido[]>([])
  const [resumoPedido, setResumoPedido] = useState<ResumoPedido | null>(null)
  const [produtosAtivos, setProdutosAtivos] = useState<ProdutoComCategoria[]>([])
  const [categoriasAtivas, setCategoriasAtivas] = useState<CategoriaProduto[]>([])
  const [sessaoCaixa, setSessaoCaixa] = useState<SessaoCaixa | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [carregandoPedido, setCarregandoPedido] = useState(false)
  const [exibirFormularioItem, setExibirFormularioItem] = useState(false)
  const [exibirCadastroMesas, setExibirCadastroMesas] = useState(false)
  const [abaAtiva, setAbaAtiva] = useState<AbaPedidos>('mesas')
  const [historicoPedidos, setHistoricoPedidos] = useState<ItemHistoricoPedido[]>([])
  const [historicoPedidoSelecionadoId, setHistoricoPedidoSelecionadoId] = useState<
    string | null
  >(null)
  const [filtroHistoricoStatus, setFiltroHistoricoStatus] =
    useState<FiltroStatusHistoricoPedido>(FILTRO_STATUS_HISTORICO_PEDIDO.TODOS)
  const [filtroHistoricoFormaPagamento, setFiltroHistoricoFormaPagamento] = useState<
    FormaPagamento | ''
  >('')
  const [erro, setErro] = useState<string | null>(null)
  const [sucesso, setSucesso] = useState<string | null>(null)
  const [emissaoNfcePedidoId, setEmissaoNfcePedidoId] = useState<string | null>(null)
  const [deliveriesAbertos, setDeliveriesAbertos] = useState<ItemDeliveryAberto[]>([])
  const [taxaEntregaPadraoCentavos, setTaxaEntregaPadraoCentavos] = useState(0)
  const [resumoAgrupamento, setResumoAgrupamento] = useState<ResumoMesaAgrupamento | null>(
    null,
  )
  const [historicoMovimentacaoPedido, setHistoricoMovimentacaoPedido] = useState<
    PedidoMesaMovimentacao[]
  >([])
  const [historicoDivisaoConta, setHistoricoDivisaoConta] = useState<
    PedidoDivisaoMovimentacao[]
  >([])
  const [clientes, setClientes] = useState<Cliente[]>([])

  const carregarHistorico = useCallback(async () => {
    const historico = await window.pdv.pedidos.listarHistoricoPedidos({
      status: filtroHistoricoStatus,
      formaPagamento: filtroHistoricoFormaPagamento,
    })
    setHistoricoPedidos(historico)
  }, [filtroHistoricoFormaPagamento, filtroHistoricoStatus])

  const atualizarGradeAposFechamento = useCallback(async () => {
    const [sessao, listaMesas, abertos, deliveries] = await Promise.all([
      window.pdv.caixa.obterSessaoCaixaAberta(),
      window.pdv.mesas.listarMesas(),
      window.pdv.pedidos.listarPedidosAbertos(),
      window.pdv.delivery.listarDeliveryAbertos(),
    ])

    setSessaoCaixa(sessao)
    setMesas(listaMesas)
    setPedidosAbertos(abertos)
    setDeliveriesAbertos(deliveries)
    setMesaSelecionada((atual) => {
      if (!atual) {
        return null
      }
      return listaMesas.find((mesa) => mesa.id === atual.id) ?? null
    })
  }, [])

  const carregarDados = useCallback(async () => {
    setCarregando(true)
    setErro(null)

    try {
      const [sessao, listaMesas, abertos, produtos, categorias, deliveries, taxaPadrao, listaClientes] =
        await Promise.all([
          window.pdv.caixa.obterSessaoCaixaAberta(),
          window.pdv.mesas.listarMesas(),
          window.pdv.pedidos.listarPedidosAbertos(),
          window.pdv.produtos.listarProdutos({ apenasAtivos: true }),
          window.pdv.produtos.listarCategorias({ apenasAtivas: true }),
          window.pdv.delivery.listarDeliveryAbertos(),
          window.pdv.delivery.obterTaxaEntregaPadrao(),
          window.pdv.clientes.listar({ apenasAtivos: false }),
        ])

      setSessaoCaixa(sessao)
      setMesas(listaMesas)
      setPedidosAbertos(abertos)
      setProdutosAtivos(produtos)
      setCategoriasAtivas(categorias)
      setDeliveriesAbertos(deliveries)
      setTaxaEntregaPadraoCentavos(taxaPadrao.taxaEntregaPadraoCentavos)
      setClientes(listaClientes)

      setMesaSelecionada((atual) => {
        if (!atual) {
          return null
        }

        return listaMesas.find((mesa) => mesa.id === atual.id) ?? null
      })
    } catch (causa) {
      setErro(extrairMensagemErro(causa))
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregarDados()
  }, [carregarDados])

  useEffect(() => {
    const cancelar = window.pdv?.sync?.onCatalogoAtualizado(() => {
      void carregarDados()
    })
    return () => {
      cancelar?.()
    }
  }, [carregarDados])

  useEffect(() => {
    if (abaAtiva !== 'historico') return
    void carregarHistorico().catch((causa) => {
      setErro(extrairMensagemErro(causa))
    })
  }, [abaAtiva, carregarHistorico])

  const atualizarResumo = useCallback(
    async (pedidoId: string, incluirItensCancelados = false) => {
      const [resumo, historicoDivisao] = await Promise.all([
        window.pdv.pedidos.obterResumoPedido({
          pedidoId,
          incluirItensCancelados,
        }),
        window.pdv.divisaoConta.listarHistorico({ pedidoId }),
      ])
      setResumoPedido(resumo)
      setHistoricoDivisaoConta(historicoDivisao)
      return resumo
    },
    [],
  )

  const carregarContextoPedidoMesa = useCallback(async (pedidoId: string) => {
    const [agrupamento, historico] = await Promise.all([
      window.pdv.mesas.obterAgrupamentoPedido({ pedidoId }),
      window.pdv.pedidos.listarHistoricoMovimentacaoMesa({ pedidoId }),
    ])
    setResumoAgrupamento(
      agrupamento?.agrupamento.status === 'ATIVO' ? agrupamento : null,
    )
    setHistoricoMovimentacaoPedido(historico)
  }, [])

  const carregarPedidoAbertoDaMesa = useCallback(async (mesa: Mesa) => {
    setCarregandoPedido(true)
    setErro(null)

    try {
      const resumo = await window.pdv.pedidos.obterPedidoAbertoPorMesa({ mesaId: mesa.id })

      if (!resumo) {
        setResumoPedido(null)
        setResumoAgrupamento(null)
        setHistoricoMovimentacaoPedido([])
        setHistoricoDivisaoConta([])
        setErro('Pedido aberto nao encontrado para esta mesa.')
        return false
      }

      setResumoPedido(resumo)
      const historicoDivisao = await window.pdv.divisaoConta.listarHistorico({
        pedidoId: resumo.pedido.id,
      })
      setHistoricoDivisaoConta(historicoDivisao)
      await carregarContextoPedidoMesa(resumo.pedido.id)
      setExibirFormularioItem(false)
      return true
    } catch (causa) {
      setErro(extrairMensagemErro(causa))
      return false
    } finally {
      setCarregandoPedido(false)
    }
  }, [carregarContextoPedidoMesa])

  const criarMesasPorIntervalo = useCallback(
      async (
      numeroInicial: number,
      numeroFinal: number,
      tipoUso: TipoUsoMesa = TIPO_USO_MESA.COMUM,
    ): Promise<boolean> => {
      setErro(null)
      setSucesso(null)

      try {
        const mesasCriadas = await window.pdv.mesas.criarMesasPorIntervalo({
          numeroInicial,
          numeroFinal,
          tipoUso,
        })
        await carregarDados()
        const rotulo =
          tipoUso === TIPO_USO_MESA.BALCAO
            ? 'balcao'
            : tipoUso === TIPO_USO_MESA.DELIVERY
              ? 'delivery'
              : 'mesa'
        setSucesso(
          mesasCriadas.length > 0
            ? `${mesasCriadas.length} ${rotulo}(s) criado(s) com sucesso.`
            : 'Nenhuma posicao nova foi criada. Os numeros informados ja existem.',
        )
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [carregarDados],
  )

  const excluirSequenciaMesas = useCallback(
    async (
      numeroInicial: number,
      numeroFinal: number,
      tipoUso: TipoUsoMesa,
    ): Promise<boolean> => {
      setErro(null)
      setSucesso(null)

      try {
        const resultado = await window.pdv.mesas.excluirMesasPorIntervalo({
          numeroInicial,
          numeroFinal,
          tipoUso,
        })
        await carregarDados()
        if (
          mesaSelecionada &&
          mesaSelecionada.numero >= numeroInicial &&
          mesaSelecionada.numero <= numeroFinal &&
          (mesaSelecionada.tipoUso ?? TIPO_USO_MESA.COMUM) === tipoUso
        ) {
          setMesaSelecionada(null)
          setResumoPedido(null)
        }
        setSucesso(
          resultado.excluidas === 1
            ? '1 posicao apagada com sucesso.'
            : `${resultado.excluidas} posicoes apagadas com sucesso.`,
        )
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [carregarDados, mesaSelecionada],
  )

  const abrirPedidoMesa = useCallback(
    async (mesaId: string): Promise<boolean> => {
      setErro(null)
      setSucesso(null)

      if (!sessaoCaixa) {
        setErro('Abra o caixa antes de criar pedidos.')
        return false
      }

      setCarregandoPedido(true)

      try {
        const pedido = await window.pdv.pedidos.criarPedidoMesa({ mesaId })
        await carregarDados()
        await atualizarResumo(pedido.id)
        setExibirFormularioItem(false)
        setSucesso(
          pedido.tipo === 'BALCAO'
            ? 'Pedido de balcao aberto.'
            : pedido.tipo === 'DELIVERY'
              ? 'Pedido delivery aberto.'
              : 'Pedido de mesa aberto.',
        )
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      } finally {
        setCarregandoPedido(false)
      }
    },
    [atualizarResumo, carregarDados, sessaoCaixa],
  )

  const abrirPedidoBalcao = useCallback(async (): Promise<boolean> => {
    setErro(null)
    setSucesso(null)

    if (!sessaoCaixa) {
      setErro('Abra o caixa antes de criar pedidos.')
      return false
    }

    setCarregandoPedido(true)

    try {
      const pedido = await window.pdv.pedidos.criarPedidoBalcao()
      await carregarDados()
      await atualizarResumo(pedido.id)
      setMesaSelecionada(null)
      setExibirFormularioItem(false)
      setAbaAtiva('mesas')
      setHistoricoPedidoSelecionadoId(null)
      setSucesso(
        pedido.subtotalCentavos > 0 || pedido.totalCentavos > 0
          ? 'Pedido balcao reaberto.'
          : 'Pedido balcao aberto.',
      )
      return true
    } catch (causa) {
      setErro(extrairMensagemErro(causa))
      return false
    } finally {
      setCarregandoPedido(false)
    }
  }, [atualizarResumo, carregarDados, sessaoCaixa])

  const criarPedidoDelivery = useCallback(
    async (entrada: CriarPedidoDeliveryEntrada): Promise<boolean> => {
      setErro(null)
      setSucesso(null)

      if (!sessaoCaixa) {
        setErro('Abra o caixa antes de criar pedidos.')
        return false
      }

      setCarregandoPedido(true)
      try {
        const resumo = await window.pdv.delivery.criarPedidoDelivery(entrada)
        await carregarDados()
        setResumoPedido(resumo)
        setMesaSelecionada(null)
        setExibirFormularioItem(false)
        setAbaAtiva('mesas')
        setHistoricoPedidoSelecionadoId(null)
        setSucesso('Delivery criado.')
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      } finally {
        setCarregandoPedido(false)
      }
    },
    [carregarDados, sessaoCaixa],
  )

  const selecionarDelivery = useCallback(
    async (pedidoId: string): Promise<boolean> => {
      setErro(null)
      setSucesso(null)
      setMesaSelecionada(null)
      setExibirFormularioItem(false)
      setAbaAtiva('mesas')
      setHistoricoPedidoSelecionadoId(null)
      setCarregandoPedido(true)
      try {
        await atualizarResumo(pedidoId)
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      } finally {
        setCarregandoPedido(false)
      }
    },
    [atualizarResumo],
  )

  const definirTaxaEntregaPadrao = useCallback(
    async (taxaCentavos: number): Promise<boolean> => {
      setErro(null)
      setSucesso(null)
      try {
        const resultado = await window.pdv.delivery.definirTaxaEntregaPadrao({
          taxaEntregaPadraoCentavos: taxaCentavos,
        })
        setTaxaEntregaPadraoCentavos(resultado.taxaEntregaPadraoCentavos)
        setSucesso('Taxa de entrega padrao atualizada.')
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [],
  )

  const selecionarMesaNoGrid = useCallback(
    async (mesa: Mesa) => {
      setErro(null)
      setSucesso(null)
      setMesaSelecionada(mesa)
      setExibirFormularioItem(false)
      setAbaAtiva('mesas')
      setHistoricoPedidoSelecionadoId(null)

      if (
        (mesa.status === STATUS_MESA.OCUPADA || mesa.status === STATUS_MESA.AGRUPADA) &&
        mesa.ativo
      ) {
        await carregarPedidoAbertoDaMesa(mesa)
        return
      }

      setResumoPedido(null)
      setResumoAgrupamento(null)
      setHistoricoMovimentacaoPedido([])
      setHistoricoDivisaoConta([])
    },
    [carregarPedidoAbertoDaMesa],
  )

  const abrirPedidoDaMesaSelecionada = useCallback(async (): Promise<boolean> => {
    if (!mesaSelecionada) {
      return false
    }

    if (!mesaSelecionada.ativo || mesaSelecionada.status === STATUS_MESA.INATIVA) {
      setErro('Mesa inativa.')
      return false
    }

    if (
      mesaSelecionada.status === STATUS_MESA.OCUPADA ||
      mesaSelecionada.status === STATUS_MESA.AGRUPADA
    ) {
      return carregarPedidoAbertoDaMesa(mesaSelecionada)
    }

    return abrirPedidoMesa(mesaSelecionada.id)
  }, [abrirPedidoMesa, carregarPedidoAbertoDaMesa, mesaSelecionada])

  const adicionarItem = useCallback(
    async (
      produtoId: string,
      quantidade: number,
      observacao?: string,
    ): Promise<boolean> => {
      if (!resumoPedido) {
        return false
      }

      setErro(null)
      setSucesso(null)

      try {
        const resumo = await window.pdv.pedidos.adicionarItemPedido({
          pedidoId: resumoPedido.pedido.id,
          produtoId,
          quantidade,
          observacao,
        })
        setResumoPedido(resumo)
        await carregarDados()
        // Mantem o seletor aberto: o operador costuma lancar varios itens seguidos.
        setSucesso('Item adicionado ao pedido.')
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [carregarDados, resumoPedido],
  )

  const adicionarPizza = useCallback(
    async (
      tamanhoId: string,
      saborIds: string[],
      observacao?: string,
    ): Promise<boolean> => {
      if (!resumoPedido) {
        return false
      }

      setErro(null)
      setSucesso(null)

      try {
        const resumo = await window.pdv.pedidos.adicionarPizza({
          pedidoId: resumoPedido.pedido.id,
          tamanhoId,
          saborIds,
          observacao,
        })
        setResumoPedido(resumo)
        await carregarDados()
        // Mantem o seletor aberto: mesas costumam pedir mais de uma pizza.
        setSucesso('Pizza adicionada ao pedido.')
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [carregarDados, resumoPedido],
  )

  const alterarQuantidadeItem = useCallback(
    async (itemId: string, quantidade: number): Promise<boolean> => {
      if (!resumoPedido) {
        return false
      }

      setErro(null)
      setSucesso(null)

      try {
        const resumo = await window.pdv.pedidos.alterarQuantidadeItemPedido({
          pedidoId: resumoPedido.pedido.id,
          itemId,
          quantidade,
        })
        setResumoPedido(resumo)
        setSucesso('Quantidade atualizada.')
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [resumoPedido],
  )

  const definirObservacaoItem = useCallback(
    async (itemId: string, observacao: string): Promise<boolean> => {
      if (!resumoPedido) {
        return false
      }

      setErro(null)
      setSucesso(null)

      try {
        const resumo = await window.pdv.pedidos.definirObservacaoItemPedido({
          pedidoId: resumoPedido.pedido.id,
          itemId,
          observacao,
        })
        setResumoPedido(resumo)
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [resumoPedido],
  )

  const removerItem = useCallback(
    async (itemId: string, motivoCancelamento?: string): Promise<boolean> => {
      if (!resumoPedido) {
        return false
      }

      setErro(null)
      setSucesso(null)

      try {
        const resumo = await window.pdv.pedidos.removerItemPedido({
          pedidoId: resumoPedido.pedido.id,
          itemId,
          motivoCancelamento,
        })
        setResumoPedido(resumo)
        await carregarDados()
        setSucesso(motivoCancelamento ? 'Item cancelado do pedido.' : 'Item removido do pedido.')
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [carregarDados, resumoPedido],
  )

  const aplicarDescontoPedido = useCallback(
    async (descontoCentavos: number, motivoDesconto?: string): Promise<boolean> => {
      if (!resumoPedido) return false
      setErro(null)
      setSucesso(null)
      try {
        const resumo = await window.pdv.pedidos.aplicarDescontoPedido({
          pedidoId: resumoPedido.pedido.id,
          descontoCentavos,
          motivoDesconto,
        })
        setResumoPedido(resumo)
        await carregarDados()
        setSucesso('Desconto do pedido aplicado.')
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [carregarDados, resumoPedido],
  )

  const cancelarPedido = useCallback(
    async (motivoCancelamento: string): Promise<boolean> => {
      if (!resumoPedido) return false
      setErro(null)
      setSucesso(null)
      try {
        await window.pdv.pedidos.cancelarPedido({
          pedidoId: resumoPedido.pedido.id,
          motivoCancelamento,
        })
        setResumoPedido(null)
        setExibirFormularioItem(false)
        setMesaSelecionada(null)
        await carregarDados()
        setAbaAtiva('historico')
        setFiltroHistoricoStatus(FILTRO_STATUS_HISTORICO_PEDIDO.CANCELADO)
        setHistoricoPedidoSelecionadoId(null)
        setSucesso('Pedido cancelado.')
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [carregarDados, resumoPedido],
  )

  const excluirPedido = useCallback(async (): Promise<boolean> => {
    if (!resumoPedido) return false
    setErro(null)
    setSucesso(null)
    try {
      await window.pdv.pedidos.excluirPedido({
        pedidoId: resumoPedido.pedido.id,
      })
      setResumoPedido(null)
      setResumoAgrupamento(null)
      setExibirFormularioItem(false)
      setMesaSelecionada(null)
      await atualizarGradeAposFechamento()
      setAbaAtiva('mesas')
      setSucesso('Pedido excluido.')
      return true
    } catch (causa) {
      setErro(extrairMensagemErro(causa))
      return false
    }
  }, [atualizarGradeAposFechamento, resumoPedido])

  const registrarPagamento = useCallback(
    async (pagamento: PagamentoInformado): Promise<boolean> => {
      if (!resumoPedido) return false
      setErro(null)
      setSucesso(null)
      try {
        const resultado = await window.pdv.pagamentos.registrarPagamentoPedido({
          pedidoId: resumoPedido.pedido.id,
          formaPagamento: pagamento.formaPagamento,
          valorCentavos: pagamento.valorCentavos,
          valorRecebidoCentavos: pagamento.valorRecebidoCentavos,
          motivoCortesia: pagamento.motivoCortesia,
          fiscalSolicitado:
            pagamento.fiscalSolicitado ?? resumoPedido.pedido.fiscalSolicitado,
          fiscalCpfDestinatario:
            pagamento.fiscalCpfDestinatario !== undefined
              ? pagamento.fiscalCpfDestinatario
              : resumoPedido.pedido.fiscalCpfDestinatario,
        })
        await atualizarGradeAposFechamento()

        if (resultado.valorRestanteCentavos === 0) {
          if (resumoPedido.pedido.fiscalSolicitado) {
            setEmissaoNfcePedidoId(resumoPedido.pedido.id)
          }
          setResumoPedido(null)
          setExibirFormularioItem(false)
          setMesaSelecionada(null)
          setAbaAtiva('historico')
          setFiltroHistoricoStatus(FILTRO_STATUS_HISTORICO_PEDIDO.FINALIZADO)
          setHistoricoPedidoSelecionadoId(null)
          setSucesso(
            resumoPedido.pedido.fiscalSolicitado
              ? 'Pagamento confirmado. Nota solicitada. Imprime quando autorizar.'
              : 'Pagamento confirmado e pedido finalizado.',
          )
        } else {
          await atualizarResumo(resumoPedido.pedido.id)
          setSucesso('Pagamento parcial registrado.')
        }
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [atualizarGradeAposFechamento, atualizarResumo, resumoPedido],
  )

  const atualizarSolicitacaoFiscal = useCallback(
    async (solicitado: boolean, cpf: string): Promise<boolean> => {
      if (!resumoPedido) return false
      setErro(null)
      try {
        await window.pdv.pedidos.atualizarSolicitacaoFiscal({
          pedidoId: resumoPedido.pedido.id,
          fiscalSolicitado: solicitado,
          fiscalCpfDestinatario: cpf,
        })
        await atualizarResumo(resumoPedido.pedido.id)
        if (solicitado) {
          setSucesso('Nota solicitada. Imprime quando autorizar.')
        }
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [atualizarResumo, resumoPedido],
  )

  const fecharEmissaoNfce = useCallback(() => {
    setEmissaoNfcePedidoId(null)
  }, [])

  const criarDivisaoConta = useCallback(
    async (partes: CriarParteDivisaoEntrada[]): Promise<boolean> => {
      if (!resumoPedido) return false
      setErro(null)
      setSucesso(null)
      try {
        await window.pdv.divisaoConta.criar({
          pedidoId: resumoPedido.pedido.id,
          partes,
        })
        await atualizarResumo(resumoPedido.pedido.id)
        setSucesso('Divisao de conta criada.')
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [atualizarResumo, resumoPedido],
  )

  const registrarPagamentoParte = useCallback(
    async (parteId: string, pagamento: PagamentoInformado): Promise<boolean> => {
      if (!resumoPedido) return false
      setErro(null)
      setSucesso(null)
      try {
        const resultado = await window.pdv.divisaoConta.registrarPagamentoParte({
          pedidoId: resumoPedido.pedido.id,
          parteId,
          formaPagamento: pagamento.formaPagamento,
          valorCentavos: pagamento.valorCentavos,
          valorRecebidoCentavos: pagamento.valorRecebidoCentavos,
          motivoCortesia: pagamento.motivoCortesia,
          fiscalSolicitado:
            pagamento.fiscalSolicitado ?? resumoPedido.pedido.fiscalSolicitado,
          fiscalCpfDestinatario:
            pagamento.fiscalCpfDestinatario !== undefined
              ? pagamento.fiscalCpfDestinatario
              : resumoPedido.pedido.fiscalCpfDestinatario,
        })
        await atualizarGradeAposFechamento()

        if (resultado.totais.valorRestanteCentavos === 0) {
          if (resumoPedido.pedido.fiscalSolicitado) {
            setEmissaoNfcePedidoId(resumoPedido.pedido.id)
          }
          setResumoPedido(null)
          setHistoricoDivisaoConta([])
          setExibirFormularioItem(false)
          setMesaSelecionada(null)
          setAbaAtiva('historico')
          setFiltroHistoricoStatus(FILTRO_STATUS_HISTORICO_PEDIDO.FINALIZADO)
          setHistoricoPedidoSelecionadoId(null)
          setSucesso('Divisao quitada e pedido finalizado.')
        } else {
          await atualizarResumo(resumoPedido.pedido.id)
          setSucesso('Pagamento da parte registrado.')
        }
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [atualizarGradeAposFechamento, atualizarResumo, resumoPedido],
  )

  const cancelarDivisaoConta = useCallback(
    async (motivo?: string): Promise<boolean> => {
      if (!resumoPedido) return false
      setErro(null)
      setSucesso(null)
      try {
        await window.pdv.divisaoConta.cancelar({
          pedidoId: resumoPedido.pedido.id,
          motivo,
        })
        await atualizarResumo(resumoPedido.pedido.id)
        setSucesso('Divisao de conta cancelada.')
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [atualizarResumo, resumoPedido],
  )

  const definirFiltroStatusMesas = useCallback((filtro: FiltroStatusMesa) => {
    setFiltroStatusMesas(filtro)
  }, [])

  const definirAbaAtiva = useCallback((aba: AbaPedidos) => {
    setAbaAtiva(aba)
    if (aba === 'mesas') {
      setHistoricoPedidoSelecionadoId(null)
      setExibirCadastroMesas(false)
    } else {
      setExibirCadastroMesas(false)
      setExibirFormularioItem(false)
    }
  }, [])

  const definirFiltroHistoricoStatus = useCallback(
    (status: FiltroStatusHistoricoPedido) => {
      setFiltroHistoricoStatus(status)
    },
    [],
  )

  const definirFiltroHistoricoFormaPagamento = useCallback(
    (forma: FormaPagamento | '') => {
      setFiltroHistoricoFormaPagamento(forma)
    },
    [],
  )

  const selecionarHistoricoPedido = useCallback(
    async (item: ItemHistoricoPedido) => {
      setErro(null)
      setSucesso(null)
      setMesaSelecionada(null)
      setExibirFormularioItem(false)
      setHistoricoPedidoSelecionadoId(item.pedido.id)
      setCarregandoPedido(true)
      try {
        await atualizarResumo(item.pedido.id, item.pedido.status === 'CANCELADO')
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
      } finally {
        setCarregandoPedido(false)
      }
    },
    [atualizarResumo],
  )

  const abrirFormularioItem = useCallback(() => {
    setAbaAtiva('mesas')
    setExibirCadastroMesas(false)
    setExibirFormularioItem(true)
  }, [])

  const fecharFormularioItem = useCallback(() => {
    setExibirFormularioItem(false)
  }, [])

  const alternarCadastroMesas = useCallback(() => {
    setExibirCadastroMesas((atual) => !atual)
  }, [])

  const limparSelecaoMesa = useCallback(() => {
    setMesaSelecionada(null)
    setResumoPedido(null)
    setResumoAgrupamento(null)
    setHistoricoMovimentacaoPedido([])
    setHistoricoDivisaoConta([])
    setExibirFormularioItem(false)
  }, [])

  const transferirPedidoMesa = useCallback(
    async (mesaDestinoId: string, motivo: string): Promise<boolean> => {
      if (!resumoPedido) return false
      setErro(null)
      setSucesso(null)
      setCarregandoPedido(true)
      try {
        const resultado = await window.pdv.mesas.transferirPedido({
          pedidoId: resumoPedido.pedido.id,
          mesaDestinoId,
          motivo,
        })
        await carregarDados()
        const mesaDestino = (await window.pdv.mesas.listarMesas()).find(
          (m) => m.id === resultado.mesaDestino.id,
        )
        if (mesaDestino) {
          setMesaSelecionada(mesaDestino)
          await carregarPedidoAbertoDaMesa(mesaDestino)
        }
        setSucesso(
          `Pedido transferido da mesa ${resultado.mesaOrigem.numero} para a mesa ${resultado.mesaDestino.numero}.`,
        )
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      } finally {
        setCarregandoPedido(false)
      }
    },
    [carregarDados, carregarPedidoAbertoDaMesa, resumoPedido],
  )

  const vincularClientePedido = useCallback(
    async (clienteId: string | null): Promise<boolean> => {
      if (!resumoPedido) return false
      setErro(null)
      setSucesso(null)
      try {
        await window.pdv.clientes.vincularPedido({
          pedidoId: resumoPedido.pedido.id,
          clienteId,
        })
        await atualizarResumo(resumoPedido.pedido.id)
        setSucesso(clienteId ? 'Cliente vinculado ao pedido.' : 'Cliente removido do pedido.')
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      }
    },
    [atualizarResumo, resumoPedido],
  )

  const agruparMesasPedido = useCallback(
    async (mesaIds: string[], motivo?: string): Promise<boolean> => {
      if (!resumoPedido) return false
      setErro(null)
      setSucesso(null)
      setCarregandoPedido(true)
      try {
        const resultado = await window.pdv.mesas.agruparPedido({
          pedidoId: resumoPedido.pedido.id,
          mesaIds,
          motivo,
        })
        await carregarDados()
        if (mesaSelecionada) {
          await carregarPedidoAbertoDaMesa(mesaSelecionada)
        }
        setSucesso(
          `Mesas agrupadas: ${resultado.mesas.map((m) => m.numero).join(', ')}. Principal: ${resultado.mesaPrincipal.numero}.`,
        )
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      } finally {
        setCarregandoPedido(false)
      }
    },
    [carregarDados, carregarPedidoAbertoDaMesa, mesaSelecionada, resumoPedido],
  )

  const encerrarAgrupamentoManual = useCallback(
    async (observacao?: string): Promise<boolean> => {
      if (!resumoPedido) return false
      setErro(null)
      setSucesso(null)
      setCarregandoPedido(true)
      try {
        await window.pdv.mesas.encerrarAgrupamento({
          pedidoId: resumoPedido.pedido.id,
          motivo: 'ENCERRAMENTO_MANUAL',
          observacao,
        })
        await carregarDados()
        if (mesaSelecionada) {
          await carregarPedidoAbertoDaMesa(mesaSelecionada)
        }
        setSucesso('Agrupamento encerrado. Mesas secundarias liberadas.')
        return true
      } catch (causa) {
        setErro(extrairMensagemErro(causa))
        return false
      } finally {
        setCarregandoPedido(false)
      }
    },
    [carregarDados, carregarPedidoAbertoDaMesa, mesaSelecionada, resumoPedido],
  )

  const limparFeedback = useCallback(() => {
    setErro(null)
    setSucesso(null)
  }, [])

  return {
    mesas,
    mesaSelecionada,
    filtroStatusMesas,
    pedidosAbertos,
    resumoPedido,
    produtosAtivos,
    categoriasAtivas,
    sessaoCaixa,
    carregando,
    carregandoPedido,
    exibirFormularioItem,
    exibirCadastroMesas,
    abaAtiva,
    historicoPedidos,
    historicoPedidoSelecionadoId,
    filtroHistoricoStatus,
    filtroHistoricoFormaPagamento,
    erro,
    sucesso,
    criarMesasPorIntervalo,
    excluirSequenciaMesas,
    abrirPedidoMesa,
    abrirPedidoBalcao,
    criarPedidoDelivery,
    selecionarDelivery,
    deliveriesAbertos,
    taxaEntregaPadraoCentavos,
    definirTaxaEntregaPadrao,
    selecionarMesaNoGrid,
    abrirPedidoDaMesaSelecionada,
    adicionarItem,
    adicionarPizza,
    alterarQuantidadeItem,
    definirObservacaoItem,
    removerItem,
    aplicarDescontoPedido,
    cancelarPedido,
    excluirPedido,
    registrarPagamento,
    atualizarSolicitacaoFiscal,
    emissaoNfcePedidoId,
    fecharEmissaoNfce,
    criarDivisaoConta,
    registrarPagamentoParte,
    cancelarDivisaoConta,
    definirFiltroStatusMesas,
    definirAbaAtiva,
    definirFiltroHistoricoStatus,
    definirFiltroHistoricoFormaPagamento,
    selecionarHistoricoPedido,
    abrirFormularioItem,
    fecharFormularioItem,
    alternarCadastroMesas,
    limparSelecaoMesa,
    recarregar: carregarDados,
    recarregarPedido: atualizarResumo,
    limparFeedback,
    transferirPedidoMesa,
    agruparMesasPedido,
    encerrarAgrupamentoManual,
    resumoAgrupamento,
    historicoMovimentacaoPedido,
    historicoDivisaoConta,
    clientes,
    vincularClientePedido,
  }
}
