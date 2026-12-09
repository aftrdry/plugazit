// Node access to the shared ordering/diversity rules (deal-order.js at the repo root),
// a classic browser script. Loaded once into an isolated vm context.
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(here, '..', '..', 'deal-order.js'), 'utf8');
const sandbox = {};
sandbox.globalThis = sandbox;
vm.runInNewContext(source, sandbox, { filename: 'deal-order.js' });

const api = sandbox.PlugAzitOrder;
export const DEFAULT_CAPS = api.DEFAULT_CAPS;
export const brandKey = api.brandKey;
export const seriesKey = api.seriesKey;
export const productKey = api.productKey;
export const isUpgradeOffer = api.isUpgradeOffer;
export const createDiversityGate = api.createDiversityGate;
export function planDiversityTrim(rows, caps) {
  return api.planDiversityTrim(rows, caps).map(x => ({ row: x.row, reason: x.reason }));
}
export function diversifyOrder(items, opts) {
  return Array.from(api.diversifyOrder(items, opts));
}
export const dailySeed = api.dailySeed;
