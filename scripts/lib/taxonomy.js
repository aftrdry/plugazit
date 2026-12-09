// Node access to the shared site taxonomy (deal-taxonomy.js at the repo root),
// which is a classic browser script. Loaded once into an isolated vm context.
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(here, '..', '..', 'deal-taxonomy.js'), 'utf8');
const sandbox = { globalThis: {} };
sandbox.globalThis = sandbox;
vm.runInNewContext(source, sandbox, { filename: 'deal-taxonomy.js' });

const api = sandbox.PlugAzitTaxonomy;
export const DB_CATEGORIES = api.DB_CATEGORIES;
export const SUB_CATEGORIES = api.SUB_CATEGORIES;
export function classifyDeal(input) {
  // copy out of the vm realm so callers get plain objects
  return { ...api.classifyDeal(input) };
}
export const dbCategoryToCat = api.dbCategoryToCat;
