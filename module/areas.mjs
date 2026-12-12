const lista=c=>c?.contents??Array.from(c?.values?.()??[]);
export function unidadesPorMetro(scene){
 const u=String(scene.grid.units??'').trim().toLowerCase();
 if(['m','metro','metros','meter','meters','metre','metres'].includes(u))return 1;
 if(['ft','feet','foot','pés','pes'].includes(u))return 1/0.3048;
 throw Error('Configure a unidade da grade em metros (m) ou pés (ft) para conferir o alcance.');
}
export function tokenDaOrigem(actor){
 const tokens=lista(canvas.tokens?.placeables).filter(t=>t.actor?.uuid===actor.uuid&&(!t.document.hidden||game.user.isGM));
 const selected=tokens.filter(t=>t.controlled);
 if(selected.length===1)return selected[0];
 if(tokens.length===1)return tokens[0];
 throw Error('Selecione um único token desta ficha na cena para escolher a área.');
}
export function distanciaEmMetros(scene,origem,ponto){
 const measured=canvas.grid.measurePath([origem,ponto]).distance;
 return measured/unidadesPorMetro(scene);
}
let escolhendo=false;
export async function selecionarArea({ator,alcance,raio,nome='Área'}={}){
 if(!ator?.isOwner||!canvas?.ready||!canvas.scene)throw Error('Abra uma cena e controle o personagem para escolher a área.');
 if(!Number.isFinite(alcance)||alcance<=0||!Number.isFinite(raio)||raio<=0)throw Error('Alcance ou raio inválido.');
 if(escolhendo)throw Error('Conclua ou cancele a seleção de área anterior.');
 const scene=canvas.scene,origin=tokenDaOrigem(ator),factor=unidadesPorMetro(scene);
 const Doc=getDocumentClass('MeasuredTemplate'),Shape=CONFIG.MeasuredTemplate.objectClass;
 if(Doc.canUserCreate&&!Doc.canUserCreate(game.user))throw Error('O Mestre precisa permitir a criação de modelos de medida para este usuário.');
 const build=(x,y,distance,color)=>new Shape(new Doc({t:'circle',user:game.user.id,x,y,distance,borderColor:color,fillColor:color,direction:0},{parent:scene}));
 const range=build(origin.center.x,origin.center.y,alcance*factor,'#9aa6b8');
 const area=build(origin.center.x,origin.center.y,raio*factor,'#b89a5b');
 const previous=canvas.activeLayer,view=canvas.app.canvas??canvas.app.view;
 let move,click,key,context,result,teardown;
 escolhendo=true;
 try{
  await range.draw();await area.draw();range.alpha=.25;area.alpha=.7;
  canvas.templates.activate();canvas.templates.preview.addChild(range);canvas.templates.preview.addChild(area);
  ui.notifications.info(`${nome}: clique no ponto de impacto. Círculo externo: alcance; interno: área. Esc ou botão direito cancela sem gastar recursos.`);
  result=await new Promise((resolve,reject)=>{
   const cancel=()=>resolve(null);
   teardown=Hooks.on('canvasTearDown',cancel);
   const point=e=>e.getLocalPosition(canvas.stage);
   const valid=p=>canvas.scene?.id===scene.id&&distanciaEmMetros(scene,origin.center,p)<=alcance+1e-6;
   move=e=>{try{const p=point(e);area.document.updateSource({x:p.x,y:p.y,borderColor:valid(p)?'#b89a5b':'#c94040'});area.refresh();}catch(err){reject(err);}};
   click=e=>{if(e.button!==0)return;try{const p=point(e);e.stopPropagation?.();if(!valid(p)){ui.notifications.warn('Ponto fora do alcance. Escolha outro ponto ou pressione Esc.');return;}resolve({scene:scene.id,origem:ator.uuid,alcance,raio,data:{t:'circle',user:game.user.id,x:p.x,y:p.y,distance:raio*factor,direction:0,borderColor:'#b89a5b',fillColor:'#b89a5b'}});}catch(err){reject(err);}};
   key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel();}};
   context=e=>{e.preventDefault();e.stopPropagation();cancel();};
   canvas.stage.on('pointermove',move);canvas.stage.on('pointerdown',click);
   document.addEventListener('keydown',key,true);view.addEventListener('contextmenu',context,true);
  });
 }finally{
  if(move)canvas.stage.off('pointermove',move);if(click)canvas.stage.off('pointerdown',click);
  if(key)document.removeEventListener('keydown',key,true);if(context)view.removeEventListener('contextmenu',context,true);
  if(teardown!==undefined)Hooks.off('canvasTearDown',teardown);
  try{range.destroy();area.destroy();if(previous&&canvas.ready&&canvas.scene?.id===scene.id&&!previous.destroyed)previous.activate();}finally{escolhendo=false;}
 }
 return result;
}
export async function criarArea(selecao,operacao){
 const scene=game.scenes.get(selecao.scene);
 if(!scene||!operacao)throw Error('A cena da área não está disponível.');
 const found=lista(scene.templates).find(t=>t.flags?.['sangue-escuro']?.operacaoArea===operacao);
 if(found)return found;
 const [template]=await scene.createEmbeddedDocuments('MeasuredTemplate',[{...selecao.data,flags:{'sangue-escuro':{operacaoArea:operacao,ator:selecao.origem}}}]);
 return template;
}
