import {avaliarAlcance} from './alcance.mjs';
const ID='sangue-escuro';
const lista=c=>c?.contents??Array.from(c?.values?.()??c??[]);
function opcao(k){try{return game.settings.get(ID,k);}catch{return undefined;}}
export function interacoesAtivas(tipo=null){return opcao('interacoesAtivas')===true&&(!tipo||opcao(tipo==='portas'?'interacoesPortas':tipo==='saques'?'interacoesSaques':'')===true);}
export function avaliarAlcanceSaques(origem,destino,alcance,{medida='saques'}={}){
 if(!interacoesAtivas('saques'))return null;
 return avaliarAlcance(origem,destino,{alcance,medida,unidade:'quadrados',elevacao:opcao('interacoesElevacao')===true});
}
function dono(t,user){return !!user.isGM||!!t.actor&&(t.actor.testUserPermission?.(user,3)??t.actor.isOwner);}
export function tokenDeInteracao({usuario=game.user,cena=globalThis.canvas?.scene,controlados=globalThis.canvas?.tokens?.controlled??[]}={}){
 if(!cena)return {permitido:false,motivo:'sem-cena'};
 const rows=lista(controlados).map(t=>t.document??t);
 if(rows.length>1)return {permitido:false,motivo:'varios-tokens'};
 if(rows.length===1){const t=rows[0];if((t.parent?.uuid??t.parent?.id)!==(cena.uuid??cena.id))return {permitido:false,motivo:'cenas-diferentes'};if(!dono(t,usuario)||t.hidden&&!usuario.isGM)return {permitido:false,motivo:'sem-controle'};return {permitido:true,token:t};}
 const character=typeof usuario.character==='string'?usuario.character:usuario.character?.id;
 const owned=lista(cena.tokens).filter(t=>character&&(t.actorId===character||t.actor?.id===character)&&!t.hidden&&dono(t,usuario));
 if(owned.length!==1)return {permitido:false,motivo:owned.length>1?'varios-tokens':'sem-token'};
 return {permitido:true,token:owned[0]};
}
export function avaliarPorta(porta,opcoes={}){
 if(!interacoesAtivas('portas'))return {permitido:true,motivo:'desligado'};
 const usuario=opcoes.usuario??game.user;if(usuario.isGM&&opcao('interacoesPortasMestre')!==true)return {permitido:true,motivo:'mestre'};
 const selected=tokenDeInteracao({...opcoes,usuario});if(!selected.permitido)return selected;
 const doc=porta?.document??porta,override=doc?.flags?.[ID]?.alcanceInteracao;
 const alcance=Number.isFinite(Number(override))&&Number(override)>0?Number(override):opcao('interacoesDistanciaPortas');
 return avaliarAlcance(selected.token,doc,{alcance,unidade:'cena',medida:'bordas',elevacao:opcao('interacoesElevacao')===true});
}
export function registrarInteracoes(){
 const defs=[
 ['interacoesAtivas','Interações de Cenário: Ativar ou Desativar','Habilita os controles opcionais deste mundo. Recarregue os clientes após mudar a ativação. Não altera custos de Ações, Reações ou recursos.',Boolean,false],
 ['interacoesPortas','Interações: verificar proximidade de portas','Aplica a distância antes do clique nativo de abrir ou fechar. Permissões, trancas e sons continuam sob os controles existentes.',Boolean,true],
 ['interacoesSaques','Interações: integrar Saques e Mercantes','Usa a medição compartilhada nas operações do Saques, mantendo seus alcances salvos em quadrados. Mercantes remotos continuam disponíveis.',Boolean,true],
 ['interacoesDistanciaPortas','Interações: distância para portas','Unidades da cena, entre a borda do token e o segmento da porta. Não representa distância de percurso ou alcance de arma.',Number,1.5],
 ['interacoesElevacao','Interações: considerar elevação','Inclui a diferença de altura. A elevação da porta pode ser ajustada na configuração dela; sem indicação, vale zero.',Boolean,false],
 ['interacoesPortasMestre','Interações: verificar portas também para o Mestre','Exige um token válido para testar portas como Mestre. Operações administrativas de Saques mantêm suas permissões atuais.',Boolean,false]
 ];
 for(const [key,name,hint,type,value]of defs)game.settings.register(ID,key,{name,hint,type,default:value,scope:'world',config:true,requiresReload:['interacoesAtivas','interacoesPortas'].includes(key),...(type===Number?{range:{min:0,max:100,step:0.5}}:{})});
}
export async function iniciarInteracoes(){if(!interacoesAtivas('portas'))return false;const {instalarPortas}=await import('./interacoes-portas.mjs');return instalarPortas();}
