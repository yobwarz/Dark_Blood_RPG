// Combat events may overlap. Serialize each combat and identify its run, not
// only round/turn: restarting the same Combat must start a new set of turns.
const filas=new Map(),ultimos=new Map();
const ativo=()=>game.user?.isGM&&game.users.activeGM?.id===game.user.id;
export const sessaoCombate=c=>c?.flags?.['sangue-escuro']?.combateSessao??null;
export function sincronizarTurno(combate,{encerrar=false,removido=false}={}){
 if(!ativo()||!combate)return Promise.resolve();
 const anterior=filas.get(combate.id)??Promise.resolve();const p=anterior.catch(()=>{}).then(async()=>{
  if(!ativo())return;
  if(encerrar||!combate.started){for(const [uuid,chave]of ultimos)if(chave.startsWith(combate.id+':'))ultimos.delete(uuid);if(!removido&&sessaoCombate(combate))await combate.update({'flags.sangue-escuro.combateSessao':null});return;}
  let sessao=sessaoCombate(combate);if(!sessao){sessao=foundry.utils.randomID();await combate.update({'flags.sangue-escuro.combateSessao':sessao});if(sessaoCombate(combate)!==sessao)throw Error('Não foi possível registrar o início do combate. Confira antes de gastar Ações.');}
  const combatente=combate.combatants?.get(combate.combatant?.id)??combate.combatant;const ator= combatente?.token?.actor??combatente?.actor;if(!ator?.iniciarTurno)return;
  const chave=`${combate.id}:${sessao}:${combate.round}:${combate.turn}:${ator.uuid}`;
  if(ultimos.get(ator.uuid)===chave)return;ultimos.set(ator.uuid,chave);
  try{await ator.iniciarTurno();}catch(error){ui.notifications.error?.('Sangue Escuro: início do turno interrompido. Confira a ficha antes de prosseguir.');throw error;}
 });filas.set(combate.id,p);return p.finally(()=>{if(filas.get(combate.id)===p)filas.delete(combate.id);});
}
export function registrarTurnosCombate(){
 const executar=(c,options)=>{const p=sincronizarTurno(c,options);p.catch(e=>console.error('Sangue Escuro | Início de turno',e));return p;};
 Hooks.on('combatStart',c=>executar(c));
 Hooks.on('combatTurnChange',c=>executar(c));
 Hooks.on('updateCombat',(c,d)=>{if(['round','turn','started','combatantId'].some(k=>Object.hasOwn(d,k)))return executar(c,{encerrar:!c.started});});
 Hooks.on('deleteCombat',c=>executar(c,{encerrar:true,removido:true}));
}
