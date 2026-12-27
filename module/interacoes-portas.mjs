import {avaliarPorta,interacoesAtivas} from './interacoes.mjs';
let instalado=false;
const marca=Symbol.for('sangue-escuro.interacoes.portas');
export function antesDaPorta(contexto,args){
 const evento=args[0],botao=evento?.button??evento?.data?.button??0;if(botao!==0||!interacoesAtivas('portas'))return true;
 const r=avaliarPorta(contexto.wall?.document??contexto.wall);if(r.permitido)return true;
 const mensagens={'fora-do-alcance':'Aproxime o personagem da porta antes de interagir.','sem-token':'Selecione um token do seu personagem nesta cena.','varios-tokens':'Selecione um único token para interagir.','sem-controle':'Você não controla o token escolhido.','cenas-diferentes':'O personagem e a porta precisam estar na mesma cena.'};
 ui.notifications.warn(mensagens[r.motivo]??'Não foi possível conferir o alcance desta porta. Confira a cena e sua escala.');evento?.stopPropagation?.();return false;
}
export function camposPorta(app,html){
 if(!interacoesAtivas('portas')||!game.user.isGM)return;
 const doc=app.document??app.object;if(!doc||!doc.door)return;
 const root=html?.nodeType?html:html?.[0]??html;if(!root?.querySelector||root.querySelector('[data-se-alcance-porta]'))return;
 const form=root.matches?.('form')?root:root.querySelector('form')??root,container=document.createElement('fieldset');container.dataset.seAlcancePorta='true';
 const legend=document.createElement('legend');legend.textContent='Sangue Escuro — Interação';container.append(legend);
 for(const [key,label,hint]of [['alcanceInteracao','Alcance da porta','Unidades da cena. Zero usa o alcance padrão deste mundo.'],['elevacaoInteracao','Elevação da interação','Altura nas unidades da cena; usada somente quando a verificação de elevação estiver ativa.']]){
  const group=document.createElement('div');group.className='form-group';const text=document.createElement('label');text.textContent=label;const input=document.createElement('input');input.type='number';input.step='any';if(key==='alcanceInteracao')input.min='0';input.name='flags.sangue-escuro.'+key;const value=doc.flags?.['sangue-escuro']?.[key];input.value=value!==null&&value!==''&&Number.isFinite(Number(value))?String(Number(value)):'0';input.id='se-porta-'+doc.id+'-'+key;text.htmlFor=input.id;const help=document.createElement('p');help.className='hint';help.textContent=hint;group.append(text,input,help);container.append(group);
 }
 const body=form.querySelector('.sheet-body')??form,footer=body.querySelector('footer.sheet-footer,footer.form-footer,.form-footer');if(footer?.parentNode===body)body.insertBefore(container,footer);else body.append(container);
}
export function instalarPortas(){
 if(instalado||!interacoesAtivas('portas'))return instalado;
 if(game.modules.get('arms-reach')?.active){if(game.user.isGM)ui.notifications.info('Arms Reach está ativo: as portas continuam sob esse módulo. O controle de portas do Sangue Escuro não foi adicionado.');return false;}
 const paths=['CONFIG.Canvas.doorControlClass','DoorControl','foundry.canvas.containers.DoorControl'];let alvo;
 for(const path of paths){const C=path.split('.').reduce((o,k)=>o?.[k],globalThis);const metodo=['_onMouseDown','_onClickLeft'].find(k=>typeof C?.prototype?.[k]==='function');if(metodo){alvo={C,path,metodo};break;}}
 if(!alvo){if(game.user.isGM)ui.notifications.warn('Controle de portas indisponível nesta versão do Foundry. Os demais controles permanecem disponíveis.');return false;}
 const {C,path,metodo}=alvo;
 if(globalThis.libWrapper?.register&&game.modules.get('lib-wrapper')?.active)libWrapper.register('sangue-escuro',`${path}.prototype.${metodo}`,function(wrapped,...args){if(!antesDaPorta(this,args))return false;return wrapped(...args);},'MIXED');
 else{const original=C.prototype[metodo];if(original[marca]){instalado=true;return true;}const wrapper=function(...args){if(!antesDaPorta(this,args))return false;return original.apply(this,args);};Object.defineProperty(wrapper,marca,{value:true});C.prototype[metodo]=wrapper;}
 Hooks.on('renderWallConfig',camposPorta);instalado=true;return true;
}
