import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, existsSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {publishPlayerIndex} from '../server/player-login-index.mjs';
test('普通身份索引排除管理员、停用账号、密码和过期会话；撤销先于发布',()=>{
  const dir=mkdtempSync(join(tmpdir(),'ordinary-index-')), path=join(dir,'index');
  const writer=publishPlayerIndex(path);
  try {
    const users=[{id:'p',role:'player',password:'secret'},{id:'admin',role:'admin'},{id:'b',role:'player',status:'disabled'}];
    const sessions=users.map(u=>({userId:u.id,token:'hash-'+u.id,expires:Date.now()+100000}));
    writer.publish({instanceId:'website',users,sessions:[...sessions,{userId:'p',token:'old',expires:1}]});
    const index=JSON.parse(readFileSync(path));assert.deepEqual(index.users.map(x=>x.id),['p']);
    assert.deepEqual(index.sessions.map(s=>s.token),['hash-p']);assert.ok(!JSON.stringify(index).includes('secret'));
    writer.invalidate();assert.equal(existsSync(path),false);
  } finally {writer.close();rmSync(dir,{recursive:true,force:true});}
});
