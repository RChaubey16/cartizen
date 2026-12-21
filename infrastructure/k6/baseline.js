// Load baseline for the public catalogue: browsing, search, product detail with live stock,
// and server-rendered pages. Read-only. Each scenario runs at a fixed request rate, one after
// another, so their numbers don't mix. See docs/PERFORMANCE.md for how to run it and results.
//
//   docker run --rm -i --network <stack network> -e BASE_URL=http://gateway:8080 \
//     grafana/k6:1.8.3 run - < infrastructure/k6/baseline.js
import http from 'k6/http';
import { check } from 'k6';

const BASE = __ENV.BASE_URL || 'http://localhost:8080';
const RATE = Number(__ENV.RATE || 50);
const DURATION = __ENV.DURATION || '60s';
const TERMS = ['bottle', 'shoe', 'jacket', 'charger', 'tent', 'wallet', 'mug', 'headphones'];

/**
 * Builds one scenario at a fixed arrival rate, starting after the previous ones.
 *
 * @param {string} exec - The function to run.
 * @param {number} index - Its place in the order.
 * @returns {object} The scenario.
 */
function scenario(exec, index) {
  const seconds = parseInt(DURATION, 10);
  return {
    executor: 'constant-arrival-rate',
    exec,
    rate: RATE,
    timeUnit: '1s',
    duration: DURATION,
    preAllocatedVUs: 20,
    maxVUs: 200,
    startTime: `${index * (seconds + 5)}s`,
    tags: { scenario: exec },
  };
}

export const options = {
  scenarios: {
    browse: scenario('browse', 0),
    search: scenario('search', 1),
    detail: scenario('detail', 2),
    pages: scenario('pages', 3),
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{scenario:browse}': ['p(95)<300'],
    'http_req_duration{scenario:search}': ['p(95)<300'],
    'http_req_duration{scenario:detail}': ['p(95)<300'],
    'http_req_duration{scenario:pages}': ['p(95)<800'],
  },
  summaryTrendStats: ['avg', 'p(50)', 'p(95)', 'p(99)', 'max'],
};

/**
 * Loads what the scenarios pick from: category and product slugs.
 *
 * @returns {{categories: string[], products: string[]}} The slugs.
 */
export function setup() {
  const categories = http.get(`${BASE}/api/v1/categories`).json('items.#.children.#.slug').flat();
  const products = [];
  for (let page = 1; page <= 4; page += 1) {
    const items = http.get(`${BASE}/api/v1/products?pageSize=24&page=${page}`).json('items') || [];
    products.push(...items.map((item) => item.slug));
  }
  if (products.length === 0) throw new Error('The catalogue is empty; seed it first.');
  return { categories, products };
}

/**
 * Picks one element at random.
 *
 * @param {Array} list - The choices.
 * @returns {*} One of them.
 */
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * Makes every iteration look like a different visitor, as on the real site, so the per-visitor
 * rate limit measures nothing here.
 *
 * @returns {object} Request parameters with a made-up visitor address.
 */
function visitor() {
  const n = Math.floor(Math.random() * 65_000);
  return { headers: { 'x-forwarded-for': `198.18.${n >> 8}.${n & 255}` } };
}

/**
 * Lists a category, sorted and paged like the listing page does.
 *
 * @param {object} data - The slugs from setup.
 * @returns {void} Nothing; the result is checked.
 */
export function browse(data) {
  const sort = pick(['newest', 'price_asc', 'price_desc', 'name_asc']);
  const url = `${BASE}/api/v1/products?category=${pick(data.categories)}&sort=${sort}&pageSize=24`;
  check(http.get(url, visitor()), { 'browse 200': (r) => r.status === 200 });
}

/**
 * Runs a full-text search.
 *
 * @returns {void} Nothing; the result is checked.
 */
export function search() {
  const url = `${BASE}/api/v1/products?q=${pick(TERMS)}&pageSize=24`;
  check(http.get(url, visitor()), { 'search 200': (r) => r.status === 200 });
}

/**
 * Loads a product with its variants and live stock (the inventory check).
 *
 * @param {object} data - The slugs from setup.
 * @returns {void} Nothing; the result is checked.
 */
export function detail(data) {
  const response = http.get(`${BASE}/api/v1/products/${pick(data.products)}`, visitor());
  check(response, {
    'detail 200': (r) => r.status === 200,
    'detail has stock': (r) => r.json('variants.0.availability') !== undefined,
  });
}

/**
 * Renders the product page on the server, as a visitor's browser asks for it.
 *
 * @param {object} data - The slugs from setup.
 * @returns {void} Nothing; the result is checked.
 */
export function pages(data) {
  const response = http.get(`${BASE}/products/${pick(data.products)}`, visitor());
  check(response, { 'page 200': (r) => r.status === 200 });
}
