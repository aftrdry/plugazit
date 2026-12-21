// Node access to the shared site taxonomy (deal-taxonomy.js at the repo root),
// which is a classic browser script. Loaded once into an isolated vm context.
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(here, '..', '..', 'deal-taxonomy.js'), 'utf8');
const sandbox = { globalThis: {}, URL }; // URL: deal-taxonomy.js reads store hosts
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
export const STORE_FX_TO_USD = { ...api.STORE_FX_TO_USD };
export const storeCurrencyOf = api.storeCurrencyOf;
export const toStoreAmount = api.toStoreAmount;
export const storeEndDDay = api.storeEndDDay;
export const untrustedImageReason = api.untrustedImageReason;
export const isTrustedProductImage = api.isTrustedProductImage;
export const pickProductImage = api.pickProductImage;
export const cleanImageUrl = api.cleanImageUrl;
export const FILM_TAGS = JSON.parse(JSON.stringify(api.FILM_TAGS));
export const CATALOG_TREE = JSON.parse(JSON.stringify(api.CATALOG_TREE));
export function placeDeal(input) {
  return { ...api.placeDeal(input) };
}
export function placeLabels(place, locale) {
  return Array.from(api.placeLabels(place, locale));
}
