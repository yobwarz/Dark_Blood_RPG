/** Retrato e token são documentos/campos distintos. Nunca sincroniza imagens de outros atores. */
const {ApplicationV2,HandlebarsApplicationMixin}=foundry.applications.api;
const abertos=new Map();
const imagemPadrao='icons/svg/mystery-man.svg';
function podeVer(ator){return !!game.user.isGM||!!ator.isOwner||!!ator.testUserPermission?.(game.user,'OBSERVER');}
function podeEditar(ator){if(!ator.isOwner&&!game.user.isGM)throw Error('Você não pode alterar as imagens deste ator.');}
function imagemValida(v){if(typeof v!=='string'||!v.trim()||v.length>1800||/[\u0000-\u001f<>"'\\]/.test(v)||v.startsWith('//')||v.split('/').includes('..')||/^[a-z][a-z0-9+.-]*:/i.test(v)&&!/^https?:\/\//i.test(v))throw Error('Escolha uma imagem do navegador de arquivos do Foundry.');return v.trim();}
export function contextoImagens(ator){
 if(!podeVer(ator))throw Error('Você não tem acesso às imagens deste ator.');
 const token=ator.isToken?ator.token:null,prototipo=ator.prototypeToken;
 return {nome:ator.name,retrato:ator.img||imagemPadrao,token:(token??prototipo)?.ring?.enabled&&(token??prototipo)?.ring?.subject?.texture?(token??prototipo).ring.subject.texture:token?.texture?.src??prototipo?.texture?.src??imagemPadrao,instancia:!!token,aleatorio:!!prototipo?.randomImg,editavel:!!ator.isOwner||!!game.user.isGM,mestre:!!game.user.isGM};
}
export async function definirImagem(ator,tipo,caminho){
 podeEditar(ator);const src=imagemValida(caminho);
 if(tipo==='retrato'){
  // Impede a sincronização automática do núcleo quando o token ainda usa a mesma imagem.
  const anterior=ator.prototypeToken?.texture?.src;
  const dados={img:src};if(!ator.isToken&&typeof anterior==='string'&&anterior)dados['prototypeToken.texture.src']=anterior;
  await ator.update(dados);if(ator.img!==src)throw Error('A alteração do retrato não foi confirmada.');
 }else if(tipo==='token'){
  const atual=ator.isToken?ator.token:null;
  if(atual){const dados={'texture.src':src};if(atual.ring?.enabled&&atual.ring?.subject?.texture)dados['ring.subject.texture']=src;await atual.update(dados);if(atual.texture.src!==src||contextoImagens(ator).token!==src)throw Error('A alteração do token não foi confirmada.');}
  else{const dados={'prototypeToken.texture.src':src,'prototypeToken.randomImg':false};if(ator.prototypeToken?.ring?.enabled&&ator.prototypeToken?.ring?.subject?.texture)dados['prototypeToken.ring.subject.texture']=src;await ator.update(dados);if(ator.prototypeToken.texture.src!==src||ator.prototypeToken.randomImg||contextoImagens(ator).token!==src)throw Error('A alteração do token padrão não foi confirmada.');}
 }else throw Error('Tipo de imagem inválido.');
}
export async function mostrarImagem(ator,tipo,compartilhar=false){
 const ctx=contextoImagens(ator);if(!['retrato','token'].includes(tipo))throw Error('Tipo de imagem inválido.');
 if(compartilhar&&!game.user.isGM)throw Error('Somente o Mestre pode mostrar a imagem a todos.');
 const src=ctx[tipo];if(!src||src.includes('*'))throw Error('Escolha uma imagem específica antes de visualizar ou compartilhar.');
 const janela=new foundry.applications.apps.ImagePopout({src,uuid:ator.uuid,window:{title:`${ator.name} — ${tipo==='retrato'?'Retrato':'Token'}`}});
 await janela.render({force:true});if(compartilhar)await janela.shareImage();return janela;
}
export class ImagensAtor extends HandlebarsApplicationMixin(ApplicationV2){
 static DEFAULT_OPTIONS={classes:['sangue-escuro','se-imagens-ator'],window:{title:'Retrato e token',resizable:true},position:{width:740,height:560},actions:{imagem:ImagensAtor.acao}};
 static PARTS={corpo:{template:'systems/sangue-escuro/templates/config/imagens-ator.hbs'}};
 constructor(ator,options={}){super(options);this.ator=ator;}
 async _prepareContext(){return contextoImagens(this.ator);}
 static async acao(event,alvo){alvo.disabled=true;try{
  const {tipo,op}=alvo.dataset;
  if(op==='ver'||op==='todos')await mostrarImagem(this.ator,tipo,op==='todos');
  else if(op==='escolher'){
   podeEditar(this.ator);const ctx=contextoImagens(this.ator),FP=foundry.applications.apps.FilePicker.implementation;
   await new FP({type:'image',current:ctx[tipo],callback:async path=>{try{await definirImagem(this.ator,tipo,path);await this.render(false);}catch(e){ui.notifications.warn(e.message);}}}).browse();
  }else if(op==='usarRetrato'){
   podeEditar(this.ator);if(await foundry.applications.api.DialogV2.confirm({window:{title:'Usar retrato no token'},content:'<p>Usar explicitamente a imagem atual do retrato neste token? Para tokens padrão, isso também desliga a escolha aleatória de imagem.</p>'})){await definirImagem(this.ator,'token',this.ator.img);await this.render(false);}
  }else if(op==='configurar'){
   podeEditar(this.ator);const token=this.ator.isToken?this.ator.token:null;
   if(token)await token.sheet.render({force:true});else await new CONFIG.Token.prototypeSheetClass({prototype:this.ator.prototypeToken}).render({force:true});
  }else throw Error('Ação de imagem inválida.');
 }catch(e){ui.notifications.warn(e.message);}finally{if(alvo.isConnected)alvo.disabled=false;}}
 async close(options){if(abertos.get(this.ator.uuid)===this)abertos.delete(this.ator.uuid);return super.close(options);}
}
export async function abrirImagensAtor(ator){if(!podeVer(ator))throw Error('Você não tem acesso às imagens deste ator.');let app=abertos.get(ator.uuid);if(!app){app=new ImagensAtor(ator);abertos.set(ator.uuid,app);}return app.render(true);}
export function registrarImagensAtor(){for(const evento of ['updateActor','updateToken'])Hooks.on(evento,doc=>{for(const app of abertos.values())if(app.rendered&&(doc.uuid===app.ator.uuid||doc.uuid===app.ator.token?.uuid))void app.render(false).catch(e=>ui.notifications.warn(e.message));});}
