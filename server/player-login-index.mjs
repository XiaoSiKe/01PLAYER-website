// Read-only evidence for another local service. Only ordinary, active identities
// and non-replayable session digests leave this process.
import {chmodSync, renameSync, rmSync, utimesSync, writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {isAbsolute} from 'node:path';

export function publishPlayerIndex(file) {
  if (!file) return null;
  if (!isAbsolute(file)) throw Error('共用账号索引需要私有绝对路径。');
  let published=false;
  function invalidate() {
    published=false;
    rmSync(file,{force:true});
  }
  function publish(state) {
    const now=Date.now();
    const players=state.users.filter(u=>u.role==='player' && u.id!=='admin' && (!u.status || u.status==='active'));
    const ids=new Set(players.map(u=>u.id));
    const users=players.map(({id,email,loginName,name,identity,university,bio,avatar,accountRevision})=>({
      id,email,loginName,name,identity,university,bio,avatar:avatar && {version:avatar.version},accountRevision:accountRevision??0
    }));
    const sessions=state.sessions.filter(s=>ids.has(s.userId) && s.expires>now)
      .map(({token,userId,expires})=>({token,userId,expires}));
    const tmp=file+'.'+randomUUID();
    try {
      writeFileSync(tmp,JSON.stringify({version:1,instanceId:state.instanceId,users,sessions}),{flag:'wx',mode:0o600});
      chmodSync(tmp,0o640);
      renameSync(tmp,file);
      published=true;
    } finally {rmSync(tmp,{force:true});}
  }
  const timer=setInterval(()=>{
    if (!published) return;
    const t=new Date();
    try {utimesSync(file,t,t);} catch {published=false;}
  },3000).unref();
  invalidate();
  return {invalidate,publish,close(){clearInterval(timer);invalidate();}};
}
