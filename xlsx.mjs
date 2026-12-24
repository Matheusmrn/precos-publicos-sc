// Leitor mínimo de planilha .xlsx (zip + XML), sem dependências.
// Só o necessário para as planilhas públicas da ANP e do Banco Mundial: valores de células,
// textos compartilhados e textos embutidos. Datas chegam como número de série do Excel.
import { inflateRawSync } from 'node:zlib'

/** Lista os arquivos de um zip: nome → bytes descompactados (sob demanda). */
export function abrirZip(bytes) {
  const b = Buffer.from(bytes)
  let fim = -1
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--) {
    if (b.readUInt32LE(i) === 0x06054b50) { fim = i; break }
  }
  if (fim < 0) throw new Error('Arquivo não é um zip (planilha)')
  const total = b.readUInt16LE(fim + 10)
  let p = b.readUInt32LE(fim + 16)
  const entradas = new Map()
  for (let k = 0; k < total; k++) {
    if (b.readUInt32LE(p) !== 0x02014b50) throw new Error('Índice do zip inválido')
    const metodo = b.readUInt16LE(p + 10)
    const tamanho = b.readUInt32LE(p + 20)
    const nLen = b.readUInt16LE(p + 28), eLen = b.readUInt16LE(p + 30), cLen = b.readUInt16LE(p + 32)
    const local = b.readUInt32LE(p + 42)
    const nome = b.toString('utf8', p + 46, p + 46 + nLen)
    entradas.set(nome, { metodo, tamanho, local })
    p += 46 + nLen + eLen + cLen
  }
  return {
    nomes: [...entradas.keys()],
    ler(nome) {
      const e = entradas.get(nome)
      if (!e) return null
      const inicio = e.local + 30 + b.readUInt16LE(e.local + 26) + b.readUInt16LE(e.local + 28)
      const dados = b.subarray(inicio, inicio + e.tamanho)
      if (e.metodo === 0) return Buffer.from(dados)
      if (e.metodo === 8) return inflateRawSync(dados)
      throw new Error('Compressão de zip não suportada: ' + e.metodo)
    },
  }
}

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
export function textoXml(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
    return ENTIDADES[e] ?? m
  })
}

function textosCompartilhados(xml) {
  if (!xml) return []
  const lista = []
  for (const si of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    lista.push(textoXml([...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')))
  }
  return lista
}

/** "AB12" → 27 (coluna base 0). */
export function colunaIndice(ref) {
  const letras = /^[A-Z]+/.exec(ref)?.[0] ?? 'A'
  let n = 0
  for (const c of letras) n = n * 26 + (c.charCodeAt(0) - 64)
  return n - 1
}

/** Lê as linhas da aba pelo nome (ou a primeira aba). Cada linha é um array de string | number | null. */
export function lerAba(bytes, nomeAba = null) {
  const zip = abrirZip(bytes)
  const livro = zip.ler('xl/workbook.xml')?.toString('utf8') ?? ''
  const rels = zip.ler('xl/_rels/workbook.xml.rels')?.toString('utf8') ?? ''
  const abas = [...livro.matchAll(/<sheet\b[^>]*\bname="([^"]*)"[^>]*\br:id="([^"]*)"/g)].map((m) => ({ nome: textoXml(m[1]), rid: m[2] }))
  const aba = nomeAba ? abas.find((a) => a.nome === nomeAba) : abas[0]
  if (!aba) throw new Error(`Aba "${nomeAba}" não encontrada (abas: ${abas.map((a) => a.nome).join(', ')})`)
  const alvo = new RegExp(`<Relationship\\b[^>]*\\bId="${aba.rid}"[^>]*\\bTarget="([^"]*)"`).exec(rels)?.[1]
    ?? new RegExp(`<Relationship\\b[^>]*\\bTarget="([^"]*)"[^>]*\\bId="${aba.rid}"`).exec(rels)?.[1]
  if (!alvo) throw new Error('Caminho da aba não encontrado')
  const caminho = alvo.startsWith('/') ? alvo.slice(1) : 'xl/' + alvo.replace(/^\.\//, '')
  const textos = textosCompartilhados(zip.ler('xl/sharedStrings.xml')?.toString('utf8'))
  const xml = zip.ler(caminho)?.toString('utf8')
  if (!xml) throw new Error('Aba vazia: ' + caminho)
  const linhas = []
  for (const row of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const linha = []
    if (row[1]) {
      for (const c of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1]
        const ref = /\br="([A-Z]+)\d*"/.exec(attrs)?.[1]
        const tipo = /\bt="(\w+)"/.exec(attrs)?.[1]
        const corpo = c[2] ?? ''
        const v = /<v>([\s\S]*?)<\/v>/.exec(corpo)?.[1]
        let valor = null
        if (tipo === 's') valor = v !== undefined ? (textos[Number(v)] ?? null) : null
        else if (tipo === 'inlineStr') valor = textoXml([...corpo.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''))
        else if (tipo === 'str' || tipo === 'e') valor = v !== undefined ? textoXml(v) : null
        else if (tipo === 'b') valor = v === '1' ? 1 : 0
        else valor = v !== undefined && v !== '' ? Number(v) : null
        linha[ref ? colunaIndice(ref) : linha.length] = valor
      }
    }
    for (let i = 0; i < linha.length; i++) if (linha[i] === undefined) linha[i] = null
    linhas.push(linha)
  }
  return linhas
}

/** Número de série do Excel (sistema 1900) → "AAAA-MM-DD". */
export function dataExcel(serial) {
  const ms = Math.round((serial - 25569) * 86_400_000)
  return new Date(ms).toISOString().slice(0, 10)
}
