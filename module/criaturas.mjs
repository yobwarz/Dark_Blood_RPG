import {serialAtor} from './drs-runtime.mjs';
export const escaparCriatura=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function golpeDaCriatura(actor,id=null){
 if(!id)return {nome:actor.name,ataque:actor.system.ataque,dano:actor.system.dano,tipoDano:actor.system.tipoDano};
 const golpe=(actor.system.golpes??[]).find(g=>g.id===id);if(!golpe)throw Error('Este ataque não está mais na ficha da criatura.');return golpe;
}
export function validarGolpe(data){
 const nome=String(data.nome??'').trim(),dano=String(data.dano??'').trim(),ataque=Number(data.ataque);
 if(!nome||nome.length>100||!Number.isSafeInteger(ataque)||!dano||!Roll.validate(dano)||!CONFIG.SE.TIPOS_DANO.includes(data.tipoDano))throw Error('Confira nome, bônus inteiro, fórmula de dano e tipo.');
 return {nome,ataque,dano,tipoDano:data.tipoDano,descricao:String(data.descricao??'').trim().slice(0,3000)};
}
function editar(actor){if(actor.type!=='criatura'||!actor.isOwner)throw Error('Você não pode editar esta criatura.');}
export async function salvarGolpe(actor,data,id=null){
 return serialAtor(actor,async()=>{
 editar(actor);const value=validarGolpe(data),golpes=foundry.utils.deepClone(actor.system.golpes??[]);
 if(id){const index=golpes.findIndex(g=>g.id===id);if(index<0)throw Error('Ataque removido. Reabra a ficha.');golpes[index]={...value,id};}
 else golpes.push({...value,id:foundry.utils.randomID()});
 await actor.update({'system.golpes':golpes});
 });
}
export async function removerGolpe(actor,id){return serialAtor(actor,async()=>{editar(actor);await actor.update({'system.golpes':(actor.system.golpes??[]).filter(g=>g.id!==id)});});}
export async function formularioGolpe(actor,id=null){
 editar(actor);const s=id?golpeDaCriatura(actor,id):{nome:'Novo ataque',ataque:actor.system.ataque,dano:actor.system.dano,tipoDano:actor.system.tipoDano,descricao:''},e=escaparCriatura;
 const data=await foundry.applications.api.DialogV2.prompt({window:{title:id?'Editar ataque':'Novo ataque da criatura'},content:`<label>Nome<input name="nome" maxlength="100" value="${e(s.nome)}" required></label><label>Bônus de ataque<input type="number" name="ataque" step="1" value="${s.ataque}"></label><label>Dano<input name="dano" value="${e(s.dano)}" required></label><label>Tipo<select name="tipoDano">${CONFIG.SE.TIPOS_DANO.map(t=>`<option${s.tipoDano===t?' selected':''}>${e(t)}</option>`).join('')}</select></label><label>Alcance, custo e requisitos<textarea name="descricao" rows="4">${e(s.descricao)}</textarea></label><p>Descreva requisitos e custos específicos. O ataque não cria um orçamento de ações adicional nem ignora as regras do cenário.</p>`,rejectClose:false,ok:{label:'Salvar ataque',callback:(e,b)=>new foundry.applications.ux.FormDataExtended(b.form).object}});
 if(data)await salvarGolpe(actor,data,id);
}
