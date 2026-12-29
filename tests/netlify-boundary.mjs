import assert from 'node:assert/strict';
import handle,{config} from '../netlify/functions/designops.mjs';
import daily,{config as schedule} from '../netlify/functions/daily-checkins.mjs';
// CI never has real secrets; verify the actual deployed adapter fails closed.
assert.equal((await handle(new Request('https://pilot.example/lead'))).status,503);
assert.equal((await daily()).status,503);
assert.deepEqual(schedule,{schedule:'0 15 * * *'});
for(const p of ['/lead','/designer','/designer/checkin','/brief/:token','/api/:operation','/api/alerts/read','/auth/:action'])assert.ok(config.path.includes(p));
assert.ok(!config.path.includes('/api/cron/daily'));
console.log('PASS: Netlify native route configuration, protected scheduled function, and missing-config fail-closed boundary.');
