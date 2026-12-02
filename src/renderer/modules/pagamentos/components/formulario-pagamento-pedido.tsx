import { useEffect, useState, type FormEvent } from 'react'
import {
  FORMA_PAGAMENTO,
  ROTULOS_FORMA_PAGAMENTO,
  type PagamentoInformado,
} from '@shared/types/pagamento-pedido'
import { converterReaisParaCentavos, formatarMoeda } from '@shared/utils/moeda'
import { resolverValorDinheiro } from '@shared/utils/resolver-pagamento-parcial'
import {
  mascararCpfCnpj,
  normalizarDocumentoNota,
  situacaoDocumentoNota,
} from '@shared/utils/cpf'

interface SolicitacaoFiscalFormulario {
  solicitado: boolean
  cpf: string
  aviso?: string | null
  onChange: (solicitado: boolean, cpf: string) => void
}

interface Props {
  totalCentavos: number
  /** Pagamentos ja registrados no pedido ou na parte, sem contar o valor deste formulario. */
  valorJaPagoCentavos?: number
  erroExterno?: string | null
  permitirTalao?: boolean
  fiscal?: SolicitacaoFiscalFormulario
  onConfirmar: (pagamento: PagamentoInformado) => Promise<boolean>
}

function formatarCentavosParaInput(centavos: number): string {
  return (centavos / 100).toFixed(2).replace('.', ',')
}

const FORMAS_BASE: PagamentoInformado['formaPagamento'][] = [
  FORMA_PAGAMENTO.DINHEIRO,
  FORMA_PAGAMENTO.CARTAO_CREDITO,
  FORMA_PAGAMENTO.CARTAO_DEBITO,
  FORMA_PAGAMENTO.PIX_MAQUINETA,
  FORMA_PAGAMENTO.PIX_CNPJ,
  FORMA_PAGAMENTO.CORTESIA,
]

export function FormularioPagamentoPedido({
  totalCentavos,
  valorJaPagoCentavos = 0,
  erroExterno = null,
  permitirTalao = false,
  fiscal,
  onConfirmar,
}: Props) {
  const [formaPagamento, setFormaPagamento] = useState<PagamentoInformado['formaPagamento']>(
    FORMA_PAGAMENTO.DINHEIRO,
  )
  const [valor, setValor] = useState(formatarCentavosParaInput(totalCentavos))
  const [motivoCortesia, setMotivoCortesia] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [cpfLocal, setCpfLocal] = useState(mascararCpfCnpj(fiscal?.cpf ?? ''))
  const [documentoTocado, setDocumentoTocado] = useState(false)
  const situacaoDocumento = situacaoDocumentoNota(cpfLocal)
  const documentoPendente =
    Boolean(fiscal?.solicitado) &&
    (situacaoDocumento === 'incompleto' || situacaoDocumento === 'invalido')
  const mostrarAvisoDocumento =
    documentoPendente && (documentoTocado || situacaoDocumento === 'invalido')

  useEffect(() => {
    setCpfLocal(mascararCpfCnpj(fiscal?.cpf ?? ''))
  }, [fiscal?.cpf])

  const formas = permitirTalao
    ? [...FORMAS_BASE.slice(0, 5), FORMA_PAGAMENTO.TALAO, FORMA_PAGAMENTO.CORTESIA]
    : FORMAS_BASE
  const ehDinheiro = formaPagamento === FORMA_PAGAMENTO.DINHEIRO

  useEffect(() => {
    setValor(formatarCentavosParaInput(totalCentavos))
  }, [totalCentavos])

  useEffect(() => {
    if (!permitirTalao && formaPagamento === FORMA_PAGAMENTO.TALAO) {
      setFormaPagamento(FORMA_PAGAMENTO.DINHEIRO)
    }
  }, [permitirTalao, formaPagamento])

  async function confirmar(evento: FormEvent) {
    evento.preventDefault()

    if (documentoPendente) {
      setDocumentoTocado(true)
      setErro('CPF ou CNPJ da nota incompleto ou invalido. Corrija ou apague o campo.')
      return
    }

    const valorDigitado = converterReaisParaCentavos(valor)

    if (valorDigitado === null || valorDigitado <= 0) {
      setErro('Informe um valor maior que zero.')
      return
    }

    const resolvido = ehDinheiro
      ? resolverValorDinheiro({
          valorDigitadoCentavos: valorDigitado,
          restanteCentavos: totalCentavos,
        })
      : { valorCentavos: valorDigitado, valorRecebidoCentavos: undefined }

    if (resolvido.valorCentavos <= 0) {
      setErro('Informe um valor maior que zero.')
      return
    }

    if (!ehDinheiro && resolvido.valorCentavos > totalCentavos) {
      setErro('Pagamento nao pode ser maior que o valor restante.')
      return
    }

    if (
      formaPagamento === FORMA_PAGAMENTO.CORTESIA &&
      motivoCortesia.trim().length === 0
    ) {
      setErro('Informe o motivo da cortesia.')
      return
    }

    setErro(null)
    setEnviando(true)

    try {
      const ok = await onConfirmar({
        formaPagamento,
        valorCentavos: resolvido.valorCentavos,
        valorRecebidoCentavos: resolvido.valorRecebidoCentavos,
        motivoCortesia:
          formaPagamento === FORMA_PAGAMENTO.CORTESIA
            ? motivoCortesia.trim()
            : undefined,
      })

      if (ok) {
        setMotivoCortesia('')
      } else if (!erroExterno) {
        setErro('Nao foi possivel registrar o pagamento.')
      }
    } finally {
      setEnviando(false)
    }
  }

  const mensagemErro = erro ?? erroExterno
  const valorDigitado = converterReaisParaCentavos(valor)
  const resolvidoDinheiro =
    ehDinheiro && valorDigitado != null && valorDigitado > 0
      ? resolverValorDinheiro({
          valorDigitadoCentavos: valorDigitado,
          restanteCentavos: totalCentavos,
        })
      : null
  const valorDestePagamento = ehDinheiro
    ? (resolvidoDinheiro?.valorCentavos ?? null)
    : valorDigitado != null && valorDigitado > 0
      ? valorDigitado
      : null
  const trocoCentavos = resolvidoDinheiro?.trocoCentavos ?? 0
  const restanteAposPagamento =
    valorDestePagamento != null ? Math.max(0, totalCentavos - valorDestePagamento) : null
  const ehParcial = restanteAposPagamento != null && restanteAposPagamento > 0

  return (
    <form
      className="formulario-pagamento"
      data-testid="formulario-pagamento"
      onSubmit={(evento) => void confirmar(evento)}
    >
      <strong>Pagamento</strong>
      <div className="formulario-pagamento__campos">
        <label className="formulario-pagamento__campo">
          Forma
          <select
            data-testid="campo-forma-pagamento"
            value={formaPagamento}
            onChange={(evento) =>
              setFormaPagamento(evento.target.value as PagamentoInformado['formaPagamento'])
            }
            disabled={enviando}
          >
            {formas.map((forma) => (
              <option key={forma} value={forma}>
                {ROTULOS_FORMA_PAGAMENTO[forma]}
              </option>
            ))}
          </select>
        </label>
        <label className="formulario-pagamento__campo">
          {ehDinheiro ? 'Valor recebido' : 'Deste pagamento'}
          <input
            data-testid="campo-valor-pagamento"
            value={valor}
            onChange={(evento) => setValor(evento.target.value)}
            placeholder="0,00"
            inputMode="decimal"
            disabled={enviando}
            aria-label={ehDinheiro ? 'Valor em dinheiro' : 'Valor do pagamento'}
          />
        </label>
        {formaPagamento === FORMA_PAGAMENTO.CORTESIA ? (
          <input
            data-testid="campo-motivo-cortesia"
            value={motivoCortesia}
            onChange={(evento) => setMotivoCortesia(evento.target.value)}
            placeholder="Motivo da cortesia"
            disabled={enviando}
          />
        ) : null}
      </div>
      {fiscal ? (
        <div className="formulario-pagamento__fiscal" data-testid="bloco-fiscal-nfce">
          <label>
            <input
              type="checkbox"
              data-testid="campo-emitir-nfce"
              checked={fiscal.solicitado}
              onChange={(evento) =>
                fiscal.onChange(
                  evento.target.checked,
                  situacaoDocumento === 'valido'
                    ? normalizarDocumentoNota(cpfLocal)
                    : '',
                )
              }
              disabled={enviando}
            />
            Emitir NFC-e
          </label>
          {fiscal.solicitado ? (
            <input
              data-testid="campo-cpf-nfce"
              value={cpfLocal}
              onChange={(evento) => {
                const mascarado = mascararCpfCnpj(evento.target.value)
                setCpfLocal(mascarado)
                setErro(null)
                // So envia ao pedido quando o documento esta vazio ou completo e valido.
                // Enquanto digita (ex.: 11 digitos de um CNPJ) nao dispara erro; o envio
                // do pagamento fica bloqueado ate o campo ficar valido ou vazio.
                const situacao = situacaoDocumentoNota(mascarado)
                if (situacao === 'vazio' || situacao === 'valido') {
                  fiscal.onChange(true, normalizarDocumentoNota(mascarado))
                }
              }}
              onBlur={() => setDocumentoTocado(true)}
              aria-invalid={mostrarAvisoDocumento}
              placeholder="CPF ou CNPJ na nota (opcional)"
              inputMode="numeric"
              maxLength={18}
              disabled={enviando}
              aria-label="CPF ou CNPJ na nota"
            />
          ) : null}
          {mostrarAvisoDocumento ? (
            <p role="status" data-testid="aviso-documento-nota">
              {situacaoDocumento === 'invalido'
                ? 'CNPJ invalido. Confira os digitos.'
                : 'CPF ou CNPJ incompleto ou invalido.'}
            </p>
          ) : null}
          {fiscal.aviso ? (
            <p data-testid="aviso-fiscal-nfce">{fiscal.aviso}</p>
          ) : null}
        </div>
      ) : null}
      {mensagemErro ? (
        <p role="alert" data-testid="erro-pagamento">
          {mensagemErro}
        </p>
      ) : null}
      <button
        type="submit"
        data-testid="botao-confirmar-pagamento"
        disabled={enviando || totalCentavos <= 0}
      >
        Confirmar pagamento
      </button>
      {ehDinheiro ? (
        <dl className="formulario-pagamento__detalhe" data-testid="detalhe-pagamento-dinheiro">
          <div>
            <dt>Forma</dt>
            <dd>{ROTULOS_FORMA_PAGAMENTO[formaPagamento]}</dd>
          </div>
          <div>
            <dt>Já pago</dt>
            <dd data-testid="detalhe-ja-pago">{formatarMoeda(valorJaPagoCentavos)}</dd>
          </div>
          <div>
            <dt>Neste pagamento</dt>
            <dd data-testid="detalhe-neste-pagamento">
              {formatarMoeda(valorDestePagamento ?? 0)}
            </dd>
          </div>
          <div>
            <dt>Troco</dt>
            <dd
              data-testid="valor-troco"
              className={trocoCentavos > 0 ? 'formulario-pagamento__troco' : undefined}
            >
              {formatarMoeda(trocoCentavos)}
            </dd>
          </div>
          <div>
            <dt>Restante</dt>
            <dd data-testid="detalhe-restante">
              {formatarMoeda(restanteAposPagamento ?? totalCentavos)}
            </dd>
          </div>
        </dl>
      ) : (
        <p>Restante: {formatarMoeda(totalCentavos)}</p>
      )}
      {ehParcial ? (
        <p className="formulario-pagamento__parcial" data-testid="aviso-pagamento-parcial">
          Pagamento parcial. Ainda restará {formatarMoeda(restanteAposPagamento)}.
        </p>
      ) : null}
    </form>
  )
}
