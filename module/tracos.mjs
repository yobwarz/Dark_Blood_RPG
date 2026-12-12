const ID='sangue-escuro';
const all=c=>c?.contents??Array.from(c?.values?.()??c??[]);
const plain=s=>String(s??'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
const normal=s=>plain(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const metadata=/^(?:pv|pve|na|pr|deslocamento|iniciativa|forca|agilidade|constituicao|categoria|tipo|nivel de perigo|anatomia|simbologia|sinais de presenca|custo)(?: |$)/;
const group=/^(?:ataques?|acoes|reacoes|habilidades?|tracos|caracteristicas|anatomia|taticas|bestiario|dados|comportamento)$/;
const excluded=/^(?:sinais?|sinal|comportamento|onde aparece|aparencia|descricao|historia|origem|perfil|narrativa|equipamentos?|recompensas?|saque|pv|na|pr|deslocamento|iniciativa|atributos?|percepcao passiva|pve|malicia associada|caracteristica|valor|forca|agilidade|constituicao)$/;
function secretRanges(html){const ranges=[],stack=[];let start=null;for(const m of html.matchAll(/<\/?([a-z][a-z0-9]*)\b[^>]*>/gi)){const close=m[0].startsWith('</'),tag=m[1].toLowerCase();if(close){const index=stack.map(x=>x.tag).lastIndexOf(tag);if(index<0)continue;stack.splice(index);if(start!==null&&!stack.some(x=>x.secret)){ranges.push([start,m.index+m[0].length]);start=null;}}else if(!/\/$/.test(m[0].slice(0,-1))&&!['br','img','hr','input','meta','link','source','wbr'].includes(tag)){const secret=/\bclass\s*=\s*["'][^"']*\bsecret\b/i.test(m[0]);stack.push({tag,secret});if(secret&&start===null)start=m.index;}}if(start!==null)ranges.push([start,html.length]);return ranges;}
export function extrairTracos(data){
 if(data?.type!=='criatura'||typeof data.system?.notas!=='string')return {itens:[],notas:data?.system?.notas??''};
 const html=data.system.notas,ranges=secretRanges(html),items=all(data.items),generated=new Map(items.filter(i=>i.flags?.[ID]?.tracoExtraido).map(i=>[normal(i.name),i])),existing=new Set(items.filter(i=>['habilidade','arma'].includes(i.type)).map(i=>normal(i.name))),found=new Set(),itens=[],remove=[];
 for(const m of html.matchAll(/<h([34])\b[^>]*>([\s\S]*?)<\/h\1>/gi)){
  const name=plain(m[2]).replace(/[.:\s]+$/g,''),key=normal(name),start=m.index,from=start+m[0].length;
  if(!key||name.length>100||group.test(key)||excluded.test(key)||metadata.test(key)||/^\d/.test(key))continue;
  const rest=html.slice(from),next=rest.search(/<h[1-4]\b|<p\b[^>]*>\s*<(?:strong|b)\b[^>]*>(?:Comportamento|Sinais|Onde aparece)[.:]/i),end=next<0?html.length:from+next,body=html.slice(from,end).trim();
  if(!body||/<table\b/i.test(body)||ranges.some(([a,b])=>start<b&&end>a)||plain(body).length<8)continue;
  const prior=generated.get(key);if(prior&&plain(prior.system.descricao)===plain(body)){remove.push([start,end]);continue;}if(existing.has(key)||found.has(key))continue;
  found.add(key);itens.push({name,type:'habilidade',img:'icons/svg/book.svg',system:{grupo:'Traços da criatura',custo:0,prerequisito:'',usos:{value:0,max:0,recarga:''},descricao:body},flags:{[ID]:{tracoOrigem:key,tracoExtraido:true}}});remove.push([start,end]);
 }
 for(const m of html.matchAll(/<p\b[^>]*>[\s\S]*?<\/p>/gi)){
  if([...ranges,...remove].some(([s,e])=>m.index<e&&m.index+m[0].length>s))continue;
  const label=m[0].match(/^<p\b[^>]*>\s*(?:<em>\s*)?<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/i);if(!label)continue;
  let name=plain(label[2]).replace(/[.:\s]+$/g,'').trim();if(name.length>100){const short=name.match(/^(.{2,80}?)\.\s/);if(short)name=short[1];}const key=normal(name),body=plain(m[0]).slice(name.length).replace(/^[\s.:—–-]+/,'');
  if(!key||name.length>100||excluded.test(key)||metadata.test(key)||body.length<8||/^\d/.test(key)||found.has(key))continue;
  const prior=generated.get(key);if(prior&&plain(prior.system.descricao)===plain(m[0])){remove.push([m.index,m.index+m[0].length]);continue;}
  const base=normal(name.replace(/\s*(?:[—–]|\[|,)\s*\d+\s*(?:aç|ac|reaç|reac)[\s\S]*$/i,''));if(existing.has(key)||existing.has(base))continue;
  found.add(key);itens.push({name,type:'habilidade',img:'icons/svg/book.svg',system:{grupo:'Traços da criatura',custo:0,prerequisito:'',usos:{value:0,max:0,recarga:''},descricao:m[0]},flags:{[ID]:{tracoOrigem:key,tracoExtraido:true}}});remove.push([m.index,m.index+m[0].length]);
 }
 if(!itens.length&&!ranges.length&&/^Perfil-base do Bestiário\./i.test(plain(html))&&(!/<[^>]+>/.test(html)||/^<p\b[^>]*>[\s\S]*<\/p>\s*$/i.test(html)&&(html.match(/<p\b/gi)??[]).length===1)){
  const name='Características do perfil',key=normal(name),prior=generated.get(key);
  if(prior&&plain(prior.system.descricao)===plain(html))remove.push([0,html.length]);
  else if(!existing.has(key)){const text=plain(html).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));itens.push({name,type:'habilidade',img:'icons/svg/book.svg',system:{grupo:'Traços da criatura',custo:0,usos:{value:0,max:0,recarga:''},descricao:'<p>'+text+'</p>'},flags:{[ID]:{tracoOrigem:key,tracoExtraido:true}}});remove.push([0,html.length]);}
 }
 let notas=html;for(const [s,e]of remove.sort((a,b)=>b[0]-a[0]))notas=notas.slice(0,s)+notas.slice(e);return {itens,notas};
}
export function prepararTracos(data){if(data?.type!=='criatura')return data;const r=extrairTracos(data);return r.itens.length||r.notas!==data.system?.notas?{...data,system:{...data.system,notas:r.notas},items:[...all(data.items),...r.itens]}:data;}
export async function migrarTracosAtor(actor){
 if(actor?.type!=='criatura')return 0;const before=actor.system.notas,r=extrairTracos(actor);if(!r.itens.length&&r.notas===before)return 0;
 if(r.itens.length)await actor.createEmbeddedDocuments('Item',r.itens);
 const names=new Set(all(actor.items).filter(i=>i.type==='habilidade'&&i.flags?.[ID]?.tracoExtraido).map(i=>normal(i.name)));
 if(r.itens.some(i=>!names.has(normal(i.name))))throw Error('Traços não confirmados em '+actor.name+'. Anotações preservadas.');
 if(actor.system.notas!==before)throw Error('As anotações mudaram durante a organização de '+actor.name+'. Confira os traços.');
 await actor.update({'system.notas':r.notas});if(actor.system.notas!==r.notas)throw Error('As anotações não foram confirmadas. A organização será retomada.');return r.itens.length;
}
let running=false;
export async function organizarTracos(){
 if(running||!game.user?.isGM||game.users?.activeGM&&!game.users.activeGM.isSelf)return;running=true;const errors=[];
 try{const actors=[...all(game.actors),...all(game.scenes).flatMap(s=>all(s.tokens).map(t=>t.actor).filter(Boolean))],seen=new Set();for(const a of actors){if(seen.has(a.uuid))continue;seen.add(a.uuid);try{await migrarTracosAtor(a);}catch(e){errors.push(a.name+': '+e.message);}}
 for(const pack of all(game.packs)){if(pack.documentName!=='Actor'||!String(pack.collection??'').startsWith('world.'))continue;const locked=!!pack.locked;let changed=false;try{const docs=await pack.getDocuments(),candidates=docs.filter(a=>{const r=extrairTracos(a);return a.type==='criatura'&&(r.itens.length||r.notas!==a.system.notas);});if(!candidates.length)continue;if(locked){await pack.configure({locked:false});changed=true;}for(const a of candidates){try{await migrarTracosAtor(a);}catch(e){errors.push(a.name+': '+e.message);}}}catch(e){errors.push(pack.collection+': '+e.message);}finally{if(changed)await pack.configure({locked:true});}}
 if(errors.length)throw Error(errors.slice(0,6).join('; '));
 }finally{running=false;}
}
export function registrarTracos(){Hooks.on('preCreateActor',(doc,data)=>{const out=prepararTracos(data);if(out!==data)doc.updateSource({items:out.items,'system.notas':out.system.notas});});}
