import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { before, after, test } from 'node:test';
import express from 'express';
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'wo-search-fields-'));
const root = path.join(temp, 'vault');
Object.assign(process.env, { VAULT_PATH:root, DATA_DIR:path.join(temp, 'data'),
  WEBOBSIDIAN_TRUSTED_PROXY_SECRET:'field-fixture', WEBOBSIDIAN_TRUSTED_PROXY_ADDRESS:'127.0.0.1' });
const { qmd } = await import('../src/services/search.js');
const { searchRouter } = await import('../src/routes/search.js');
const { agentRouter } = await import('../src/routes/agent.js');
const { createKey } = await import('../src/services/apikeys.js');
let server: http.Server, url: string, bearer: string;
before(async () => {
  for (const [rel, body] of Object.entries({
    'notes/both.md': '---\ntags: [idea, 图谱]\ntitle: Atlas\n---\n# 索引\nThis graph shows links.',
    'archive/tag-only.md': '#idea\nNo matching content.',
    'notes/body-only.md': '---\ntitle: Atlas\n---\n# 索引\ngraph without a tag',
    'notes/almost.md': '#ideal\ngraph',
    'notes/else.md': '#idea\nbody mentions Atlas, 索引 and graph',
  })) {
    await fs.mkdir(path.dirname(path.join(root, rel)), {recursive:true});
    await fs.writeFile(path.join(root,rel),body);
  }
  await qmd.build();
  bearer = (await createKey('fixture', ['search'])).raw;
  server = http.createServer(express().use('/api',searchRouter).use('/v1',agentRouter));
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  url='http://127.0.0.1:' + (server.address() as {port:number}).port;
});
after(async () => { await new Promise<void>(r=>server.close(()=>r())); await fs.rm(temp,{recursive:true,force:true}); });
test('the documented tag + free text query is an intersection on web and Agent endpoints', async () => {
  const query = 'tag:idea graph';
  for (const [route, headers] of [
    ['/api/search', {'x-webobsidian-proxy-auth':'field-fixture'}],
    ['/v1/search', {authorization:'Bearer '+bearer}],
  ] as [string, Record<string,string>][]) {
    const res=await fetch(url+route+'?q='+encodeURIComponent(query),{headers});
    assert.equal(res.status,200);
    const body=await res.json();
    assert.equal(body.query,query);
    assert.deepEqual(body.hits.map((h:any)=>h.path).sort(), ['notes/both.md','notes/else.md']);
    assert.deepEqual(Object.keys(body.hits[0]).sort(), ['path','score','snippet','tags','title']);
  }
});
test('multiple independent field constraints, exact repeated tags and CJK; unconstrained free terms still OR',async()=>{
  const paths=async(q:string)=>(await qmd.search(q)).map(h=>h.path).sort();
  assert.deepEqual(await paths('tag:#IDEA tags:图谱'), ['notes/both.md']);
  assert.deepEqual(await paths('tag:idea title:Atlas heading:索引 path:notes graph'), ['notes/both.md']);
  assert.deepEqual(await paths('path:notes/both graph'), ['notes/both.md']);
  assert.deepEqual(await paths('tag:nonexistent graph'), []);
  assert.deepEqual(await paths('nonexistent graph'), ['notes/almost.md','notes/body-only.md','notes/both.md','notes/else.md']);
  assert.deepEqual(qmd.queryTerms('tag:idea heading:索引 graph'),['graph']);
});
