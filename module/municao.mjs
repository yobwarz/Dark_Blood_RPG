import {serialAtor,exigirDono,esc} from './drs-runtime.mjs';
const ID='sangue-escuro';
const lista=c=>c?.contents??Array.from(c?.values?.()??[]);
const normal=s=>{const n=String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');return n==='44'?'44magnum':n;};
const inteiro=n=>Number.isSafeInteger(n)&&n>=0;
export function reservasCompativeis(a,w){
 const tipo=normal(w.system.municao);
 if(!tipo)return [];
 return lista(a.items).filter(i=>i.type==='equipamento'&&i.system.categoria==='municao'&&normal(i.system.municao||i.name)===tipo&&inteiro(i.system.quantidade)&&i.system.quantidade>0);
}
export function municaoInfinita(a,item){const estado={infinita:item?.flags?.[ID]?.municaoInfinita===true};Hooks.callAll('sangueEscuro.municao',a,item,estado);return estado.infinita===true;}
function validar(a,w){
 exigirDono(a);
 if(w?.type!=='arma'||a.items.get(w.id)!==w||w.isOwner===false)throw Error('Escolha uma arma desta ficha.');
 if(a.podeAgir&&!a.podeAgir())throw Error('Este personagem não pode recarregar.');
}
function custo(a){
 const combat=game.combat;
 const participantes=lista(combat?.combatants);
 const mesmo=c=>(c?.token?.actor??c?.actor)?.uuid===a.uuid;
 if(a.type!=='character'||!combat?.started||!participantes.some(mesmo))return {};
 if(!mesmo(combat.combatant))throw Error('Aguarde o turno deste personagem para recarregar.');
 const n=a.system.turno.acoes;
 if(!inteiro(n)||n<1)throw Error('É necessária 1 Ação para recarregar.');
 return {'system.turno.acoes':n-1};
}
function plano(a,w){
 const capacidade=w.system.capacidade,antes=w.system.municaoAtual??capacidade;
 if(!inteiro(capacidade)||capacidade<1)throw Error('Esta arma não usa carregador.');
 if(!inteiro(antes)||antes>capacidade)throw Error('Confira a munição atual e a capacidade da arma.');
 if(antes===capacidade)throw Error('O carregador já está cheio.');
 const reservas=reservasCompativeis(a,w);let falta=capacidade-antes;const pilhas=[];
 for(const i of reservas){const gasto=Math.min(falta,i.system.quantidade);if(!gasto)break;pilhas.push({id:i.id,antes:i.system.quantidade,depois:i.system.quantidade-gasto});falta-=gasto;}
 const depois=capacidade-falta;
 if(depois===antes)throw Error(`Sem reserva compatível de ${w.system.municao||'munição'}. Registre um equipamento da categoria Munição e seu tipo; cada unidade corresponde a um disparo.`);
 return {id:foundry.utils.randomID(),arma:w.id,antes,depois,capacidade,pilhas};
}
function atualizacoes(a,w,p){
 if(p.arma!==w.id||!p.id||!inteiro(p.antes)||!inteiro(p.depois)||p.depois<=p.antes||p.depois>w.system.capacidade||!Array.isArray(p.pilhas)||!p.pilhas.length)throw Error('Confira a recarga pendente com o Mestre.');
 const ids=new Set();let total=0;const updates=[];
 const conferir=(i,antes,depois,campo)=>{
  const valor=campo==='municaoAtual'?(i.system[campo]??i.system.capacidade):i.system[campo];
  if(valor===depois&&i.flags?.[ID]?.recargaRecibo===p.id)return;
  if(valor!==antes)throw Error('Um item da recarga pendente foi alterado. Confira a reserva e a arma com o Mestre antes de continuar.');
  updates.push({_id:i.id,['system.'+campo]:depois,[`flags.${ID}.recargaRecibo`]:p.id});
 };
 for(const s of p.pilhas){
  if(ids.has(s.id)||s.id===w.id||!inteiro(s.antes)||!inteiro(s.depois)||s.depois>=s.antes)throw Error('Reserva pendente inválida.');
  ids.add(s.id);const i=a.items.get(s.id);
  if(!i||i.type!=='equipamento'||i.system.categoria!=='municao'||normal(i.system.municao||i.name)!==normal(w.system.municao))throw Error('A reserva da recarga pendente não está mais disponível.');
  total+=s.antes-s.depois;conferir(i,s.antes,s.depois,'quantidade');
 }
 if(total!==p.depois-p.antes)throw Error('Quantidade da recarga pendente inconsistente.');
 conferir(w,p.antes,p.depois,'municaoAtual');return updates;
}
export async function recarregarComReserva(a,item){
 return serialAtor(a,async()=>{
  validar(a,item);
  if(Hooks.call('sangueEscuro.preRecarregar',a,item)===false)return null;
  if(municaoInfinita(a,item)){ui.notifications.info('Munição infinita ativa. Esta arma não consome reserva nem precisa recarregar.');return {infinita:true};}
  let p=a.getFlag(ID,'recargaPendente');
  if(p&&p.arma!==item.id)throw Error('Conclua a recarga pendente da outra arma primeiro.');
  if(!p){p=plano(a,item);await a.update({...custo(a),[`flags.${ID}.recargaPendente`]:p});if(a.getFlag(ID,'recargaPendente')?.id!==p.id)throw Error('Não foi possível iniciar a recarga. Nenhuma reserva foi consumida.');}
  const updates=atualizacoes(a,item,p);
  const estoque=updates.filter(d=>d._id!==item.id);
  if(estoque.length)await a.updateEmbeddedDocuments('Item',estoque);
  const restante=atualizacoes(a,item,p);
  if(restante.some(d=>d._id!==item.id))throw Error('A reserva não foi descontada completamente. Retome a recarga pendente.');
  if(restante.length)await a.updateEmbeddedDocuments('Item',restante);
  if(atualizacoes(a,item,p).length)throw Error('O carregamento não foi confirmado. Retome a recarga pendente.');
  // Uma resposta perdida pode ser retomada: os recibos impedem novo débito.
  await a.update({[`flags.${ID}.recargaPendente`]:null});
  if(a.getFlag(ID,'recargaPendente'))throw Error('Finalize a recarga pendente pelo mesmo botão.');
  Hooks.callAll('sangueEscuro.recarregar',a,item);
  try{await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:a}),content:`<div class="se-flavor"><h3>Recarregar</h3><p>${esc(a.name)} carrega ${p.depois-p.antes} munições em ${esc(item.name)} (${p.depois}/${p.capacidade}), consumidas da reserva.</p></div>`});}
  catch(e){console.error('Sangue Escuro | Recarga concluída, cartão indisponível',e);ui.notifications.warn('Recarga concluída. Não foi possível publicar o cartão.');}
  return {carregadas:p.depois-p.antes,atual:p.depois};
 });
}
