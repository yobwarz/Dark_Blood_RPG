const ID='sangue-escuro';
const all=c=>c?.contents??Array.from(c?.values?.()??c??[]);
const consumidos=new Set();
const pending=['operacao','recargaPendente','granadaPendente','pending','transacaoPendente','transferenciaPendente','vinculoEmRevisao'];
export function consumivelEsgotado(i){
 if(i?.type!=='equipamento'||Number(i.system.quantidade)!==0||i.flags?.[ID]?.manterEsgotado===true||i.flags?.[ID]?.virtual===true||Object.values(i.flags??{}).some(m=>m?.consumoInfinito||m?.infinitaSempre))return false;
 return consumidos.has(i.uuid)||i.flags?.[ID]?.consumivel===true||['comida','agua','municao','medico'].includes(i.system.categoria)||Object.values(i.flags??{}).some(m=>m?.consumivel===true||['municao','bm'].includes(m?.tipo));
}
const cache=new WeakMap();
function pendenciaDoRegistro(a,i){
 for(const journal of all(game.journal))for(const page of all(journal.pages))for(const [ns,meta]of Object.entries(page.flags??{})){
  if(!ns.startsWith('sangue-escuro-')||!meta||typeof meta!=='object'||!(meta.data||meta.storageVersion))continue;
  const raw=meta.stateJSON??(String(page.text?.content??'').trim().startsWith('<pre')?String(page.text.content).replace(/^\s*<pre[^>]*>/,'').replace(/<\/pre>\s*$/,'').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&amp;','&'):null);
  if(typeof raw!=='string')continue;let value=cache.get(meta);
  if(!value||value.raw!==raw){try{const data=JSON.parse(raw);value={raw,pending:data.pending?JSON.stringify(data.pending):''};}catch{return true;}cache.set(meta,value);}
  if(value.pending&&(value.pending.includes(JSON.stringify(i.uuid))||value.pending.includes(JSON.stringify(a.uuid))||value.pending.includes(a.uuid+'.Item.')))return true;
 }
 return false;
}
export function limpezaBloqueada(a,i){
 if(!a?.isOwner||pendenciaDoRegistro(a,i)||Object.values(a.flags??{}).some(m=>m&&pending.some(k=>!!m[k])))return true;
 return Object.values(i.flags??{}).some(m=>m&&(m.lock||m.provisional||m.instaladaEm||m.instaladaNo||m.instaladoEm));
}
const busy=new Set(),queue=new Map();let timer=null;
export async function limparConsumiveis(a){
 if(!a?.isOwner||a.pack||busy.has(a.uuid))return;busy.add(a.uuid);
 try{for(const i of all(a.items)){
  if(!consumivelEsgotado(i)||limpezaBloqueada(a,i)||Hooks.call('sangueEscuro.preRemoverConsumivel',a,i)===false)continue;
  if(i.flags?.['sangue-escuro-saques-mercantes']?.record){const m=game.modules?.get('sangue-escuro-saques-mercantes');if(!m?.active||typeof m.api?.descartarItem!=='function')continue;await m.api.descartarItem(i);}
  else if(a.items.get(i.id)===i&&consumivelEsgotado(i)&&!limpezaBloqueada(a,i))await a.deleteEmbeddedDocuments('Item',[i.id]);
 }}finally{busy.delete(a.uuid);}
}
export function agendarLimpeza(a){if(!a?.uuid||a.pack)return;queue.set(a.uuid,a);if(timer!==null)return;timer=setTimeout(async()=>{timer=null;const list=[...queue.values()];queue.clear();for(const actor of list){try{if(game.user?.isGM&&(!game.users?.activeGM||game.users.activeGM.isSelf))await limparConsumiveis(actor);}catch(e){console.warn('Sangue Escuro | Limpeza de consumível pendente',e.message);}}},0);}
export function registrarConsumiveis(){
 Hooks.on('sangueEscuro.vinculoAplicado',({baseUuid})=>agendarLimpeza(game.actors.get(baseUuid.split('.').at(-1))));
 Hooks.on('preUpdateItem',(i,changes={})=>{const n=changes['system.quantidade']??changes.system?.quantidade;if(i.type==='equipamento'&&Number(n)===0&&Number(i.system.quantidade)>0)consumidos.add(i.uuid);else if(Number(n)>0)consumidos.delete(i.uuid);});
 Hooks.on('deleteItem',i=>consumidos.delete(i.uuid));
 Hooks.on('updateItem',(i,changes={})=>{if(changes['system.quantidade']!==undefined||changes.system?.quantidade!==undefined)agendarLimpeza(i.parent);});
 Hooks.on('updateActor',a=>agendarLimpeza(a));
 Hooks.on('updateJournalEntryPage',p=>{if(Object.entries(p.flags??{}).some(([ns,m])=>ns.startsWith('sangue-escuro-')&&m&&(m.data||m.storageVersion)))for(const a of all(game.actors))agendarLimpeza(a);});
 Hooks.on('updateUser',()=>{for(const a of all(game.actors))agendarLimpeza(a);});
 Hooks.on('saquesMercantes.refresh',()=>{for(const a of all(game.actors))agendarLimpeza(a);});
}
export function limparEsgotadosAoIniciar(){const actors=[...all(game.actors),...all(game.scenes).flatMap(s=>all(s.tokens).map(t=>t.actor).filter(Boolean))];for(const a of actors)agendarLimpeza(a);}
