import assert from 'node:assert/strict';import test from 'node:test';import {compactSource} from './helpers/compact-source.mjs';import {loadAppModule} from './helpers/load-ui-module.mjs';
test('checkout explains frozen membership in each locale',()=>{
 const {CHECKOUT_COPY}=loadAppModule('src/data/checkout-copy.ts');
 assert.match(CHECKOUT_COPY.vi.membershipFrozen,/đóng băng/);assert.match(CHECKOUT_COPY.en.membershipFrozen,/frozen/);
 assert.match(compactSource('src/store/use-checkout.ts'),/reason\.code==="store_membership_frozen"\?copy\.membershipFrozen/);
});
