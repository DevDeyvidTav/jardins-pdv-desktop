import { describe, expect, it } from 'vitest'
import { decidirLiberacaoTransacao } from '../../../src/main/database/liberar-transacao'

describe('decidirLiberacaoTransacao', () => {
  it('mantem a conexao quando nao ha transacao aberta', () => {
    expect(decidirLiberacaoTransacao(false, 0)).toBe('manter')
  })

  it('reverte transacao que ficou aberta sem contador, para o fechamento seguir sem reiniciar', () => {
    expect(decidirLiberacaoTransacao(true, 0)).toBe('reverter')
  })

  it('reseta contador perdido quando o banco ja nao esta em transacao', () => {
    expect(decidirLiberacaoTransacao(false, 1)).toBe('resetar-contador')
  })

  it('nao mexe em transacao que ainda esta em andamento', () => {
    expect(decidirLiberacaoTransacao(true, 1)).toBe('manter')
  })
})
