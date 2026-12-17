import type {
  RegistrarPagamentoPedidoEntrada,
  ResumoPagamentoPedido,
} from '@shared/types/pagamento-pedido'
import { FORMA_PAGAMENTO, pagamentoEntraNoValorPago } from '@shared/types/pagamento-pedido'
import { mensagemErroValorRecebidoDinheiro } from '@shared/utils/troco-dinheiro'
import { STATUS_PEDIDO, TIPO_PEDIDO } from '@shared/types/pedido'
import { STATUS_SESSAO_CAIXA } from '@shared/types/sessao-caixa'
import {
  MOTIVO_ENCERRAMENTO_AGRUPAMENTO,
  STATUS_MESA,
  TIPO_MOVIMENTACAO_MESA,
} from '@shared/types/mesa'
import {
  executarEmTransacaoImediata,
  persistirConexaoBanco,
} from '../../../database/conexao-sqlite'
import { obterConexaoBancoLocal } from '../../../database/inicializar-banco'
import { garantirPagamentoSemDivisaoAtiva } from '../../divisao-conta/services/resumo-divisao-conta'
import { CODIGOS_ERRO_PEDIDOS, ErroPedidos } from '../../pedidos/errors/erros-pedidos'
import { criarPedidoItemRepository, type PedidoItemRepository } from '../../pedidos/repositories/pedido-item.repository'
import { criarPedidoRepository, type PedidoRepository } from '../../pedidos/repositories/pedido.repository'
import { criarMesaRepository, type MesaRepository } from '../../mesas/repositories/mesa.repository'
import { criarSessaoCaixaRepository, type SessaoCaixaRepository } from '../../caixa/repositories/sessao-caixa.repository'
import {
  criarClienteRepository,
  type ClienteRepository,
} from '../../clientes/repositories/cliente.repository'
import {
  atualizarStatusMesaNaConexao,
  encerrarAgrupamentoAtivoNaConexao,
  inserirMovimentacaoNaConexao,
  snapshotMesa,
} from '../../mesas/services/mesa-movimentacao.sql'
import {
  criarPagamentoPedidoRepository,
  type PagamentoPedidoRepository,
} from '../repositories/pagamento-pedido.repository'
import { registrarErro, registrarInfo } from '../../../logging/logger'
import { OPERACAO_SYNC } from '@shared/types/sincronizacao'
import { registrarEventoPedidoSync } from '../../sincronizacao/services/registrar-evento-pedido'
import { registrarAcaoAuditoria } from '../../sincronizacao/services/registrar-acao-auditoria'
import { avaliarEmissaoNfce } from '../../pedidos/services/avaliar-emissao-nfce'
import { resolverDocumentoNota } from '@shared/utils/cpf'

export function criarRegistrarPagamentoPedido(
  repositorioPedido: PedidoRepository = criarPedidoRepository(),
  repositorioItem: PedidoItemRepository = criarPedidoItemRepository(),
  repositorioSessao: SessaoCaixaRepository = criarSessaoCaixaRepository(),
  repositorioMesa: MesaRepository = criarMesaRepository(),
  repositorioPagamento: PagamentoPedidoRepository = criarPagamentoPedidoRepository(),
  obterConexao = obterConexaoBancoLocal,
  repositorioCliente: ClienteRepository = criarClienteRepository(),
) {
  return function registrarPagamentoPedido(
    entrada: RegistrarPagamentoPedidoEntrada,
  ): ResumoPagamentoPedido {
    if (entrada.valorCentavos <= 0) {
      throw new ErroPedidos(
        CODIGOS_ERRO_PEDIDOS.ENTRADA_INVALIDA,
        'Valor do pagamento deve ser maior que zero.',
      )
    }

    if (
      entrada.formaPagamento === FORMA_PAGAMENTO.CORTESIA &&
      (!entrada.motivoCortesia || entrada.motivoCortesia.trim().length === 0)
    ) {
      throw new ErroPedidos(
        CODIGOS_ERRO_PEDIDOS.ENTRADA_INVALIDA,
        'Motivo da cortesia e obrigatorio.',
      )
    }

    const conexao = obterConexao()
    const inicioMs = Date.now()

    try {
      const resultado = executarEmTransacaoImediata(conexao, () => {
        const sessao = repositorioSessao.buscarSessaoAberta()
        if (!sessao || sessao.status !== STATUS_SESSAO_CAIXA.ABERTO) {
          throw new ErroPedidos(CODIGOS_ERRO_PEDIDOS.CAIXA_NAO_ABERTO, 'Abra o caixa antes de receber pagamentos.')
        }

        const pedido = repositorioPedido.buscarPorId(entrada.pedidoId)
        if (!pedido) {
          throw new ErroPedidos(CODIGOS_ERRO_PEDIDOS.PEDIDO_NAO_ENCONTRADO, 'Pedido nao encontrado.')
        }
        garantirPagamentoSemDivisaoAtiva(pedido.id)
        if (pedido.status !== STATUS_PEDIDO.ABERTO) {
          throw new ErroPedidos(CODIGOS_ERRO_PEDIDOS.PEDIDO_NAO_ABERTO, 'Pedido nao esta aberto para pagamento.')
        }

        const itensAtivos = repositorioItem.listarPorPedido(pedido.id, true)
        if (itensAtivos.length === 0) {
          throw new ErroPedidos(CODIGOS_ERRO_PEDIDOS.ITEM_NAO_ENCONTRADO, 'Pedido precisa possuir ao menos um item ativo.')
        }

        const valorPagoAtual = Number(pedido.valorPagoCentavos) || 0
        const valorCortesiaAtual = Number(pedido.valorCortesiaCentavos) || 0
        const totalPedidoCentavos = Number(pedido.totalCentavos) || 0
        const valorRestanteAntes = totalPedidoCentavos - (valorPagoAtual + valorCortesiaAtual)

        if (valorRestanteAntes <= 0) {
          throw new ErroPedidos(
            CODIGOS_ERRO_PEDIDOS.ENTRADA_INVALIDA,
            'Pedido ja esta quitado.',
          )
        }

        if (entrada.valorCentavos > valorRestanteAntes) {
          throw new ErroPedidos(
            CODIGOS_ERRO_PEDIDOS.ENTRADA_INVALIDA,
            'Pagamento nao pode ser maior que o valor restante.',
          )
        }

        const erroRecebido = mensagemErroValorRecebidoDinheiro(
          entrada.formaPagamento,
          entrada.valorCentavos,
          entrada.valorRecebidoCentavos,
        )
        if (erroRecebido) {
          throw new ErroPedidos(CODIGOS_ERRO_PEDIDOS.ENTRADA_INVALIDA, erroRecebido)
        }

        if (entrada.formaPagamento === FORMA_PAGAMENTO.TALAO) {
          if (!pedido.clienteId) {
            throw new ErroPedidos(
              CODIGOS_ERRO_PEDIDOS.PEDIDO_SEM_CLIENTE,
              'Vincule um cliente cadastrado antes de pagar no talao.',
            )
          }
          const cliente = repositorioCliente.buscarPorId(pedido.clienteId)
          if (!cliente || !cliente.ativo) {
            throw new ErroPedidos(
              CODIGOS_ERRO_PEDIDOS.PEDIDO_SEM_CLIENTE,
              'Cliente vinculado ao pedido nao esta disponivel.',
            )
          }
          if (!cliente.liberaTalao) {
            throw new ErroPedidos(
              CODIGOS_ERRO_PEDIDOS.TALAO_NAO_LIBERADO,
              'Este cliente nao tem talao liberado.',
            )
          }
        }

        const pagamentoInformado = {
          formaPagamento: entrada.formaPagamento,
          valorCentavos: entrada.valorCentavos,
          valorRecebidoCentavos: entrada.valorRecebidoCentavos,
          motivoCortesia: entrada.motivoCortesia,
        }

        const valorPagoCentavos =
          valorPagoAtual +
          (pagamentoEntraNoValorPago(entrada.formaPagamento) ? entrada.valorCentavos : 0)
        const valorCortesiaCentavos =
          valorCortesiaAtual +
          (entrada.formaPagamento === FORMA_PAGAMENTO.CORTESIA ? entrada.valorCentavos : 0)
        const valorRestanteCentavos =
          totalPedidoCentavos - (valorPagoCentavos + valorCortesiaCentavos)

        repositorioPagamento.inserir(pedido.id, sessao.id, pagamentoInformado)

        repositorioPedido.atualizarValoresPagamento({
          pedidoId: pedido.id,
          valorPagoCentavos,
          valorCortesiaCentavos,
        })

        repositorioPedido.atualizarTotais({
          pedidoId: pedido.id,
          subtotalCentavos: Number(pedido.subtotalCentavos) || 0,
          descontoItensCentavos: Number(pedido.descontoItensCentavos) || 0,
          descontoPedidoCentavos: Number(pedido.descontoPedidoCentavos) || 0,
          totalCentavos: totalPedidoCentavos,
          valorRestanteCentavos,
        })

        const fiscalSolicitado =
          entrada.fiscalSolicitado ?? pedido.fiscalSolicitado
        const fiscalCpfDestinatario =
          entrada.fiscalCpfDestinatario === undefined
            ? pedido.fiscalCpfDestinatario
            : entrada.fiscalCpfDestinatario
        if (
          entrada.fiscalSolicitado !== undefined ||
          entrada.fiscalCpfDestinatario !== undefined
        ) {
          const documento = resolverDocumentoNota(fiscalCpfDestinatario)
          if (!documento.ok) {
            throw new ErroPedidos(CODIGOS_ERRO_PEDIDOS.ENTRADA_INVALIDA, documento.motivo)
          }
          repositorioPedido.atualizarSolicitacaoFiscal({
            pedidoId: pedido.id,
            fiscalSolicitado,
            fiscalCpfDestinatario: documento.documento,
          })
        }

        if (valorRestanteCentavos === 0) {
          const avaliacao = avaliarEmissaoNfce({
            pedido: { ...pedido, totalCentavos: totalPedidoCentavos },
            itens: itensAtivos,
            fiscalSolicitado,
            fiscalCpfDestinatario,
            valorPagoAposPagamento: valorPagoCentavos,
            valorCortesiaAposPagamento: valorCortesiaCentavos,
            exigirValorPago: true,
          })
          if (!avaliacao.ok) {
            throw new ErroPedidos(CODIGOS_ERRO_PEDIDOS.ENTRADA_INVALIDA, avaliacao.motivo)
          }

          repositorioPedido.finalizar(pedido.id)

          if (pedido.mesaId) {
            const mesaAntes = repositorioMesa.buscarPorId(pedido.mesaId)
            const encerrado =
              pedido.tipo === TIPO_PEDIDO.MESA
                ? encerrarAgrupamentoAtivoNaConexao(conexao, {
                    pedidoId: pedido.id,
                    motivo: MOTIVO_ENCERRAMENTO_AGRUPAMENTO.PEDIDO_FINALIZADO,
                    liberarMesaPrincipal: true,
                  })
                : null

            if (!encerrado) {
              atualizarStatusMesaNaConexao(conexao, pedido.mesaId, STATUS_MESA.LIVRE)
            }

            if (pedido.tipo === TIPO_PEDIDO.MESA) {
              inserirMovimentacaoNaConexao(conexao, {
                pedidoId: pedido.id,
                tipo: TIPO_MOVIMENTACAO_MESA.PEDIDO_FINALIZADO,
                mesaOrigemId: pedido.mesaId,
                mesaAgrupamentoId: pedido.mesaAgrupamentoId,
                dadosAntes: {
                  pedidoId: pedido.id,
                  status: pedido.status,
                  mesa: mesaAntes ? snapshotMesa(mesaAntes) : null,
                },
                dadosDepois: {
                  pedidoId: pedido.id,
                  status: STATUS_PEDIDO.FINALIZADO,
                },
              })
            }
          }
        }

        registrarEventoPedidoSync(pedido.id, OPERACAO_SYNC.UPDATE, conexao)
        registrarAcaoAuditoria(
          {
            acao: 'PAGAMENTO',
            resumo: `Registrou pagamento no pedido ${pedido.referencia ?? pedido.id}`,
            entidade: 'PEDIDO',
            entidadeId: pedido.id,
            detalhes: {
              formaPagamento: entrada.formaPagamento,
              valorCentavos: entrada.valorCentavos,
            },
          },
          conexao,
        )
        return {
          pedidoId: pedido.id,
          totalPedidoCentavos,
          totalPagoCentavos: valorPagoCentavos,
          valorRestanteCentavos,
        }
      })

      persistirConexaoBanco(conexao)
      registrarInfo('Pagamento de mesa registrado', {
        operacao: 'pagamento.registrar',
        pedidoId: resultado.pedidoId,
        duracaoMs: Date.now() - inicioMs,
        finalizou: resultado.valorRestanteCentavos === 0,
      })

      return {
        ...resultado,
        pagamentos: repositorioPagamento.listarPorPedido(resultado.pedidoId),
      }
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : String(erro)
      const travou =
        /SQLITE_BUSY|database is locked|cannot start a transaction within a transaction/i.test(
          mensagem,
        )
      if (travou) {
        registrarErro(
          'Fechamento de mesa travou e pode ser tentado de novo',
          {
            operacao: 'pagamento.registrar',
            pedidoId: entrada.pedidoId,
            duracaoMs: Date.now() - inicioMs,
          },
          erro,
        )
        throw new ErroPedidos(
          CODIGOS_ERRO_PEDIDOS.ENTRADA_INVALIDA,
          'O fechamento travou por um instante. Tente de novo, sem fechar o sistema.',
        )
      }
      if (!(erro instanceof ErroPedidos)) {
        registrarErro(
          'Falha ao registrar pagamento',
          {
            operacao: 'pagamento.registrar',
            pedidoId: entrada.pedidoId,
            duracaoMs: Date.now() - inicioMs,
          },
          erro,
        )
      }
      throw erro
    }
  }
}

export const registrarPagamentoPedido = criarRegistrarPagamentoPedido()
