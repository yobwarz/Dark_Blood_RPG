import {serialAtor,exigirDono,esc} from './drs-runtime.mjs';
const busy=new Set();
export async function publicarHabilidade(actor,item,{usar=false}={}){
 exigirDono(actor);if(item?.type!=='habilidade'||actor.items.get(item.id)!==item||item.isOwner===false)throw Error('Escolha uma habilidade desta ficha.');
 const key=item.uuid??actor.uuid+'.'+item.id;if(busy.has(key))return null;busy.add(key);
 try{return await serialAtor(actor,async()=>{
  exigirDono(actor);if(actor.items.get(item.id)!==item)throw Error('Habilidade indisponível.');
  const sem=item.flags?.['sangue-escuro-saques-mercantes'];if(sem?.lock||sem?.provisional)throw Error('Conclua a operação pendente antes de usar esta habilidade.');
  const u=item.system.usos??{max:0,value:0};let restantes=Number(u.value)||0;
  if(usar&&u.max>0){if(restantes<=0){ui.notifications.warn(item.name+' não tem usos restantes.');return null;}restantes--;await item.update({'system.usos.value':restantes});if(item.system.usos.value!==restantes)throw Error('O uso da habilidade não foi confirmado.');}
  const editor=foundry.applications?.ux?.TextEditor?.implementation,raw=String(item.system.descricao??'');
  const descricao=editor?.enrichHTML?await editor.enrichHTML(raw,{secrets:false,async:true}):esc(raw.replace(/<(section|div)\b[^>]*class=["'][^"']*secret[^"']*["'][^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<[^>]*>/g,' '));
  const message=await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`<div class="se-flavor se-habilidade-cartao"><h3>${esc(item.name)}</h3><p>${esc(actor.name)} ${usar?'usa':'apresenta'} <strong>${esc(item.name)}</strong>${usar&&u.max>0?' · '+restantes+'/'+Number(u.max)+' usos restantes':''}.</p><div class="se-habilidade-descricao">${descricao}</div>${usar?'<p class="se-nota">Uso registrado. Custos e efeitos seguem a descrição e os controles do cenário.</p>':''}</div>`,flags:{'sangue-escuro':{habilidade:{ator:actor.uuid,item:item.uuid,uso:usar}}}});
  if(usar)Hooks.callAll('sangueEscuro.habilidade',actor,item);return message;
 });}finally{busy.delete(key);}
}
