// Base de demonstração do varejo de veículos: itens de faturamento, depósitos das lojas, lojas, categorias,
// tabelas de preço, adicionais e proteções, taxas entre lojas e a frota de carros do varejo. Valores fictícios.
export function seedVarejo(sets, h) {
  const ano = h.slice(0, 4);
  sets.Items.push(...[
    ['SLOCV-ECO', 'Locação de veículo — econômico'], ['SLOCV-INT', 'Locação de veículo — intermediário'], ['SLOCV-SUV', 'Locação de veículo — SUV'],
    ['SLOCV-PIC', 'Locação de veículo — picape'], ['SLOCV-KM', 'Quilometragem excedente'], ['SLOCV-HEX', 'Horas extras de locação'],
    ['SLOCV-COMB', 'Reabastecimento'], ['SLOCV-RET', 'Taxa de devolução em outra loja'], ['SLOCV-AVA', 'Ressarcimento de avarias'],
    ['SLOCV-PROT', 'Proteção do veículo'], ['SLOCV-MUL', 'Multa de trânsito e taxa administrativa'], ['SLOCV-PED', 'Pedágio e taxa administrativa'], ['SLOCV-ADIC', 'Adicionais da locação'],
  ].map(([ItemCode, ItemName]) => ({ ItemCode, ItemName, SalesItem: 'tYES', Valid: 'tYES' })));
  sets.Warehouses.push(...[['VCNF', 'Varejo — Aeroporto de Confins'], ['VSAV', 'Varejo — Savassi'], ['VCTG', 'Varejo — Contagem']]
    .map(([WarehouseCode, WarehouseName]) => ({ WarehouseCode, WarehouseName })));
  sets.U_SPS_LFAM.push({ Code: 'CARRO', Name: 'Automóveis', U_Tipo: 'VEI', U_Caract: 'passeio, varejo' });

  sets.U_SPS_LLOJ = [
    ['CNF', 'Aeroporto de Confins', 1, 'VCNF', 'Rod. LMG-800, km 7 — Terminal 1', 'Confins', '(31) 3689-2020', 'Todos os dias, 6h às 23h', 'S'],
    ['SAV', 'Savassi — Belo Horizonte', 1, 'VSAV', 'Rua Pernambuco, 1200 — Savassi', 'Belo Horizonte', '(31) 3261-4040', 'Seg a sáb, 7h às 20h', 'N'],
    ['CTG', 'Contagem — Eldorado', 1, 'VCTG', 'Av. João César de Oliveira, 3000', 'Contagem', '(31) 3352-6060', 'Seg a sex, 8h às 18h; sáb 8h às 12h', 'N'],
  ].map(([Code, Name, U_Filial, U_Deposito, U_Endereco, U_Cidade, U_Fone, U_Horario, U_Aeroporto]) => ({ Code, Name, U_Filial, U_Deposito, U_Endereco, U_Cidade,
    U_UF: 'MG', U_Fone, U_Horario, U_Aeroporto, U_AceitaDev: 'S', U_Ativa: 'S' }));

  sets.U_SPS_LCAT = [
    ['ECO', 'Econômico com ar', 'EDMR', 'Onix, HB20, Argo ou similar', 5, 2, 'M', 21, 2, 1, 1500, 'SLOCV-ECO'],
    ['INT', 'Intermediário automático', 'IDAR', 'Virtus, Cronos ou similar', 5, 3, 'A', 21, 2, 2, 2000, 'SLOCV-INT'],
    ['SUV', 'SUV automático', 'SFAR', 'Compass, T-Cross ou similar', 5, 4, 'A', 25, 3, 3, 3500, 'SLOCV-SUV'],
    ['PIC', 'Picape cabine dupla', 'PPMR', 'Hilux, S10 ou similar', 5, 3, 'A', 25, 3, 4, 4000, 'SLOCV-PIC'],
  ].map(([Code, Name, U_Acriss, U_Exemplo, U_Passag, U_Malas, U_Cambio, U_IdadeMin, U_HabMin, U_Ordem, U_Garantia, U_ItemDiaria]) => ({ Code, Name, U_Acriss, U_Exemplo,
    U_Passag, U_Malas, U_Cambio, U_ArCond: 'S', U_IdadeMin, U_HabMin, U_Ordem, U_Garantia, U_ItemDiaria, U_Ativa: 'S' }));

  sets.U_SPS_LTAR = [
    { Code: 'BALCAO', Name: `Balcão ${ano}`, U_Canal: '', U_Loja: '', U_CardCode: '', U_VigIni: `${ano}-01-01`, U_VigFim: `${Number(ano) + 1}-12-31`, U_Prioridade: 1, U_Ativa: 'S' },
    { Code: 'SITE', Name: `Site e app ${ano}`, U_Canal: 'SIT', U_Loja: '', U_CardCode: '', U_VigIni: `${ano}-01-01`, U_VigFim: `${Number(ano) + 1}-12-31`, U_Prioridade: 2, U_Ativa: 'S' },
  ];
  const precos = { ECO: [139.9, 119.9, 89.9, 109.9, 100, 0.79], INT: [179.9, 154.9, 119.9, 149.9, 100, 0.89], SUV: [279.9, 239.9, 189.9, 239.9, 150, 1.19],
    PIC: [329.9, 289.9, 229.9, 289.9, 150, 1.39] };
  sets.U_SPS_LTA1 = [];
  for (const [tab, fator] of [['BALCAO', 1], ['SITE', 0.9]]) {
    for (const [cat, [kml, sem, mes, kmc, kmDia, vlrKm]] of Object.entries(precos)) {
      const r = (v) => Math.round(v * fator * 100) / 100;
      sets.U_SPS_LTA1.push({ Code: `${tab}-${cat}-KML`, Name: tab, U_Tabela: tab, U_Categoria: cat, U_Plano: 'KML', U_Diaria: r(kml), U_Semanal: r(sem), U_Mensal: r(mes),
        U_KmDia: 0, U_VlrKm: 0, U_HoraExtra: 0 });
      sets.U_SPS_LTA1.push({ Code: `${tab}-${cat}-KMC`, Name: tab, U_Tabela: tab, U_Categoria: cat, U_Plano: 'KMC', U_Diaria: r(kmc), U_Semanal: 0, U_Mensal: 0,
        U_KmDia: kmDia, U_VlrKm: vlrKm, U_HoraExtra: 0 });
    }
  }

  sets.U_SPS_LACO = [{ Code: 'SERRAZUL', Name: 'Mineração Serra Azul — viagens', U_CardCode: 'C0002', U_Faturamento: 'MEN', U_Garantia: 'N', U_Prazo: 30, U_Ativo: 'S' }];
  sets.U_SPS_LTAR.push({ Code: 'CORP-SERRAZUL', Name: 'Acordo Serra Azul', U_Canal: '', U_Loja: '', U_CardCode: 'C0002', U_VigIni: `${ano}-01-01`, U_VigFim: `${Number(ano) + 1}-12-31`,
    U_Prioridade: 1, U_Ativa: 'S' });
  for (const [cat, [kml, sem, mes]] of Object.entries(precos)) {
    const r = (v) => Math.round(v * 0.85 * 100) / 100;
    sets.U_SPS_LTA1.push({ Code: `CORP-SERRAZUL-${cat}-KML`, Name: 'CORP-SERRAZUL', U_Tabela: 'CORP-SERRAZUL', U_Categoria: cat, U_Plano: 'KML', U_Diaria: r(kml), U_Semanal: r(sem),
      U_Mensal: r(mes), U_KmDia: 0, U_VlrKm: 0, U_HoraExtra: 0 });
  }

  sets.U_SPS_LADI = [
    ['PROT-BAS', 'Proteção básica do carro (franquia R$ 4.500)', 'PROT', 'DIA', 39.9, 0, 4500, 'S', 'SLOCV-PROT'],
    ['PROT-TOT', 'Proteção total (franquia R$ 1.500)', 'PROT', 'DIA', 69.9, 0, 1500, 'N', 'SLOCV-PROT'],
    ['PROT-TERC', 'Proteção a terceiros', 'ACES', 'DIA', 24.9, 0, 0, 'N', 'SLOCV-PROT'],
    ['COND-ADIC', 'Condutor adicional', 'COND', 'DIA', 15, 150, 0, 'N', 'SLOCV-ADIC'],
    ['CADEIRINHA', 'Cadeirinha infantil', 'ACES', 'DIA', 14.9, 149, 0, 'N', 'SLOCV-ADIC'],
    ['GPS', 'GPS', 'ACES', 'DIA', 12, 120, 0, 'N', 'SLOCV-ADIC'],
  ].map(([Code, Name, U_Tipo, U_Cobranca, U_Valor, U_Teto, U_Franquia, U_Obrig, U_ItemCode]) => ({ Code, Name, U_Tipo, U_Cobranca, U_Valor, U_Teto, U_Franquia, U_Obrig,
    U_ItemCode, U_Ativo: 'S' }));

  sets.U_SPS_LTRL = [['CNF', 'SAV', 120], ['SAV', 'CNF', 120], ['CNF', 'CTG', 150], ['CTG', 'CNF', 150], ['SAV', 'CTG', 80], ['CTG', 'SAV', 80]]
    .map(([o, d, v]) => ({ Code: `${o}>${d}`, Name: `${o}>${d}`, U_LojaOrig: o, U_LojaDest: d, U_Valor: v, U_Permitido: 'S' }));

  const carros = [
    ['VAR-001', 'Chevrolet Onix LT 1.0', 'ECO', 'CNF', 'RVA1B23', 'Chevrolet', 'Onix LT', 12480, 44],
    ['VAR-002', 'Hyundai HB20 Comfort', 'ECO', 'CNF', 'RVB2C34', 'Hyundai', 'HB20 Comfort', 8320, 50],
    ['VAR-003', 'Fiat Argo Drive 1.0', 'ECO', 'CNF', 'RVC3D45', 'Fiat', 'Argo Drive', 15210, 48],
    ['VAR-004', 'Chevrolet Onix LT 1.0', 'ECO', 'SAV', 'RVD4E56', 'Chevrolet', 'Onix LT', 9870, 44],
    ['VAR-005', 'Hyundai HB20 Comfort', 'ECO', 'SAV', 'RVE5F67', 'Hyundai', 'HB20 Comfort', 21030, 50],
    ['VAR-006', 'VW Virtus Comfortline TSI', 'INT', 'CNF', 'RVF6G78', 'Volkswagen', 'Virtus TSI', 11450, 52],
    ['VAR-007', 'Fiat Cronos Drive automático', 'INT', 'SAV', 'RVG7H89', 'Fiat', 'Cronos Drive', 6780, 48],
    ['VAR-008', 'Jeep Compass Longitude', 'SUV', 'CNF', 'RVH8I90', 'Jeep', 'Compass Longitude', 18650, 60],
    ['VAR-009', 'VW T-Cross Highline', 'SUV', 'CNF', 'RVI9J01', 'Volkswagen', 'T-Cross Highline', 7420, 52],
    ['VAR-010', 'Toyota Hilux SRV 4x4', 'PIC', 'CNF', 'RVJ0K12', 'Toyota', 'Hilux SRV', 25310, 80],
    ['VAR-011', 'Chevrolet Onix LT 1.0', 'ECO', 'CTG', 'RVK1L23', 'Chevrolet', 'Onix LT', 4210, 44],
    ['VAR-012', 'Jeep Compass Longitude', 'SUV', 'SAV', 'RVL2M34', 'Jeep', 'Compass Longitude', 13980, 60],
  ];
  sets.SPSLATV.push(...carros.map(([Code, Name, cat, loja, U_Placa, U_Marca, U_Modelo, U_Medidor, U_Tanque]) => ({
    Code, Name, U_Tipo: 'VEI', U_Familia: cat === 'PIC' ? 'PICAPE' : 'CARRO', U_Categoria: 'Varejo', U_ItemCode: 'SLOC002', U_Status: 'DIS', U_CtrAtual: 0, U_Filial: 1, U_Versao: 0,
    U_ItemBem: '', U_Placa, U_Chassi: `9BW${Code.replace(/\D/g, '')}VAREJO`, U_Renavam: '', U_Marca, U_Modelo, U_Ano: ano, U_Medidor, U_ValorMes: 0, U_ValorDia: 0, U_VlrBem: 0,
    U_CCusto: Code, U_UF: 'MG', U_Serie: '', U_CatVar: cat, U_Loja: loja, U_Tanque, U_Varejo: 'S', U_RacAtual: 0,
  })));
  sets.SPSLRES = [];
  sets.SPSLRAC = [];
  sets.IncomingPayments = [];
}
