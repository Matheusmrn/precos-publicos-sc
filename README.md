# Preços públicos de Santa Catarina

Robô que copia, a cada 6 horas, alguns preços **públicos** da Conab para Santa Catarina e os publica em
`docs/precos.json` (GitHub Pages), para o app "Gestão da Propriedade" mostrar na tela Preços.

- **Fonte:** Conab, Portal de Informações, arquivo `PrecosMensalUF.txt`
  (https://portaldeinformacoes.conab.gov.br/download-arquivos.html). Sempre citar "Fonte: Conab".
- **O que entra:** milho, soja e trigo (recebido pelo produtor e atacado), leite (recebido pelo produtor),
  ureia, superfosfato simples, cloreto de potássio, calcário dolomítico, semente de aveia e óleo diesel (pago pelo produtor).
- **Como é calculado:** média do mês em SC, em reais por kg, como a Conab publica. `valor4` = reais com 4 casas
  (10500 = R$ 1,05). `n` = quantas cotações a Conab tinha naquele mês.
- O arquivo da Conab só traz os últimos 12 meses; aqui os meses antigos são guardados.
- **Não entra:** dados do Cepea (proibido retransmitir) nem da Epagri/Cepa (o site bloqueia acesso automático).
- **Mercado do leite (`docs/leite.json`):** leite cru comprado pelos laticínios com inspeção, por estado e mês
  (IBGE, Pesquisa Trimestral do Leite, tabela 1086, últimos 15 meses, em mil litros; "sigilo" = o IBGE não divulga
  porque há poucos laticínios) e importações de lácteos, posições 0401 a 0406, por mês (24 meses) e por país no último mês
  (Comex Stat/MDIC, kg e dólares FOB).
- **Todas as fontes juntas (`docs/precos-v2.json`):** a Conab acima e mais, cada série com o campo `fonte`:
  - **ANP** (`semanal-estados-desde-2013.xlsx`): óleo diesel S10 e comum na bomba, média semanal de SC; aqui, média
    das semanas do mês (`n` = semanas). Dado aberto do governo federal. Citar "Fonte: ANP".
  - **Banco Central** (SGS, série 1): dólar PTAX de venda, média dos dias úteis do mês (`n` = dias). Citar "Fonte: Banco Central do Brasil".
  - **Banco Mundial** (Pink Sheet, `CMO-Historical-Data-Monthly.xlsx`): ureia, cloreto de potássio, DAP, milho, soja e
    farelo de soja no mercado internacional, em US$ por tonelada (`usd4` = US$ por kg com 4 casas), convertidos para reais
    pelo dólar médio do mês do Banco Central (`dolar4`). Licença CC BY 4.0: "The World Bank: Commodity Price Data (The Pink Sheet)",
    termos em https://www.worldbank.org/ext/en/legal/terms-conditions/datasets.
  - **Conab semanal** (`PrecosSemanalUF.txt`): leite, milho, soja, trigo e suíno em SC; média das semanas do mês (`n` = semanas).
  - **Conab por município** (`PrecosInsumosMensalMunicipio.txt`): energia elétrica (kWh), diária de serviços gerais e terra nua (ha)
    em municípios de SC; média dos municípios (`n`). Arame, estacas e tratorista ficaram de fora (cada município cota um tipo diferente).
  - **ANEEL** (dados abertos, licença ODbL): tarifa da Celesc para consumidor rural B2 convencional, TUSD + TE, sem impostos nem bandeira, R$/kWh.
  - **IBGE** (SIDRA, tabela 1737): IPCA do mês e em 12 meses, em `indices` (`bp` = pontos-base, pode ser negativo).
  - **Banco Central**: também a Selic meta (série 432), valor do último dia de cada mês, em `indices`.
  - `docs/precos.json` continua só com a Conab, no formato antigo, para não quebrar versões antigas do app.
- **Só link (não copiado):** Cepea, Epagri/Cepa e Conseleite-SC.
- Nenhum dado de pessoa ou da propriedade fica aqui.

Testes: `node --test`. Coleta manual: `node coletar.mjs`, `node coletar-leite.mjs` e `node coletar-fontes.mjs` (este depois do primeiro).

Atenção: o GitHub desliga robôs agendados de repositórios públicos depois de 60 dias sem atividade.
Se isso acontecer, reative em **Actions → Coletar preços da Conab → Enable workflow**.
