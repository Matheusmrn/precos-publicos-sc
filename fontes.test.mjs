import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { lerAba, dataExcel, colunaIndice } from './xlsx.mjs'
import { lerAnp, lerPtax, lerBancoMundial, converter, montarV2, valor4, linkPlanilhaBancoMundial, atualizacaoBancoMundial, urlPtax } from './fontes.mjs'

/** Monta um .xlsx mínimo (zip) com uma aba, para testar o leitor sem arquivo de verdade. */
function xlsx(linhas, nomeAba = 'Aba') {
  const textos = []
  const idx = (t) => { let i = textos.indexOf(t); if (i < 0) { textos.push(t); i = textos.length - 1 } return i }
  const col = (i) => { let s = ''; i += 1; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26) } return s }
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const rows = linhas.map((l, r) => `<row r="${r + 1}">${l.map((v, c) => v === null ? '' : typeof v === 'number'
    ? `<c r="${col(c)}${r + 1}"><v>${v}</v></c>` : `<c r="${col(c)}${r + 1}" t="s"><v>${idx(v)}</v></c>`).join('')}</row>`).join('')
  const arquivos = {
    'xl/workbook.xml': `<workbook xmlns:r="x"><sheets><sheet name="${nomeAba}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Type="t" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${rows}</sheetData></worksheet>`,
    'xl/sharedStrings.xml': `<sst>${textos.map((t) => `<si><t>${esc(t)}</t></si>`).join('')}</sst>`,
  }
  const partes = [], central = []
  let pos = 0
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const dados = deflateRawSync(Buffer.from(conteudo))
    const n = Buffer.from(nome)
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(dados.length, 18); local.writeUInt16LE(n.length, 26)
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(dados.length, 20); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(pos, 42)
    partes.push(local, n, dados); central.push(c, n)
    pos += 30 + n.length + dados.length
  }
  const cd = Buffer.concat(central)
  const fim = Buffer.alloc(22); fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(central.length / 2, 10); fim.writeUInt32LE(cd.length, 12); fim.writeUInt32LE(pos, 16)
  return Buffer.concat([...partes, cd, fim])
}

test('leitor de xlsx: textos, números, colunas vazias e datas do Excel', () => {
  const l = lerAba(xlsx([['a & b', null, 3.5], [1, 'x']]), 'Aba')
  assert.deepEqual(l, [['a & b', null, 3.5], [1, 'x']])
  assert.equal(colunaIndice('AB12'), 27)
  assert.equal(dataExcel(46369), '2026-12-13')
  assert.throws(() => lerAba(xlsx([[1]]), 'Outra'), /não encontrada/)
})

test('valor4 sem erro de arredondamento', () => {
  assert.equal(valor4(6.93), 69300)
  assert.equal(valor4('5.6779'), 56779)
  assert.equal(valor4('414,4'), 4144000)
  assert.equal(valor4(0.12345), 1235)
  assert.equal(valor4('..'), null)
  assert.equal(valor4('-'), null)
})

test('ANP: média do mês das semanas de SC, por produto', () => {
  const cab = ['DATA INICIAL', 'DATA FINAL', 'REGIÃO', 'ESTADO', 'PRODUTO', 'NÚMERO DE POSTOS PESQUISADOS', 'UNIDADE DE MEDIDA', 'PREÇO MÉDIO REVENDA']
  const linhas = [['título'], [], cab,
    [46363, 46369, 'SUL', 'SANTA CATARINA', 'OLEO DIESEL S10', 114, 'R$/l', 7.17],
    [46370, 46376, 'SUL', 'SANTA CATARINA', 'OLEO DIESEL S10', 113, 'R$/l', 7.12],
    [46370, 46376, 'SUL', 'SANTA CATARINA', 'OLEO DIESEL', 57, 'R$/l', 6.8],
    [46370, 46376, 'SUL', 'PARANA', 'OLEO DIESEL S10', 90, 'R$/l', 9.99],
    [46370, 46376, 'SUL', 'SANTA CATARINA', 'GLP', 90, 'R$/13kg', 110],
    [44000, 44006, 'SUL', 'SANTA CATARINA', 'OLEO DIESEL S10', 90, 'R$/l', 5],
  ]
  const r = lerAnp(lerAba(xlsx(linhas)))
  assert.deepEqual(r.get('diesel-s10-anp'), [{ mes: '2026-12', valor4: 71450, n: 2 }])
  assert.deepEqual(r.get('diesel-comum-anp'), [{ mes: '2026-12', valor4: 68000, n: 1 }])
  assert.throws(() => lerAnp([['DATA INICIAL', 'ESTADO']]), /sumiu/)
})

test('Banco Central: média mensal do dólar e endereço da consulta', () => {
  const r = lerPtax([{ data: '30/11/2026', valor: '5.60' }, { data: '01/12/2026', valor: '5.70' }, { data: '02/12/2026', valor: '5.6' }, { data: 'x', valor: '1' }])
  assert.deepEqual(r, [{ mes: '2026-11', valor4: 56000, n: 1 }, { mes: '2026-12', valor4: 56500, n: 2 }])
  assert.match(urlPtax('2026-12-24'), /dataInicial=01\/01\/2023&dataFinal=24\/12\/2026$/)
  assert.throws(() => lerPtax({}), /formato/)
})

test('Banco Mundial: colunas por nome, US$/t vira US$/kg, conversão pelo dólar do mês', () => {
  const nomes = ['Crude oil, average', 'Soybeans', 'Soybean meal', 'Maize', 'DAP', 'Urea ', 'Potassium chloride **']
  const linhas = [['World Bank'], ['Updated on December 02, 2026'], [null, ...nomes], [null, '($/bbl)', '($/mt)', '($/mt)', '($/mt)', '($/mt)', '($/mt)', '($/mt)'],
    ['2026M10', 60, 515, 453, 220.3, 803.1, 420, 357.5],
    ['2026M11', 61, 508, 450, 211.8, 779.8, 414.4, '..']]
  const r = lerBancoMundial(linhas)
  assert.deepEqual(r.get('ureia-mundo'), [{ mes: '2026-10', usd4: 4200 }, { mes: '2026-11', usd4: 4144 }])
  assert.deepEqual(r.get('cloreto-potassio-mundo'), [{ mes: '2026-10', usd4: 3575 }])
  assert.equal(atualizacaoBancoMundial(linhas), '2026-12-02')
  const c = converter(r.get('ureia-mundo'), [{ mes: '2026-11', valor4: 56645, n: 20 }])
  assert.deepEqual(c, [{ mes: '2026-11', valor4: 23474, n: 1, usd4: 4144, dolar4: 56645 }])
  const semUnidade = linhas.map((l, i) => (i === 3 ? [null, '($/bbl)', '(c/kg)'] : l))
  assert.throws(() => lerBancoMundial(semUnidade), /Unidade/)
  assert.equal(linkPlanilhaBancoMundial('<a href="https://thedocs.worldbank.org/en/doc/abc/related/CMO-Historical-Data-Monthly.xlsx">'), 'https://thedocs.worldbank.org/en/doc/abc/related/CMO-Historical-Data-Monthly.xlsx')
})

test('arquivo v2: junta fontes, mantém parte antiga de fonte que falhou e diz a fonte de cada série', () => {
  const conab = { arquivoAtualizadoEm: '2026-12-24', series: [{ id: 'milho-produtor', nome: 'Milho em grão', nivel: 'Recebido pelo produtor', produtoApp: 'milho', pontos: [{ mes: '2026-11', valor4: 9700, n: 1 }] }] }
  const ptax = [{ mes: '2026-11', valor4: 56645, n: 20 }]
  const bm = new Map([['ureia-mundo', [{ mes: '2026-11', usd4: 4144 }]]])
  const anp = new Map([['diesel-s10-anp', [{ mes: '2026-12', valor4: 71450, n: 2 }]], ['diesel-comum-anp', []]])
  const v1 = montarV2(null, conab, { anp, ptax, bancoMundial: bm, bancoMundialAtualizadoEm: '2026-12-02' }, { coletadoEm: '2026-12-24T10:00:00Z' })
  assert.equal(v1.versao, 2)
  assert.deepEqual(v1.series.map((s) => [s.id, s.fonte, s.mostrar]), [['milho-produtor', 'conab', 'saca'], ['diesel-s10-anp', 'anp', 'L'], ['dolar', 'bcb', 'US$'], ['ureia-mundo', 'banco-mundial', 't']])
  assert.equal(v1.fontes.find((f) => f.id === 'banco-mundial').atualizadoEm, '2026-12-02')
  // Segunda coleta: ANP e Banco Mundial falharam → mantém o que havia.
  const v2 = montarV2(v1, conab, { anp: null, ptax: [{ mes: '2026-12', valor4: 56927, n: 18 }], bancoMundial: null }, { coletadoEm: '2026-12-25T10:00:00Z' })
  assert.deepEqual(v2.series.find((s) => s.id === 'diesel-s10-anp').pontos, [{ mes: '2026-12', valor4: 71450, n: 2 }])
  assert.equal(v2.series.find((s) => s.id === 'dolar').pontos.length, 2)
  assert.equal(v2.series.find((s) => s.id === 'ureia-mundo').pontos[0].valor4, 23474)
  assert.equal(v2.fontes.find((f) => f.id === 'anp').atualizadoEm, '2026-12-24')
})
