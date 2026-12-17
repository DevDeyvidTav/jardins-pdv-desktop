import { execFileSync } from 'node:child_process'

export type NotaFiscalNoPostgres = {
  status: string
  chaveAcesso: string | null
  fiscalCpfDestinatario: string | null
  numero: number | null
}

const CONTAINER =
  process.env.E2E_PG_CONTAINER ?? process.env.DOCKER_PG_CONTAINER ?? 'api-postgres-1'

function executarSql(sql: string): string {
  return execFileSync(
    'docker',
    [
      'exec',
      CONTAINER,
      'psql',
      '-U',
      'pdv',
      '-d',
      'pdv_jardins',
      '-t',
      '-A',
      '-F',
      '|',
      '-c',
      sql,
    ],
    { encoding: 'utf8' },
  ).trim()
}

/** Consulta `documento_fiscal` + CNPJ no pedido no Postgres do docker-compose da API. */
export function consultarNotaFiscalNoDocker(pedidoId: string): NotaFiscalNoPostgres | null {
  const idSeguro = pedidoId.replace(/'/g, '')
  const linha = executarSql(
    `SELECT df.status, COALESCE(df.chave_acesso, ''), COALESCE(p.fiscal_cpf_destinatario, ''), COALESCE(df.numero::text, '')
     FROM documento_fiscal df
     INNER JOIN pedido p ON p.id = df.pedido_id
     WHERE df.pedido_id = '${idSeguro}'
     ORDER BY df.criado_em DESC
     LIMIT 1`,
  )

  if (!linha) {
    return null
  }

  const [status, chaveAcesso, fiscalCpfDestinatario, numero] = linha.split('|')
  return {
    status: status ?? '',
    chaveAcesso: chaveAcesso || null,
    fiscalCpfDestinatario: fiscalCpfDestinatario || null,
    numero: numero ? Number(numero) : null,
  }
}

export function dockerPostgresDisponivel(): boolean {
  try {
    execFileSync('docker', ['exec', CONTAINER, 'pg_isready', '-U', 'pdv'], {
      encoding: 'utf8',
      stdio: 'pipe',
    })
    return true
  } catch {
    return false
  }
}