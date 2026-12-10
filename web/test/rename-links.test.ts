import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renameWithPreview } from '../src/lib/renameLinks.js';

test('cancel does not send PATCH, confirmation sends only the exact id and choice; skipped notes remain visible',async()=>{
  const writes: any[] = [];
  const messages: string[] = [];
  const req = async <T>(url:string, opts:RequestInit):Promise<T> => {
    if (url.endsWith('/preview')) return {preview:{id:'test-id',notes:[{path:'wiki.md',count:2}],skipped:[]}} as T;
    writes.push(JSON.parse(String(opts.body)));
    return {ok:true,links:{updated:[],skipped:[{path:'stale.md',reason:'changed',count:2}]}} as T;
  };
  const choose=(result:string)=>async(_title:string,_path:string,_msg:string,lines:string)=>{messages.push(lines);return result;};
  await assert.rejects(renameWithPreview('A.md','B.md',req,choose('cancel')));
  assert.deepEqual(writes,[]);
  await renameWithPreview('A.md','B.md',req,choose('update'));
  assert.deepEqual(writes,[{from:'A.md',to:'B.md',renameLinksId:'test-id',updateLinks:true}]);
  assert.deepEqual(messages.slice(0,2),['wiki.md (2)','wiki.md (2)']);
  assert.match(messages.at(-1)!,/stale\.md/);
  await renameWithPreview('A.md','B.md',req,choose('only'));
  assert.equal(writes[1].updateLinks,false);
});
