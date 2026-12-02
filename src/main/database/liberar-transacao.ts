export function decidirLiberacaoTransacao(
  emTransacao: boolean,
  profundidade: number,
): 'reverter' | 'resetar-contador' | 'manter' {
  if (!emTransacao && profundidade > 0) {
    return 'resetar-contador'
  }
  if (emTransacao && profundidade === 0) {
    return 'reverter'
  }
  return 'manter'
}
