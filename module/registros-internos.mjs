const ID='sangue-escuro',ROOT='Sangue Escuro — Dados dos módulos';
const all=c=>Array.from(c?.values?.()??c?.contents??c??[]);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nomes={'sangue-escuro-autoxmacros':'AutoXMacros','sangue-escuro-progresso':'Barras e Relógios','sangue-escuro-criador-sobrevivente':'Criador de Sobrevivente','escolha-seu-sobrevivente':'Escolha seu Sobrevivente','sangue-escuro-ruido':'Ruído Dinâmico','sangue-escuro-saques-mercantes':'Saques e Mercantes','sangue-escuro-investigacoes':'Pistas e Investigações','sangue-escuro-criptografia':'Criptografia Digital','sangue-escuro-logistica':'Logística','sangue-escuro-fatal-frame':'Fatal Frame','sangue-escuro-fatal-frame-remake':'Fatal Frame: Remake','sangue-escuro-callisto-protocol':'The Callisto Protocol'};
const registrados=new Map(),autorizados=new Set();let fila=Promise.resolve();
const moduloValido=id=>typeof id==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);
const conhecido=id=>id.startsWith('sangue-escuro-')||id==='escolha-seu-sobrevivente'||registrados.has(id);
const titulo=id=>(registrados.get(id)?.nome??nomes[id]??game.modules?.get(id)?.title?.replace(/^Sangue Escuro(?: RPG)?\s*[:—-]?\s*/i,'').replace(/\s*\(Expansão\)\s*/i,'').trim()??id)||id;
const gm=()=>game.user?.isGM&&(!game.users.activeGM||game.users.activeGM.id===game.user.id);
const pai=d=>typeof d?.folder==='string'?d.folder:d?.folder?.id??null;
function registro(j){
 if(!j||j.pack)return null;
 const tag=j.flags?.[ID]?.registroInterno;
 if(moduloValido(tag?.modulo))return {modulo:tag.modulo,nome:titulo(tag.modulo)};
 for(const [id,f]of Object.entries(j.flags??{})){
  if(!conhecido(id)||!f||typeof f!=='object')continue;
  const interno=f.database===true||typeof f.viewFor==='string'&&!!f.viewFor||f.pedidos===true||id==='sangue-escuro-logistica'&&['mestre','individual'].includes(f.historico?.tipo);
  if(interno||registrados.get(id)?.identificar?.(j))return {modulo:id,nome:titulo(id)};
 }
 for(const [id,r]of registrados)if(r.identificar?.(j))return {modulo:id,nome:titulo(id)};
 return null;
}
export const identificarRegistro=registro;
export function registrarRegistrosInternos(id,def={}){
 if(!moduloValido(id)||def.identificar!==undefined&&typeof def.identificar!=='function')throw Error('Registro de arquivos internos inválido.');
 registrados.set(id,{nome:String(def.nome??nomes[id]??id),identificar:def.identificar});
 if(game.ready)void organizarRegistros().catch(e=>console.error(ID,e));
}
export function protegerRegistro(doc){
 const j=doc?.documentName==='JournalEntryPage'?doc.parent:doc;
 if(!registro(j)||autorizados.has(j.uuid))return;
 ui.notifications.warn('Registro essencial de '+registro(j).nome+'. Use o painel do módulo. Para manutenção, abra Configurar Sistema → Registros internos.');return false;
}
export function protegerPasta(folder){
 if(folder.type!=='JournalEntry')return;
 const ids=new Set([folder.id]);let changed=true;
 while(changed){changed=false;for(const f of all(game.folders))if(f.type==='JournalEntry'&&ids.has(pai(f))&&!ids.has(f.id)){ids.add(f.id);changed=true;}}
 if(folder.flags?.[ID]?.pastaRegistros||all(game.journal).some(j=>ids.has(pai(j))&&registro(j))){ui.notifications.warn('Esta pasta organiza registros essenciais dos módulos e não pode ser excluída pela lista de Diários.');return false;}
}
async function pasta(key,name,parent=null){
 let f=all(game.folders).find(f=>f.type==='JournalEntry'&&pai(f)===parent&&f.flags?.[ID]?.pastaRegistros===key);
 if(!f)f=await Folder.create({name,type:'JournalEntry',folder:parent,sorting:'a',color:'#343b41',flags:{[ID]:{pastaRegistros:key}}});return f;
}
export function organizarRegistros(only=null){
 if(!gm())return Promise.resolve(0);
 const job=fila.catch(()=>{}).then(async()=>{
  if(!gm())return 0;const docs=(only?[only]:all(game.journal)).filter(j=>!!registro(j));if(!docs.length)return 0;
  const root=await pasta('raiz',ROOT);let count=0;
  for(const j of docs){if(!gm()||!game.journal.get(j.id))continue;const info=registro(j);if(!info)continue;const child=await pasta(info.modulo,info.nome,root.id);
   const changes={};if(pai(j)!==child.id)changes.folder=child.id;
   if(j.flags?.[ID]?.registroInterno?.modulo!==info.modulo)changes[`flags.${ID}.registroInterno`]={modulo:info.modulo};
   if(Object.keys(changes).length){await j.update(changes,{seOrganizarRegistros:true});count++;}
  }
  return count;
 });fila=job;return job;
}
export async function excluirRegistroManutencao(id,phrase,backup){
 if(!gm())throw Error('Esta manutenção exige o Mestre ativo.');
 const j=game.journal.get(id),info=registro(j);if(!info)throw Error('Registro interno não encontrado.');
 if(game.modules?.get(info.modulo)?.active)throw Error('Desative o módulo correspondente antes de excluir seu registro.');
 if(!backup||phrase!=='EXCLUIR '+j.name)throw Error('Confirme o backup e digite a frase completa.');
 autorizados.add(j.uuid);try{return await j.delete();}finally{autorizados.delete(j.uuid);}
}
async function exportar(id){
 if(!gm())throw Error('Use o Mestre ativo.');const j=game.journal.get(id);if(!registro(j))throw Error('Registro indisponível.');return j.exportToJSON();
}
export async function abrirManutencao(){
 if(!gm())return ui.notifications.warn('Use o Mestre ativo para a manutenção.');
 const docs=all(game.journal).filter(j=>registro(j)).sort((a,b)=>a.name.localeCompare(b.name));
 const pick=b=>b.form.elements.registro.value;
 const safe=fn=>async(...a)=>{try{return await fn(...a);}catch(e){ui.notifications.warn(e.message);return null;}};
 return foundry.applications.api.DialogV2.wait({window:{title:'Registros internos — organização e manutenção'},position:{width:660},content:`<p>Estes Diários guardam dados dos módulos. As permissões e o conteúdo permanecem sob controle de cada módulo; organizar só altera a pasta.</p><label>Registro<select name="registro">${docs.map(j=>`<option value="${j.id}">${esc(registro(j).nome)} · ${esc(j.name)}</option>`).join('')}</select></label><p>Baixe um backup antes de qualquer exclusão. Apagar o registro pode interromper o módulo, exigir restauração e perder históricos. Desativar e reinstalar um módulo não restaura os dados do mundo.</p>`,rejectClose:false,buttons:[{action:'organizar',label:'Organizar pastas',callback:safe(async()=>{await organizarRegistros();ui.notifications.info('Registros organizados.');})},{action:'exportar',label:'Baixar registro selecionado',callback:safe((e,b)=>exportar(pick(b)))},{action:'excluir',label:'Exclusão de manutenção',callback:safe(async(e,b)=>{
  const id=pick(b),j=game.journal.get(id),info=registro(j);if(!info)throw Error('Selecione um registro.');if(game.modules.get(info.modulo)?.active)throw Error('Desative '+info.nome+' antes de excluir seu registro.');
  const d=await foundry.applications.api.DialogV2.prompt({window:{title:'Excluir registro interno'},content:`<p>Esta ação apaga dados de <strong>${esc(j.name)}</strong>. Ela não reinicializa vínculos e não substitui a recuperação pelo backup.</p><label><input type="checkbox" name="backup"> Tenho um backup e compreendo a perda destes registros.</label><label>Digite EXCLUIR ${esc(j.name)}<input name="phrase" autocomplete="off"></label>`,rejectClose:false,ok:{label:'Excluir registro',callback:(e,b)=>({phrase:b.form.elements.phrase.value,backup:b.form.elements.backup.checked})}});
  if(d)return excluirRegistroManutencao(id,d.phrase,d.backup);
 })},{action:'fechar',label:'Fechar',callback:()=>null}]});
}
export function instalarRegistrosInternos(){
 class Menu extends foundry.applications.api.ApplicationV2{async render(){return abrirManutencao();}}
 game.settings.registerMenu(ID,'registrosInternos',{name:'Registros internos dos módulos',label:'Organizar e manter registros',hint:'Pastas, backup e manutenção dos Diários essenciais.',icon:'fas fa-folder-closed',type:Menu,restricted:true});
 Hooks.on('preDeleteJournalEntry',protegerRegistro);Hooks.on('preDeleteJournalEntryPage',protegerRegistro);Hooks.on('preDeleteFolder',protegerPasta);
 const run=j=>{void organizarRegistros(j).catch(e=>{console.error('Sangue Escuro | Registros internos',e);ui.notifications.warn('Não foi possível organizar os registros internos. O conteúdo foi preservado.');});};
 Hooks.on('createJournalEntry',j=>{if(registro(j))run(j);});
 Hooks.on('updateJournalEntry',(j,d,o)=>{if(!o?.seOrganizarRegistros&&!j.flags?.[ID]?.registroInterno&&registro(j))run(j);});
 Hooks.once('ready',()=>run());Hooks.on('updateUser',()=>run());
}
