import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { lerAba, dataExcel, colunaIndice } from './xlsx.mjs'
import { lerAnp, lerPtax, lerBancoMundial, converter, montarV2, valor4, linkPlanilhaBancoMundial, atualizacaoBancoMundial, urlPtax, lerBp, lerConabSemanal, lerConabInsumos, lerAneel, lerIpca, lerSelic, urlAneel, urlSelic, CABECALHO_CONAB_SEMANAL, CABECALHO_CONAB_INSUMOS, mesmosDadosV2 } from './fontes.mjs'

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
  const nomes = ['Crude oil, average', 'Soybeans', 'Soybean meal', 'Maize', 'DAP', 'Urea ', 'Potassium chloride **', 'Wheat, US SRW', 'Wheat, US HRW', 'Beef **', 'TSP']
  const linhas = [['World Bank'], ['Updated on December 02, 2026'], [null, ...nomes], [null, '($/bbl)', '($/mt)', '($/mt)', '($/mt)', '($/mt)', '($/mt)', '($/mt)', '($/mt)', '($/mt)', '($/kg)', '($/mt)'],
    ['2026M10', 60, 515, 453, 220.3, 803.1, 420, 357.5, 250, 290, 7.1, 680],
    ['2026M11', 61, 508, 450, 211.8, 779.8, 414.4, '..', 239.4, 281, 7.02, 675.6]]
  const r = lerBancoMundial(linhas)
  assert.deepEqual(r.get('ureia-mundo'), [{ mes: '2026-10', usd4: 4200 }, { mes: '2026-11', usd4: 4144 }])
  assert.deepEqual(r.get('cloreto-potassio-mundo'), [{ mes: '2026-10', usd4: 3575 }])
  assert.equal(atualizacaoBancoMundial(linhas), '2026-12-02')
  assert.deepEqual(r.get('trigo-mundo').at(-1), { mes: '2026-11', usd4: 2810 }) // HRW, não SRW
  assert.deepEqual(r.get('carne-bovina-mundo').at(-1), { mes: '2026-11', usd4: 70200 }) // já vem por kg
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

test('pontos-base com sinal e valor4 aceita ",00"', () => {
  assert.equal(lerBp('0.36'), 36)
  assert.equal(lerBp('-0,02'), -2)
  assert.equal(lerBp('13.75'), 1375)
  assert.equal(lerBp('4.825'), 483)
  assert.equal(lerBp('...'), null)
  assert.equal(valor4(',00'), 0)
  assert.equal(valor4(','), null)
})

test('Conab semanal: média das semanas do mês em SC; n = semanas', () => {
  const t = [CABECALHO_CONAB_SEMANAL,
    'MILHO ;EM GRÃOS ;1;SC ;SUL ;2026;12;30-11-2026 - 04-12-2026 ;1;PREÇO RECEBIDO P/ PR;0,98',
    'MILHO ;EM GRÃOS ;1;SC ;SUL ;2026;12;07-12-2026 - 11-12-2026 ;2;PREÇO RECEBIDO P/ PR;0,97',
    'MILHO ;EM GRÃOS ;1;SC ;SUL ;2026;12;14-12-2026 - 18-12-2026 ;3;PREÇO RECEBIDO P/ PR;0,96',
    'MILHO ;EM GRÃOS ;1;PR ;SUL ;2026;12;14-12-2026 - 18-12-2026 ;3;PREÇO RECEBIDO P/ PR;9,99',
    'LEITE DE VACA ;IN NATURA ;2;SC ;SUL ;2026;12;30-11-2026 - 04-12-2026 ;1;PREÇO RECEBIDO P/ PR;2,57',
    'FEIJAO ;X ;3;SC ;SUL ;2026;12;30-11-2026 - 04-12-2026 ;1;PREÇO RECEBIDO P/ PR;5'].join('\n')
  const r = lerConabSemanal(t)
  assert.deepEqual(r.get('milho-produtor-sem'), [{ mes: '2026-12', valor4: 9700, n: 3 }])
  assert.deepEqual(r.get('leite-produtor-sem'), [{ mes: '2026-12', valor4: 25700, n: 1 }])
  assert.throws(() => lerConabSemanal('outro;cabecalho'), /mudou/)
})

test('Conab municípios: só itens comparáveis (unidade e tipo), média dos municípios', () => {
  const l = (p, c, mun, mes, v, u) => `${p};${c};1;${mun};1;SC;SUL;2026;${mes};PREÇO PAGO PELO PRODUTOR;${v};${u};`
  const t = [CABECALHO_CONAB_INSUMOS,
    l('ENERGIA ELETRICA', 'NÃO INFORMADO', 'A', 9, '0.96', 'kwh'), l('ENERGIA ELETRICA', 'NÃO INFORMADO', 'B', 9, '0.86', 'kwh'),
    l('DIARISTA', 'SERVIÇOS GERAIS', 'A', 9, '200.0', 'diária'), l('DIARISTA SEM ENCARGOS', 'SERVIÇOS GERAIS SEM ENCARGOS', 'B', 9, '170.0', 'diária'),
    l('DIARISTA SEM ENCARGOS', 'PLANTIO SEM ENCARGOS', 'C', 9, '0.75', 'm'), l('TERRA NUA', 'NÃO INFORMADO', 'A', 3, '72000.0', 'ha'),
    l('ARAME', 'FARPADO', 'A', 9, '376.81', 'un')].join('\n')
  const r = lerConabInsumos(t)
  assert.deepEqual(r.get('energia-conab'), [{ mes: '2026-09', valor4: 9100, n: 2 }])
  assert.deepEqual(r.get('diaria-conab'), [{ mes: '2026-09', valor4: 1_850_000, n: 2 }])
  assert.deepEqual(r.get('terra-nua-conab'), [{ mes: '2026-03', valor4: 720_000_000, n: 1 }])
})

test('ANEEL: TUSD + TE da tarifa de aplicação, um ponto por mês em vigor', () => {
  const reg = (inicio, fim, tusd, te, extra = {}) => ({ DscBaseTarifaria: 'Tarifa de Aplicação', DscSubClasse: 'Não se aplica', DscDetalhe: 'Não se aplica', NomPostoTarifario: 'Não se aplica', DscUnidadeTerciaria: 'MWh', DatInicioVigencia: inicio, DatFimVigencia: fim, VlrTUSD: tusd, VlrTE: te, ...extra })
  const json = { success: true, result: { records: [
    reg('2025-08-22', '2026-08-21', '400,00', '340,00'),
    reg('2026-08-22', '2027-08-21', '414,04', '345,71'),
    reg('2026-08-22', '2027-08-21', '414,04', '40,43', { DscDetalhe: 'SCEE' }),
    reg('2026-08-22', '2027-08-21', '1,00', ',00', { DscBaseTarifaria: 'Base Econômica' }),
  ] } }
  const p = lerAneel(json, '2026-10-05', '2026-07')
  assert.deepEqual(p, [{ mes: '2026-07', valor4: 7400, n: 1 }, { mes: '2026-08', valor4: 7598, n: 1 }, { mes: '2026-09', valor4: 7598, n: 1 }, { mes: '2026-10', valor4: 7598, n: 1 }])
  assert.throws(() => lerAneel({ success: false }, '2026-10-05'), /formato/)
  assert.match(decodeURIComponent(urlAneel()), /"SigAgente":"CELESC".*"DscClasse":"Rural"/)
})

test('IBGE (IPCA) e Banco Central (Selic)', () => {
  const ipca = lerIpca([{ D2C: 'cab' }, { D2C: '63', D3C: '202611', V: '0.36' }, { D2C: '63', D3C: '202610', V: '-0.02' }, { D2C: '2265', D3C: '202611', V: '4.82' }, { D2C: '63', D3C: '202612', V: '...' }])
  assert.deepEqual(ipca.get('ipca-mes'), [{ mes: '2026-10', bp: -2 }, { mes: '2026-11', bp: 36 }])
  assert.deepEqual(ipca.get('ipca-12m'), [{ mes: '2026-11', bp: 482 }])
  assert.throws(() => lerIpca([]), /formato/)
  const selic = lerSelic([{ data: '30/11/2026', valor: '14.25' }, { data: '01/12/2026', valor: '13.75' }, { data: '24/12/2026', valor: '13.75' }, { data: '27/01/2027', valor: '13.75' }], '2026-12-24')
  assert.deepEqual(selic, [{ mes: '2026-11', bp: 1425 }, { mes: '2026-12', bp: 1375 }])
  assert.match(urlSelic('2026-12-24'), /bcdata\.sgs\.432\/dados/)
})

test('arquivo v2 com todas as fontes: grupos novos, índices e fonte que falhou mantida', () => {
  const partes = {
    conabSemanal: new Map([['leite-produtor-sem', [{ mes: '2026-12', valor4: 25700, n: 1 }]]]),
    conabInsumos: new Map([['energia-conab', [{ mes: '2026-09', valor4: 9600, n: 5 }]]]),
    aneel: [{ mes: '2026-12', valor4: 7598, n: 1 }],
    ipca: new Map([['ipca-mes', [{ mes: '2026-11', bp: 36 }]], ['ipca-12m', [{ mes: '2026-11', bp: 482 }]]]),
    selic: [{ mes: '2026-12', bp: 1375 }],
  }
  const v1 = montarV2(null, null, partes, { coletadoEm: '2026-12-24T10:00:00Z' })
  assert.deepEqual(v1.series.map((s) => [s.id, s.fonte, s.unidade, s.mostrar]), [
    ['leite-produtor-sem', 'conab-semanal', 'kg', 'kg'], ['energia-conab', 'conab-municipios', 'kWh', 'un'], ['energia-rural-celesc', 'aneel', 'kWh', 'un']])
  assert.deepEqual(v1.indices.map((i) => [i.id, i.fonte, i.pontos.at(-1).bp]), [['ipca-mes', 'ibge', 36], ['ipca-12m', 'ibge', 482], ['selic', 'bcb', 1375]])
  assert.equal(v1.fontes.find((f) => f.id === 'aneel').atualizadoEm, '2026-12-24')
  const v2 = montarV2(v1, null, {}, { coletadoEm: '2026-12-25T10:00:00Z' })
  assert.ok(mesmosDadosV2(v1, v2))
  assert.equal(v2.fontes.find((f) => f.id === 'ibge').atualizadoEm, '2026-12-24')
})
