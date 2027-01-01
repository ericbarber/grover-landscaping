// Real candidate-image UI smoke with synthetic, disposable properties.
// Do not use on a shared database or when live provider access is enabled.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const origin = 'http://127.0.0.1:8445';
const output = process.env.GROVER_QA_OUTPUT || '/tmp/yardfolio-property-staging';
const owner = 'property-owner';
const alternate = 'property-owner-sage';

if (process.env.GROVER_SYNTHETIC_STAGING_QA !== '1' ||
    process.env.PROPERTY_INTELLIGENCE_LIVE_ENABLED === '1' ||
    process.env.GOOGLE_ADDRESS_VALIDATION_API_KEY ||
    process.env.GOOGLE_MAPS_EMBED_API_KEY) {
  throw new Error('Run only against a disposable, provider-disabled staging stack.');
}
async function api(path, reviewer = owner) {
  return fetch(origin + path, { headers: { 'x-yardfolio-local-reviewer': reviewer }, redirect: 'error' });
}
const ready = await (await api('/health/ready')).json();
assert.equal(ready.persistence, 'postgres');
assert.equal(ready.database_name, 'yardfolio_staging');
assert.equal(ready.status, 'ok');
assert.equal((await (await api('/auth/config')).json()).mode, 'local_review');
const starting = await (await api('/owner-properties')).json();
assert.deepEqual(starting, [], 'Use a fresh staging volume; do not overwrite existing review records.');
assert.deepEqual(await (await api('/owner-properties', alternate)).json(), []);

const fixtures = [
  { name: 'QA Canyon Yard', street: '91001 Synthetic QA Lane', city: 'Fixture City', zip: '00000' },
  { name: 'QA Sage Yard', street: '91002 Synthetic QA Lane', city: 'Fixture City', zip: '00000' },
  { name: 'QA Mesa Yard', street: '91003 Synthetic QA Lane', city: 'Fixture City', zip: '00000' },
];
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  // No external browser network requests, including imagery or analytics.
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin ? route.continue() : route.abort();
  });
  await context.addInitScript(reviewer => {
    sessionStorage.setItem('yardfolio.local-reviewer-id', reviewer);
  }, owner);
  const page = await context.newPage();
  await page.goto(origin + '/app/yard-owner');
  await page.getByLabel('Your name').fill('Synthetic QA Owner');
  await page.getByRole('button', { name: 'Save and add my property' }).click();
  await page.getByRole('heading', { name: 'Your properties' }).waitFor();
  for (const [index, fixture] of fixtures.entries()) {
    if (index) await page.getByRole('button', { name: 'Add another property' }).click();
    await page.getByLabel('Property nickname').fill(fixture.name);
    await page.getByLabel('Street address').fill(fixture.street);
    await page.getByLabel('City', { exact: true }).fill(fixture.city);
    await page.getByLabel('State or region').fill('AZ');
    await page.getByLabel('ZIP or postal code').fill(fixture.zip);
    if (index === 0) {
      await page.getByRole('button', { name: 'Check address' }).click();
      await page.getByText('Address check unavailable. You can confirm the address manually.').waitFor();
    }
    await page.getByLabel('I reviewed this address and it is correct. Editing an address field will require confirmation again.').check();
    await page.getByLabel('I am authorized to request yard care for this property.').check();
    await page.getByRole('button', { name: 'Save private property' }).click();
    await page.getByText(fixture.name + ' is saved privately. No provider can see it yet.').waitFor();
  }
  const cards = page.getByRole('list', { name: 'Private properties' });
  assert.equal(await cards.getByRole('listitem').count(), fixtures.length);
  for (const fixture of fixtures) {
    await cards.getByText(fixture.name, { exact: true }).waitFor();
  }
  assert.equal(await cards.getByText('Address confirmed', { exact: true }).count(), 3);
  assert.equal(await page.locator('iframe[title="Google Maps satellite reference"]').count(), 0);
  await cards.getByRole('button', { name: 'View aerial reference (Google Maps)' }).first().click();
  await page.getByText('Aerial reference unavailable. Your saved property is unchanged.').waitFor();
  await page.getByRole('button', { name: 'Close aerial reference' }).click();
  await page.screenshot({ path: output + '/dashboard-mobile.png', fullPage: true, animations: 'disabled' });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

  // Re-read actual persisted records independently of the UI.
  const result = await api('/owner-properties');
  assert.equal(result.status, 200);
  const records = await result.json();
  assert.equal(records.length, fixtures.length);
  for (const record of records) {
    assert.equal(record.persisted, true);
    assert.equal(record.address_status, 'owner_confirmed');
    assert.equal(record.authority_attested, true);
  }
  assert.deepEqual(new Set(records.map(record => record.display_name)), new Set(fixtures.map(f => f.name)));
  assert.deepEqual(await (await api('/owner-properties', alternate)).json(), []);
  for (const record of records) {
    const privateRef = '/owner-properties/' + encodeURIComponent(record.property_id);
    assert.equal((await api(privateRef, alternate)).status, 404);
    assert.equal((await api(privateRef + '/aerial-reference', alternate)).status, 404);
  }
  await page.reload();
  await page.getByRole('list', { name: 'Private properties' }).getByText(fixtures[0].name, { exact: true }).waitFor();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: output + '/dashboard-desktop.png', fullPage: true, animations: 'disabled' });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  console.log('PASS: three private synthetic properties registered through real UI, persisted, reloaded, isolated and captured on mobile and desktop.');
} finally {
  await browser.close();
}
