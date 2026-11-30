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

export function createServices({ sl, audit, jobs, posicoes }) {
  const repos = createRepos(sl);
  const contracts = createContractService({ repos, audit });
  const movements = createMovementService({ repos, audit, contracts });
  const integ = createIntegrationService({ repos, audit });
  const readjust = createReadjustService({ repos, audit });
  const billing = createBillingService({ repos, audit, jobs, integ, readjust });
  const operations = createOperationsService({ repos, audit, billing });
  const aftersales = createAfterSalesService({ repos, audit, integ, posicoes });
  const portal = createPortalService({ repos, audit, aftersales });
  const campo = createFieldService({ repos, audit });
  const geo = createGeoService({ repos, audit, aftersales, posicoes });
  return { repos, contracts, movements, billing, operations, aftersales, integ, portal, campo, geo, readjust };
}
