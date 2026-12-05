const ID='sangue-escuro',FLAG='nomeAutomatico';
const all=c=>Array.from(c?.values?.()??c?.contents??c??[]);
const generico=n=>!String(n??'').trim()||['sobrevivente','criatura','personagem'].includes(String(n).trim().toLocaleLowerCase('pt-BR'));
const source=d=>d?._source??d??{};
export function nomeDoToken(token,actor){
 const d=source(token),delta=source(token?.delta??d.delta??{});
 return (!d.actorLink&&delta.name)||actor?.name||token?.name||'';
}
export function segueNome(doc,anterior=null){
 const flag=doc.flags?.[ID]?.[FLAG];if(flag===false)return false;
 return flag===true||generico(doc.name)||!!anterior&&doc.name===anterior;
}
const nomeCombatente=(t,a)=>t&&!segueNome(t)&&t.name?t.name:nomeDoToken(t,a);
const ativo=()=>game.user?.isGM&&(!game.users.activeGM||game.users.activeGM.id===game.user.id);
const anteriores=new Map();let fila=Promise.resolve();
export function sincronizarNomes(actor=null,anterior=null){
 if(!ativo())return Promise.resolve();
 const job=fila.catch(()=>{}).then(async()=>{
  if(!ativo())return;
  const atores=actor?[actor]:all(game.actors);
  for(const a of atores){
   if(!a.isToken&&a.prototypeToken&&segueNome(a.prototypeToken,anterior)&&a.prototypeToken.name!==a.name)await a.update({'prototypeToken.name':a.name,[`prototypeToken.flags.${ID}.${FLAG}`]:true},{seSincronizarNome:true});
   for(const scene of all(game.scenes))for(const token of all(scene.tokens)){
    if(actor?.isToken&&token.uuid!==actor.token?.uuid)continue;
    if(token.actorId!==a.id)continue;
    const name=nomeDoToken(token,a);
    if(segueNome(token,anterior)&&token.name!==name)await token.update({name,[`flags.${ID}.${FLAG}`]:true},{seSincronizarNome:true});
   }
  }
  for(const combat of all(game.combats??(game.combat?[game.combat]:[]))){
   const changes=[];
   for(const c of all(combat.combatants)){
    const token=c.token,a=token?game.actors.get(token.actorId):c.actor;if(!a||actor&&a.id!==actor.id||actor?.isToken&&token?.uuid!==actor.token?.uuid)continue;
    const name=nomeCombatente(token,a);
    if(segueNome(c,anterior)&&c.name!==name)changes.push({_id:c.id,name,[`flags.${ID}.${FLAG}`]:true});
   }
   if(changes.length)await combat.updateEmbeddedDocuments('Combatant',changes,{seSincronizarNome:true});
  }
 });fila=job;return job;
}
export function prepararNomeCombatente(doc,data){
 const a=doc.token?game.actors.get(doc.token.actorId):doc.actor;const name=nomeCombatente(doc.token,a),raw=data.name??doc.name;
 if(name&&(generico(raw)||raw===a?.name)&&data.flags?.[ID]?.[FLAG]!==false)doc.updateSource({name,[`flags.${ID}.${FLAG}`]:true});
}
export function registrarNomesCombate(){
 const run=(...args)=>{void sincronizarNomes(...args).catch(e=>console.error('Sangue Escuro | Nomes de combate',e));};
 Hooks.on('preCreateCombatant',prepararNomeCombatente);
 Hooks.on('preCreateToken',(doc,data)=>{const a=game.actors.get(data.actorId??doc.actorId),name=nomeDoToken(doc,a),raw=data.name??doc.name;if(name&&(generico(raw)||raw===a?.name)&&data.flags?.[ID]?.[FLAG]!==false)doc.updateSource({name,[`flags.${ID}.${FLAG}`]:true});});
 for(const tipo of ['Token','Combatant'])Hooks.on('preUpdate'+tipo,(doc,data,options)=>{if(Object.hasOwn(data,'name')&&!options?.seSincronizarNome)data[`flags.${ID}.${FLAG}`]=false;});
 Hooks.on('preUpdateActor',(a,d)=>{if(Object.hasOwn(d,'name'))anteriores.set(a.uuid,a.name);});
 Hooks.on('updateActor',(a,d)=>{if(!Object.hasOwn(d,'name'))return;const old=anteriores.get(a.uuid);anteriores.delete(a.uuid);run(a,old);});
 Hooks.on('createCombatant',()=>run());
 Hooks.on('updateToken',(t,d,o)=>{if(Object.hasOwn(d,'name')&&!o?.seSincronizarNome)run();});
 Hooks.on('updateUser',()=>run());Hooks.once('ready',()=>run());
}
