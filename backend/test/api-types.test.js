/**
 * The frontend's API types are generated from the backend's contracts and validators.
 * This fails when someone changes one of those without regenerating
 * frontend/src/types/api.generated.ts (run `npm run types` in backend/).
 */
const { it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { generate, OUT } = require('../scripts/generate-api-types');

it('frontend/src/types/api.generated.ts is up to date', async () => {
  const lf = (s) => s.replace(/\r\n/g, '\n'); // git may check the file out with CRLF on Windows
  assert.ok(fs.existsSync(OUT), 'api.generated.ts is missing: run `npm run types` in backend/');
  assert.equal(lf(fs.readFileSync(OUT, 'utf8')), lf(await generate()), 'api.generated.ts is stale: run `npm run types` in backend/ and commit the result');
});
