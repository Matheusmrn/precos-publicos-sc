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
- Nenhum dado de pessoa ou da propriedade fica aqui.

Testes: `node --test`. Coleta manual: `node coletar.mjs` e `node coletar-leite.mjs`.

Atenção: o GitHub desliga robôs agendados de repositórios públicos depois de 60 dias sem atividade.
Se isso acontecer, reative em **Actions → Coletar preços da Conab → Enable workflow**.
