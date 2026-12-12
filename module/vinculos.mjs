import {registrarRegistrosInternos} from './registros-internos.mjs';
const ID='sangue-escuro',KEY='vinculoEmRevisao';
const all=c=>Array.from(c?.values?.()??c?.contents??c??[]);
const copy=v=>JSON.parse(JSON.stringify(v));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=v=>{if(Array.isArray(v))return v.map(clean);if(!v||typeof v!=='object')return v;const out=Object.fromEntries(Object.entries(v).filter(([k,x])=>x!==undefined&&!['_stats',KEY].includes(k)).map(([k,x])=>[k,clean(x)]));if(out.flags)for(const [k,x]of Object.entries(out.flags))if(x&&typeof x==='object'&&!Object.keys(x).length)delete out.flags[k];return out;};
export const igual=(a,b)=>a===b||!!a&&!!b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&igual(a[k],b[k]));
const snapshot=d=>{const s=clean(d.toObject());if(s.flags)for(const [k,v]of Object.entries(s.flags))if(v&&typeof v==='object'&&!Object.keys(v).length)delete s.flags[k];return s;};
const held=a=>a?.flags?.['sangue-escuro-saques-mercantes']?.holder;
const scenario=()=>game.sangueEscuro?.api?.cenarioAtivo??'base';
const gm=()=>{if(!game.user?.isGM||game.users.activeGM?.id!==game.user.id)throw Error('Esta revisão exige o Mestre ativo.');};
const meaningful=v=>v!=null&&v!==''&&(typeof v!=='object'||Object.entries(v).some(([k,x])=>!['_id','_stats'].includes(k)&&meaningful(x)));
const adapters=new Map();let queue=Promise.resolve();
const serial=fn=>{const next=queue.catch(()=>{}).then(fn);queue=next;return next;};
const lock=d=>d?.flags?.[ID]?.[KEY];
export function registrarAdaptadorVinculo(id,adapter){
 if(!/^[-a-z0-9]+$/.test(id)||!adapter||typeof adapter.inspect!=='function')throw Error('Adaptador de vínculo inválido.');
 if(adapters.has(id)&&adapters.get(id)!==adapter)throw Error('Adaptador de vínculo já registrado: '+id);
 adapters.set(id,adapter);
}
export function vincularNovoToken(doc,data,options={}){
 if(game.system?.id!==ID)return;
 const a=game.actors.get(data.actorId??doc.actorId),f=data.flags??doc.flags??{};
 if(lock(a)){ui.notifications.warn('Aguarde a revisão de vínculo deste personagem antes de criar outro token.');return false;}
 if(a?.type!=='character'||held(a)||data.actorLink===true||options.sangueEscuroIndependentToken||options.saquesIndependentToken||options.callistoIndependentToken||f[ID]?.tokenIndependente||f['sangue-escuro-saques-mercantes']?.independent||f['sangue-escuro-callisto-protocol']?.independent)return;
 const delta=data.delta??data.actorData??{},relevant=typeof delta==='object'?Object.fromEntries(Object.entries(delta).filter(([k])=>!['_id','_stats','type'].includes(k))):delta;
 if(meaningful(relevant)){ui.notifications.warn('Token com alterações próprias: use Sistema → Vínculos de personagens para revisar antes de compartilhar a ficha.');return;}
 doc.updateSource({actorLink:true});
}
export function vincularNovoAtor(doc,data,options={}){
 if(game.system?.id===ID&&data.type==='character'&&!held(data)&&!options.sangueEscuroIndependentToken&&!data.flags?.[ID]?.tokenIndependente)doc.updateSource({'prototypeToken.actorLink':true});
}
export function tokensIndependentes(){return all(game.scenes).flatMap(s=>all(s.tokens)).filter(t=>!t.actorLink&&t.actor?.type==='character'&&game.actors.get(t.actorId)?.type==='character'&&!held(game.actors.get(t.actorId)));}
const relatives=t=>tokensIndependentes().filter(x=>x.actorId===t.actorId&&x.uuid!==t.uuid);
const relatedData=t=>relatives(t).map(x=>({uuid:x.uuid,token:snapshot(x),actor:snapshot(x.actor)})).sort((a,b)=>a.uuid.localeCompare(b.uuid));
async function source(uuid){const t=await fromUuid(uuid),base=game.actors.get(t?.actorId);if(t?.documentName!=='Token'||t.actorLink||base?.type!=='character'||t.actor?.type!=='character'||held(base)||base.uuid===t.actor.uuid)throw Error('Escolha um token independente com ficha principal existente.');return {token:t,base,scene:t.actor,related:relatives(t)};}
function busy(ctx){
 const {base,scene,token}=ctx;
 const actors=[base,scene,...(ctx.related??[]).map(t=>t.actor)],keys=actors.map(a=>a.uuid);
 if(all(game.combats??(game.combat?[game.combat]:[])).some(c=>c.started&&all(c.combatants).some(x=>keys.includes(x.actor?.uuid))))throw Error('Encerre o combate deste personagem antes de revisar o vínculo.');
 for(const a of actors){
  if(lock(a)||lock(token))throw Error('Há uma revisão interrompida. Retome em Vínculos de personagens.');
  for(const [ns,f]of Object.entries(a.flags??{})){
   if(!ns.startsWith('sangue-escuro'))continue;
   if(f?.operacao||f?.pending||f?.pendente||f?.trabalho)throw Error('Conclua a operação de '+ns+' antes de revisar o vínculo.');
   for(const k of ['stateJSON','operatorState'])if(typeof f?.[k]==='string'){
    let s;try{s=JSON.parse(f[k]);}catch{throw Error('Estado de '+ns+' inválido; confira o painel da expansão.');}
    if(s.pending||s.operation||s.hold||s.injection)throw Error('Conclua a operação, contenção ou atendimento de '+ns+' antes de revisar.');
   }
  }
  for(const i of all(a.items))for(const f of Object.values(i.flags??{}))if(f?.lock||f?.provisional)throw Error('Conclua a transferência de '+i.name+' antes de revisar.');
 }
 for(const [id,version]of [['sangue-escuro-saques-mercantes','0.3.6'],['sangue-escuro-metro','0.1.8'],['sangue-escuro-callisto-protocol','0.2.6']])if(game.modules?.get(id)?.active&&!adapters.has(id))throw Error('Atualize '+id+' para '+version+' ou superior antes desta revisão. Novos tokens já compartilham a ficha pelo núcleo.');
 const liveStatuses=new Set(['pending','quoted','paid','prepared','applying','committed','open','resolving','active','em-servico','aguardando','pendente']);
 const verify=(v,ns)=>{
  if(!v||typeof v!=='object')return;
  if(v.pending||v.pendente)throw Error('Confira a operação pendente de '+ns+' antes de vincular.');
  if(v.combo&&keys.some(k=>JSON.stringify(v.combo).includes(k)))throw Error('Encerre o combo de '+ns+' antes de vincular.');
  const status=v.status??v.phase??v.estado;
  if(liveStatuses.has(status)&&keys.some(k=>JSON.stringify(v).includes(k)))throw Error('Conclua os pedidos ou registros ativos de '+ns+' deste personagem antes de vincular.');
  for(const [key,x]of Object.entries(v))if(!['receipts','events','history','historico','log','actorLinkBackups','coreActorLinks'].includes(key)&&x&&typeof x==='object')verify(x,ns);
 };
 for(const j of all(game.journal))for(const p of all(j.pages))for(const [ns,f]of Object.entries(p.flags??{})){
  if(ns===ID||!ns.startsWith('sangue-escuro-')||!game.modules.get(ns)?.active||typeof f?.stateJSON!=='string')continue;
  let s;try{s=JSON.parse(f.stateJSON);}catch{throw Error('Confira o registro interno de '+ns+' antes de vincular.');}verify(s,ns);
 }
 if(game.modules?.get('sangue-escuro-logistica')?.active){let s;try{s=game.settings.get('sangue-escuro-logistica','dados');}catch{throw Error('Registros da Logística indisponíveis.');}verify(s,'Logística');}
}
const state=a=>{const s=snapshot(a);return {system:s.system??{},flags:s.flags??{},effects:s.effects??[]};};
async function inspect(ctx){const out={};for(const [id,a]of adapters)out[id]=copy(await a.inspect(ctx));return out;}
export async function revisarVinculo(tokenUuid){
 gm();const ctx=await source(tokenUuid);busy(ctx);
 const base=snapshot(ctx.base),scene=snapshot(ctx.scene),ids=[...new Set([...(base.items??[]),...(scene.items??[])].map(i=>i._id))].sort();
 const rows=ids.map(id=>{const a=base.items?.find(i=>i._id===id)??null,b=scene.items?.find(i=>i._id===id)??null;return {id,base:a,scene:b,same:igual(a,b)};});
 return {tokenUuid,baseUuid:ctx.base.uuid,sceneUuid:ctx.scene.uuid,name:ctx.base.name,sceneName:ctx.token.parent?.name,rows,resources:{base:state(ctx.base),scene:state(ctx.scene)},expected:{base,scene,token:snapshot(ctx.token),related:relatedData(ctx.token),scenario:scenario(),adapters:await inspect(ctx)}};
}
// Só remapeia referências exatas ao Actor ou aos seus documentos embutidos.
export function remap(v,from,to){if(typeof v==='string'){if(v===from||v.startsWith(from+'.'))return to+v.slice(from.length);if((v.startsWith('{')||v.startsWith('['))&&v.includes(from)){try{return JSON.stringify(remap(JSON.parse(v),from,to));}catch{}}return v;}if(Array.isArray(v))return v.map(x=>remap(x,from,to));return v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,remap(x,from,to)])):v;}
function operation(j){const raw=j?.flags?.[ID]?.vinculoJSON;if(!raw)throw Error('Registro de vínculo indisponível. Restaure a cópia anterior.');return JSON.parse(raw);}
async function save(j,op){gm();const value=JSON.stringify(op);try{await j.update({['flags.'+ID+'.vinculoJSON']:value},{seVinculo:op.id});}catch(e){if(j.flags?.[ID]?.vinculoJSON!==value)throw e;}if(j.flags?.[ID]?.vinculoJSON!==value)throw Error('A gravação da revisão não foi confirmada.');}
async function checked(fn,verify){gm();try{await fn();}catch(e){if(!verify())throw e;}if(!verify())throw Error('Alteração não confirmada. Retome em Vínculos de personagens.');}
// Restauração de estado, sem reaplicar dano, quedas, custos ou outras ações.
// noHook é uma opção nativa de DatabaseOperation do Foundry 13; permissões e validação permanecem nativas.
const options=op=>({seVinculo:op.id,noHook:true,render:true,diff:false,recursive:false,keepId:true});
function validateReferences(after){
 const ids=new Set(after.items.map(i=>i._id));
 const walk=v=>{if(typeof v==='string'){if(v.startsWith(after.baseUuid+'.Item.')&&!ids.has(v.slice((after.baseUuid+'.Item.').length).split('.')[0]))throw Error('O estado escolhido aponta para um item ausente. Escolha origens compatíveis.');if(v.startsWith('{')||v.startsWith('[')){let parsed;try{parsed=JSON.parse(v);}catch{}if(parsed)walk(parsed);}}else if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')Object.values(v).forEach(walk);};
 walk(after.resources);after.items.forEach(walk);
 for(const i of after.items)for(const [ns,f]of Object.entries(i.flags??{}))if(typeof f?.filtro==='string'&&f.filtro.startsWith(after.baseUuid+'.Item.')){const target=after.items.find(x=>after.baseUuid+'.Item.'+x._id===f.filtro);if(target?.flags?.[ns]?.instaladaEm!==after.baseUuid+'.Item.'+i._id)throw Error('Máscara e filtro têm vínculos incompatíveis. Escolha os itens da mesma origem ou remova o filtro antes de revisar.');}
}
export function operacoesVinculo(){gm();return all(game.journal).filter(j=>j.flags?.[ID]?.vinculoJSON).map(j=>({journal:j,...operation(j)}));}
export async function aplicarVinculo(d){return serial(async()=>{
 gm();if(d.confirmed!==true)throw Error('Confirme a revisão dos itens e recursos.');
 const r=await revisarVinculo(d.tokenUuid);if(!igual(r.expected,d.expected))throw Error('A ficha ou o token mudou. Abra uma nova revisão.');
 if(!['base','scene'].includes(d.resources))throw Error('Escolha a origem dos recursos e condições.');
 const items=r.rows.map(row=>{const pick=row.same?'base':d.choices?.[row.id];if(!['base','scene'].includes(pick)||!row[pick])throw Error('Escolha a origem de cada item divergente.');return remap(copy(row[pick]),r.sceneUuid,r.baseUuid);});
 const after={baseUuid:r.baseUuid,items,resources:remap(copy(r.resources[d.resources]),r.sceneUuid,r.baseUuid)};validateReferences(after);
 const ctx=await source(r.tokenUuid),plans={};for(const [id,a]of adapters)if(a.prepare)plans[id]=copy(await a.prepare(ctx,r.expected.adapters[id],d));
 const op={id:foundry.utils.randomID(),status:'pending',phase:'lock',time:Date.now(),name:r.name,tokenUuid:r.tokenUuid,baseUuid:r.baseUuid,sceneUuid:r.sceneUuid,before:r.expected,after,plans,choices:copy(d.choices??{}),resources:d.resources};
 const journal=await JournalEntry.create({name:'Vínculo — '+r.name,ownership:{default:0},flags:{[ID]:{registroInterno:{modulo:ID},vinculoJSON:JSON.stringify(op)}}});
 if(!journal||!igual(operation(journal),op))throw Error('Cópia anterior não confirmada. Nenhum vínculo aplicado.');
 await resume(journal);return journal;
 });}
async function resume(j){
 gm();const op=operation(j);if(op.status==='done')return;if(op.status==='cancelled')throw Error('Esta preparação foi cancelada. Abra uma nova revisão.');
 if(scenario()!==op.before.scenario)throw Error('Selecione o cenário original desta revisão para retomar.');
 const base=await fromUuid(op.baseUuid),token=await fromUuid(op.tokenUuid),scene=token?.actor;
 if(!base||!token||token.actorId!==base.id)throw Error('Ficha ou token indisponível; restaure a cópia anterior.');
 for(const id of Object.keys(op.before.adapters))if(!adapters.has(id)||!game.modules.get(id)?.active)throw Error('Ative o módulo '+id+' para retomar a conferência.');
 if(op.phase==='lock'){
  if(token.actorLink||!igual(snapshot(base),op.before.base)||!igual(snapshot(scene),op.before.scene)||!igual(snapshot(token),op.before.token)||!igual(relatedData(token),op.before.related))throw Error('Documentos mudaram antes do bloqueio. A cópia foi preservada. Cancele esta preparação e revise novamente.');
  const current=await inspect({base,scene,token,related:relatives(token)});if(!igual(current,op.before.adapters))throw Error('Registros dos módulos mudaram. Cancele a preparação e revise novamente.');
  // O bloqueio da ficha principal também protege seus Actors sintéticos, sem alterar seus deltas.
  for(const doc of [base,token])await checked(()=>doc.update({['flags.'+ID+'.'+KEY]:op.id},{seVinculo:op.id,noHook:true}),()=>lock(doc)===op.id);
  op.phase='items';await save(j,op);
 }
 for(const doc of [base,token])if(op.phase!=='unlock'&&lock(doc)!==op.id||op.phase==='unlock'&&lock(doc)&&lock(doc)!==op.id)throw Error('Bloqueio da revisão ausente ou substituído. Confira a cópia anterior antes de continuar.');
 if(op.phase==='items'){
  if(!igual(state(base),{system:op.before.base.system??{},flags:op.before.base.flags??{},effects:op.before.base.effects??[]}))throw Error('Recursos da ficha mudaram durante a revisão. Confira a cópia anterior.');
  for(const row of op.after.items){
   const i=base.items.get(row._id),before=op.before.base.items?.find(x=>x._id===row._id);
   if(i&&igual(snapshot(i),row))continue;
   if(before&&(!i||!igual(snapshot(i),before))||!before&&i)throw Error('Um item mudou durante a revisão. Confira a cópia anterior.');
   await checked(()=>i?i.update(copy(row),options(op)):base.createEmbeddedDocuments('Item',[copy(row)],options(op)),()=>!!base.items.get(row._id)&&igual(snapshot(base.items.get(row._id)),row));
  }
  if(!igual(all(base.items).map(snapshot).sort((a,b)=>a._id.localeCompare(b._id)),[...op.after.items].sort((a,b)=>a._id.localeCompare(b._id))))throw Error('Inventário mudou durante a revisão. Confira antes de retomar.');
  op.phase='resources';await save(j,op);
 }
 if(op.phase==='resources'){
  const desired=op.after.resources,current=state(base),before={system:op.before.base.system??{},flags:op.before.base.flags??{},effects:op.before.base.effects??[]};
  if(!igual(current,desired)){
   // Efeitos embutidos são reconciliados separadamente, mantendo IDs.
   if(!igual(current.system,before.system)&&!igual(current.system,desired.system)||!igual(current.flags,before.flags)&&!igual(current.flags,desired.flags))throw Error('Os recursos mudaram. Confira a cópia anterior.');
   for(const e of all(base.effects)){const raw=snapshot(e),old=before.effects.find(x=>x._id===e.id),target=desired.effects.find(x=>x._id===e.id);if(!igual(raw,old)&&!igual(raw,target))throw Error('Um efeito mudou durante a revisão.');if(!target)await checked(()=>base.deleteEmbeddedDocuments('ActiveEffect',[e.id],options(op)),()=>!base.effects.get(e.id));}
   for(const e of desired.effects){const old=base.effects.get(e._id);if(old&&igual(snapshot(old),e))continue;await checked(()=>old?old.update(copy(e),options(op)):base.createEmbeddedDocuments('ActiveEffect',[copy(e)],options(op)),()=>!!base.effects.get(e._id)&&igual(snapshot(base.effects.get(e._id)),e));}
   await checked(()=>base.update({system:copy(desired.system),flags:{...copy(desired.flags),[ID]:{...desired.flags[ID],[KEY]:op.id}}},options(op)),()=>igual(state(base),desired));
  }
  op.phase='adapters';await save(j,op);
 }
 if(op.phase==='adapters'){
  for(const [id,plan]of Object.entries(op.plans))await adapters.get(id).apply(plan,{operation:op,journal:j,base,token});
  op.phase='link';await save(j,op);
 }
 if(op.phase==='link'){
  if(!igual(state(base),op.after.resources)||!igual(all(base.items).map(snapshot).sort((a,b)=>a._id.localeCompare(b._id)),[...op.after.items].sort((a,b)=>a._id.localeCompare(b._id))))throw Error('A ficha mudou antes de confirmar o vínculo.');
  if(!token.actorLink&&!igual(snapshot(token),op.before.token))throw Error('O delta do token mudou durante a revisão. Confira a cópia anterior.');
  await checked(()=>base.update({'prototypeToken.actorLink':true},{seVinculo:op.id,noHook:true}),()=>base.prototypeToken?.actorLink===true);
  await checked(()=>token.update({actorLink:true},{seVinculo:op.id}),()=>token.actorLink===true);
  op.phase='unlock';await save(j,op);
 }
 if(op.phase==='unlock'){
  // A última gravação da ficha publica a atualização normal para os painéis de todos os clientes.
  for(const doc of [token,base])if(lock(doc)===op.id)await checked(()=>doc.update({['flags.'+ID+'.-='+KEY]:null},{seVinculo:op.id}),()=>!lock(doc));
  op.status='done';op.phase='done';await save(j,op);
  base.render?.(false);Hooks.callAll('sangueEscuro.vinculoAplicado',{baseUuid:op.baseUuid,tokenUuid:op.tokenUuid});ui.notifications.info('Token vinculado à ficha principal. Cópia anterior guardada em Vínculos de personagens.');
 }
}
export function retomarVinculo(id){return serial(async()=>{gm();const j=game.journal.get(id);return resume(j);});}
export function cancelarPreparacaoVinculo(id){return serial(async()=>{gm();const j=game.journal.get(id),op=operation(j);if(op.phase!=='lock')throw Error('A aplicação já começou. Retome a conferência.');for(const uuid of [op.baseUuid,op.tokenUuid]){const doc=await fromUuid(uuid);if(lock(doc)===op.id)await checked(()=>doc.update({['flags.'+ID+'.-='+KEY]:null},{seVinculo:op.id,noHook:true}),()=>!lock(doc));}op.status='cancelled';op.phase='cancelled';await save(j,op);});}
export function protegerVinculo(doc,changes,options={}){
 let a=doc;while(a&&!['Actor','Token'].includes(a.documentName))a=a.parent;
 const id=lock(a)??(a?.documentName==='Token'?lock(game.actors.get(a.actorId)):a?.isToken?lock(a.token)??lock(game.actors.get(a.id)):null);if(id&&(!game.user?.isGM||options.seVinculo!==id)){ui.notifications.warn('Personagem em revisão de vínculo. O Mestre deve retomar a conferência antes de editar ou usar recursos.');return false;}
}
const form=(title,content)=>foundry.applications.api.DialogV2.prompt({window:{title},position:{width:700},content,rejectClose:false,ok:{label:'Confirmar',callback:(e,b)=>new foundry.applications.ux.FormDataExtended(b.form).object}});
export function htmlRevisao(r){const label=i=>{if(!i)return 'Ausente';const s=i.system??{},details=[];if(i.type==='arma'){if(s.capacidade)details.push('Munição '+(s.municaoAtual??s.capacidade)+'/'+s.capacidade);details.push(s.equipada?'Equipada':'Guardada');if(s.travada)details.push('Travada');}if(s.durabilidade?.max)details.push('PD '+s.durabilidade.value+'/'+s.durabilidade.max);if(i.type==='protecao')details.push(s.vestida?'Vestida':'Guardada');if(s.usosMax>0)details.push('Usos '+s.usos+'/'+s.usosMax);return esc(i.name)+(i.type==='equipamento'?' × '+esc(s.quantidade??0):'')+(details.length?'<br><small>'+esc(details.join(' · '))+'</small>':'');};const summary=s=>`PV ${esc(s.system.pv?.value??'—')}/${esc(s.system.pv?.max??'—')}, SAN ${esc(s.system.ps?.value??'—')}, Sorte ${esc(s.system.sorte?.value??'—')}, EST ${esc(s.system.estresse?.value??'—')}`;
 return `<p><strong>${esc(r.name)}</strong> · ${esc(r.sceneName)}</p><p>O token passará a compartilhar a ficha principal. Itens exclusivos são preservados; itens com o mesmo ID ficam em uma única cópia, sem somar quantidades. Uma cópia anterior completa será guardada, acessível somente ao Mestre.</p><div style="max-height:40vh;overflow:auto"><table><thead><tr><th>Ficha principal</th><th>Token na cena</th><th>Manter</th></tr></thead><tbody>${r.rows.map((row,n)=>`<tr><td>${label(row.base)}</td><td>${label(row.scene)}</td><td>${row.same?'Idêntico':`<select name="pick${n}" required>${row.base&&row.scene?'<option value="">Escolha</option>':''}${row.base?'<option value="base">Ficha principal</option>':''}${row.scene?'<option value="scene">Token</option>':''}</select>`}</td></tr>`).join('')}</tbody></table></div><label>Recursos, condições e estado das expansões<select name="resources" required><option value="">Escolha a origem</option><option value="base">Ficha principal: ${summary(r.resources.base)}</option><option value="scene">Token: ${summary(r.resources.scene)}</option></select></label><p>A origem escolhida fornece atributos, PV, SAN, Sorte, condições, efeitos e estado das expansões. Nome, retrato e permissões da ficha principal são mantidos.</p>${Object.entries(r.expected.adapters).map(([id,s])=>adapters.get(id).html?.(s)??'').join('')}<label><input type="checkbox" name="confirmed" required> Revisei os itens e a origem dos recursos.</label>`;
}
export async function abrirVinculos({actorUuid}={}){
 gm();const pending=operacoesVinculo().filter(o=>o.status==='pending');
 if(pending.length){const d=await form('Retomar revisão de vínculo',`<p>Uma revisão foi interrompida. Os dados anteriores estão preservados.</p><select name="id">${pending.map(o=>`<option value="${o.journal.id}">${esc(o.name)} · ${esc(o.phase)}</option>`).join('')}</select><select name="action"><option value="resume">Retomar</option><option value="export">Baixar cópia anterior</option><option value="cancel">Cancelar preparação sem alterações aplicadas</option></select>`);if(!d)return;if(d.action==='export')return game.journal.get(d.id).exportToJSON();return d.action==='cancel'?cancelarPreparacaoVinculo(d.id):retomarVinculo(d.id);}
 const tokens=tokensIndependentes(),ops=operacoesVinculo();
 const d=await form('Vínculos de personagens',`<p>Novos tokens de sobreviventes compartilham automaticamente a ficha principal. Criaturas mantêm fichas independentes.</p>${tokens.length?`<label>Token independente<select name="tokenUuid">${tokens.map(t=>`<option value="${t.uuid}"${t.actor.uuid===actorUuid?' selected':''}>${esc(t.actor.name)} · ${esc(t.parent?.name)}</option>`).join('')}</select></label>`:'<p>Nenhum token independente de sobrevivente para revisar.</p>'}<label>Ação<select name="action">${tokens.length?'<option value="review">Revisar vínculo</option>':''}${ops.length?'<option value="export">Baixar cópia anterior</option>':''}</select></label>${ops.length?`<label>Cópia anterior<select name="backup">${ops.map(o=>`<option value="${o.journal.id}">${esc(o.name)} · ${esc(new Date(o.time).toLocaleString('pt-BR'))}</option>`).join('')}</select></label>`:''}`);
 if(!d)return;if(d.action==='export')return game.journal.get(d.backup).exportToJSON();if(d.action!=='review')return;
 const r=await revisarVinculo(d.tokenUuid),choices=await form('Revisar inventário e recursos',htmlRevisao(r));if(!choices)return;
 return aplicarVinculo({...choices,tokenUuid:r.tokenUuid,expected:r.expected,choices:Object.fromEntries(r.rows.map((row,n)=>[row.id,row.same?'base':choices['pick'+n]])),confirmed:choices.confirmed===true});
}
export function registrarVinculos(){
 registrarRegistrosInternos(ID,{nome:'Sistema — Vínculos de personagens'});
 class Menu extends foundry.applications.api.ApplicationV2{async render(){try{return await abrirVinculos();}catch(e){console.error(ID,e);ui.notifications.error(e.message);}}}
 game.settings.registerMenu(ID,'vinculosPersonagens',{name:'Vínculos de personagens',label:'Revisar tokens e cópias anteriores',hint:'Compartilhamento de ficha e inventário entre sobreviventes e seus tokens. Revisão de tokens antigos com cópia anterior.',icon:'fas fa-link',type:Menu,restricted:true});
 Hooks.on('preCreateToken',vincularNovoToken);Hooks.on('preCreateActor',vincularNovoAtor);
 for(const name of ['preUpdateActor','preUpdateToken','preUpdateItem','preUpdateActiveEffect'])Hooks.on(name,protegerVinculo);
 for(const name of ['preDeleteActor','preDeleteToken','preDeleteItem','preDeleteActiveEffect'])Hooks.on(name,(doc,options)=>protegerVinculo(doc,{},options));
 for(const name of ['preCreateItem','preCreateActiveEffect'])Hooks.on(name,(doc,data,options)=>protegerVinculo(doc,{},options));
 Hooks.on('sangueEscuro.preAtaque',(a,i)=>protegerVinculo(a,{},{}));
 Hooks.on('preDeleteJournalEntry',j=>{if(j.flags?.[ID]?.vinculoJSON&&operation(j).status==='pending'){ui.notifications.warn('Retome ou cancele a preparação do vínculo antes de excluir esta cópia.');return false;}});
 Hooks.on('preDeleteScene',s=>{if(all(s.tokens).some(t=>protegerVinculo(t,{},{} )===false))return false;});
}
