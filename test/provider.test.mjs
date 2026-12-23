import test from 'node:test';
import assert from 'node:assert/strict';
import {createPublishingClient,PublishingError} from '../src/provider.mjs';
const key='pst_abcdefghijkl_'+'a'.repeat(43);
const id='12345678-1234-1234-1234-123456789abc';
function fixture(status=200) {
  const calls=[];
  const client=createPublishingClient({baseUrl:'https://publishing.example',apiKey:key,fetcher:async(url,options)=>{
    calls.push({url,options});return new Response(JSON.stringify({ok:true}),{status,headers:{'retry-after':'30'}});
  }});
  return {client,calls};
}
test('read uses bearer authentication and refuses redirects',async()=>{
 const {client,calls}=fixture();assert.deepEqual(await client.accounts(),{ok:true});
 assert.equal(calls[0].url,'https://publishing.example/api/v1/accounts');
 assert.equal(calls[0].options.headers.Authorization,'Bearer '+key);
 assert.equal(calls[0].options.redirect,'error');
});
test('draft cannot publish and uses caller-provided idempotency key',async()=>{
 const {client,calls}=fixture(201);
 await client.createDraft({text:'A test',accountIds:[id],key:'draft_1'});
 assert.equal(calls[0].options.headers['Idempotency-Key'],'draft_1');
 assert.deepEqual(JSON.parse(calls[0].options.body),{mode:'draft',parts:[{text:'A test'}],connection_ids:[id]});
 assert.throws(()=>client.createDraft({text:'x',accountIds:[],key:'a'}));
});
test('publish and schedule require approval and a stable key',async()=>{
 const {client,calls}=fixture();
 assert.throws(()=>client.publish(id,{confirmationToken:'test',key:'x'}));
 assert.throws(()=>client.schedule(id,{scheduledAt:'2027-01-01T12:00:00Z',key:'x'}));
 assert.throws(()=>client.getDraft('../accounts'));
 await client.preflight(id,id);
 await client.publish(id,{confirmationToken:'test',accountId:id,key:'publish_1',approved:true});
 await client.schedule(id,{scheduledAt:'2027-01-01T12:00:00Z',key:'schedule_1',approved:true});
 assert.equal(calls.length,3);
 assert.deepEqual(JSON.parse(calls[1].options.body),{confirmation_token:'test',connection_id:id});
 assert.equal(calls[2].options.headers['Idempotency-Key'],'schedule_1');
});
test('rate limit and transport errors do not leak credentials',async()=>{
 const {client}=fixture(429);
 await assert.rejects(client.accounts(),e=>e instanceof PublishingError&&e.status===429&&e.retryAfter===30&&!e.message.includes(key));
 const failed=createPublishingClient({baseUrl:'https://publishing.example',apiKey:key,fetcher:async()=>{throw Error(key)}});
 await assert.rejects(failed.accounts(),e=>e.status===503&&!e.message.includes(key));
});
test('disallow plaintext remote and URL credentials',()=>{
 for(const baseUrl of ['http://publishing.example','https://user:pass@publishing.example','https://publishing.example/path'])assert.throws(()=>createPublishingClient({baseUrl,apiKey:key}));
});
