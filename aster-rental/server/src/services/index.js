// Monta repositórios e serviços de negócio. Usado pelo servidor e pela demonstração no navegador,
// para que as regras sejam exatamente as mesmas nos dois.
import { createRepos } from '../repos.js';
import { createContractService } from './contracts.js';
import { createMovementService } from './movements.js';
import { createBillingService } from './billing.js';
import { createOperationsService } from './operations.js';
import { createAfterSalesService } from './aftersales.js';
import { createIntegrationService } from './integration.js';
import { createPortalService } from './portal.js';
import { createFieldService } from './campo.js';
import { createGeoService } from './geo.js';
import { createReadjustService } from './reajuste.js';
import { createConfigService } from './configuracao.js';
import { createRetailService } from './varejo.js';
import { createMessagingService } from './mensagens.js';

export function createServices({ sl, audit, jobs, posicoes }) {
  const repos = createRepos(sl);
  const config = createConfigService({ repos, audit });
  const msg = createMessagingService({ repos, audit });
  const contracts = createContractService({ repos, audit });
  const movements = createMovementService({ repos, audit, contracts, config });
  const integ = createIntegrationService({ repos, audit });
  const readjust = createReadjustService({ repos, audit });
  const billing = createBillingService({ repos, audit, jobs, integ, readjust, msg });
  const operations = createOperationsService({ repos, audit, billing });
  const aftersales = createAfterSalesService({ repos, audit, integ, posicoes, config, msg });
  const portal = createPortalService({ repos, audit, aftersales });
  const campo = createFieldService({ repos, audit });
  const geo = createGeoService({ repos, audit, aftersales, posicoes });
  return { repos, contracts, movements, billing, operations, aftersales, integ, portal, campo, geo, readjust, config, msg, varejo: createRetailService({ repos, audit, config, msg }) };
}
