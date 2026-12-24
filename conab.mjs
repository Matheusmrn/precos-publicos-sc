// Leitura do arquivo público da Conab "PrecosMensalUF.txt" (Portal de Informações).
// Funções puras: sem rede e sem disco, para poder testar.

export const URL_CONAB = 'https://portaldeinformacoes.conab.gov.br/downloads/arquivos/PrecosMensalUF.txt'
export const PAGINA_CONAB = 'https://portaldeinformacoes.conab.gov.br/download-arquivos.html'
export const CABECALHO = 'produto;classificao_produto;id_produto;uf;regiao;ano;mes;dsc_nivel_comercializacao;valor_produto_kg'

/** Séries coletadas: produto e nível exatamente como a Conab escreve (sem espaços nas pontas). */
export const SERIES = [
  { id: 'milho-produtor', produto: 'MILHO', nivel: 'PREÇO RECEBIDO P/ PRODUTOR', nome: 'Milho em grão', nomeNivel: 'Recebido pelo produtor', produtoApp: 'milho' },
  { id: 'milho-atacado', produto: 'MILHO', nivel: 'ATACADO', nome: 'Milho em grão', nomeNivel: 'Atacado', produtoApp: 'milho' },
  { id: 'soja-produtor', produto: 'SOJA', nivel: 'PREÇO RECEBIDO P/ PRODUTOR', nome: 'Soja em grão', nomeNivel: 'Recebido pelo produtor', produtoApp: 'soja' },
  { id: 'soja-atacado', produto: 'SOJA', nivel: 'ATACADO', nome: 'Soja em grão', nomeNivel: 'Atacado', produtoApp: 'soja' },
  { id: 'trigo-produtor', produto: 'TRIGO', nivel: 'PREÇO RECEBIDO P/ PRODUTOR', nome: 'Trigo em grão', nomeNivel: 'Recebido pelo produtor', produtoApp: null },
  { id: 'leite-produtor', produto: 'LEITE DE VACA', nivel: 'PREÇO RECEBIDO P/ PRODUTOR', nome: 'Leite de vaca', nomeNivel: 'Recebido pelo produtor', produtoApp: 'leite' },
  { id: 'ureia', produto: 'UREIA', nivel: 'PREÇO PAGO PELO PRODUTOR', nome: 'Ureia', nomeNivel: 'Pago pelo produtor', produtoApp: 'ureia' },
  { id: 'superfosfato-simples', produto: 'SUPERFOSFATO SIMPLES', nivel: 'PREÇO PAGO PELO PRODUTOR', nome: 'Superfosfato simples', nomeNivel: 'Pago pelo produtor', produtoApp: null },
  { id: 'cloreto-potassio', produto: 'CLORETO DE POTASSIO', nivel: 'PREÇO PAGO PELO PRODUTOR', nome: 'Cloreto de potássio', nomeNivel: 'Pago pelo produtor', produtoApp: null },
  { id: 'calcario-dolomitico', produto: 'CALCARIO DOLOMITICO', nivel: 'PREÇO PAGO PELO PRODUTOR', nome: 'Calcário dolomítico', nomeNivel: 'Pago pelo produtor', produtoApp: null },
  { id: 'semente-aveia', produto: 'SEMENTE DE AVEIA', nivel: 'PREÇO PAGO PELO PRODUTOR', nome: 'Semente de aveia', nomeNivel: 'Pago pelo produtor', produtoApp: null },
  { id: 'oleo-diesel', produto: 'OLEO DIESEL', nivel: 'PREÇO PAGO PELO PRODUTOR', nome: 'Óleo diesel', nomeNivel: 'Pago pelo produtor', produtoApp: null },
]

/** "1,05" → 10500 (reais com 4 casas implícitas), sem passar por número decimal. */
export function lerValor4(texto) {
  const t = texto.trim()
  const m = /^(\d+)(?:,(\d{1,4}))?$/.exec(t)
  if (!m) return null
  return Number(m[1]) * 10_000 + Number((m[2] ?? '').padEnd(4, '0'))
}

/**
 * Lê o texto (já decodificado de Latin-1) e devolve, para a UF pedida, a média de cada mês
 * de cada série. Linhas sem valor são ignoradas. Cabeçalho diferente = erro (o arquivo mudou).
 */
export function lerConab(texto, uf = 'SC') {
  const linhas = texto.split(/\r?\n/)
  if ((linhas[0] ?? '').trim() !== CABECALHO) throw new Error('Cabeçalho do arquivo da Conab mudou: ' + (linhas[0] ?? '').slice(0, 200))
  const somas = new Map() // `${id}|${mes}` → { soma, n }
  for (const linha of linhas.slice(1)) {
    if (!linha.trim()) continue
    const c = linha.split(';').map((x) => x.trim())
    if (c.length !== 9 || c[3] !== uf) continue
    const serie = SERIES.find((s) => s.produto === c[0] && s.nivel === c[7])
    if (!serie) continue
    const ano = Number(c[5]), mes = Number(c[6])
    const valor = lerValor4(c[8])
    if (!Number.isInteger(ano) || !(mes >= 1 && mes <= 12) || valor === null || valor <= 0) continue
    const chave = `${serie.id}|${ano}-${String(mes).padStart(2, '0')}`
    const s = somas.get(chave) ?? { soma: 0, n: 0 }
    s.soma += valor
    s.n += 1
    somas.set(chave, s)
  }
  const saida = new Map(SERIES.map((s) => [s.id, []]))
  for (const [chave, { soma, n }] of somas) {
    const [id, mes] = chave.split('|')
    saida.get(id).push({ mes, valor4: Math.round(soma / n), n })
  }
  for (const pontos of saida.values()) pontos.sort((a, b) => a.mes.localeCompare(b.mes))
  return saida
}

/**
 * Junta o que já estava publicado com a leitura nova: o arquivo da Conab só traz 12 meses,
 * então os meses antigos são mantidos; um mês que aparece de novo é substituído (a Conab revisa).
 */
export function juntar(anterior, novo, { coletadoEm, arquivoAtualizadoEm, uf = 'SC' }) {
  const series = SERIES.map((s) => {
    const antes = anterior?.series?.find((x) => x.id === s.id)?.pontos ?? []
    const porMes = new Map(antes.map((p) => [p.mes, p]))
    for (const p of novo.get(s.id) ?? []) porMes.set(p.mes, p)
    return {
      id: s.id,
      nome: s.nome,
      nivel: s.nomeNivel,
      produtoApp: s.produtoApp,
      unidade: 'kg',
      pontos: [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes)),
    }
  })
  return {
    versao: 1,
    fonte: 'Conab, Portal de Informações (preços agropecuários mensais por UF)',
    link: PAGINA_CONAB,
    uf,
    coletadoEm,
    arquivoAtualizadoEm,
    series,
  }
}

/** Mesmos dados = não precisa gravar (só a data da coleta mudaria). */
export function mesmosDados(a, b) {
  return JSON.stringify(a?.series ?? null) === JSON.stringify(b?.series ?? null) && a?.arquivoAtualizadoEm === b?.arquivoAtualizadoEm
}
