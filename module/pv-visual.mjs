/** Apresentação local dos PVs. Nunca modifica documentos, regras ou valores de recursos. */
const ID = 'sangue-escuro';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function modoPV(actor, user = globalThis.game?.user) {
  if (user?.isGM || actor?.type !== 'character') return 'normal';
  try { const m = game.settings.get(ID, 'pvVisual'); return ['narrativo','oculto'].includes(m) ? m : 'normal'; }
  catch { return 'normal'; }
}
export function apresentarPV(actor, {user = globalThis.game?.user, pv = actor?.system?.pv} = {}) {
  const modo = modoPV(actor, user);
  if (modo === 'oculto') return {modo, numerico:false, texto:'', estado:null};
  const value = Number(pv?.value) || 0, max = Number(pv?.max) || 0;
  if (modo === 'normal') return {modo, numerico:true, texto:`${value}/${max}`, value, max};
  const ratio = max > 0 ? value / max : 0;
  const estado = ratio > .75 ? 'Estável' : ratio > .5 ? 'Ferido' : ratio > .25 ? 'Grave' : 'Quase Morto';
  return {modo, numerico:false, texto:estado, estado};
}
/** Marcação de totais em chat: guarda o resultado histórico, renderizado por destinatário. */
export function htmlPV(actor, {pv = actor?.system?.pv, chat = false} = {}) {
  const view = apresentarPV(actor, {pv});
  const label = view.texto ? `PV: ${esc(view.texto)}` : '';
  if (!chat) return label;
  return `<span class="se-pv-chat" data-pv-type="${esc(actor?.type)}" data-pv-value="${Number(pv?.value)||0}" data-pv-max="${Number(pv?.max)||0}">${label}</span>`;
}
export function renderizarPVChat(_message, html) {
  const root = html?.[0] ?? html;
  for (const el of root?.querySelectorAll?.('.se-pv-chat') ?? []) {
    const actor = {type:el.dataset.pvType, system:{pv:{value:Number(el.dataset.pvValue),max:Number(el.dataset.pvMax)}}};
    const view = apresentarPV(actor);
    el.textContent = view.texto ? `PV: ${view.texto}` : '';
    for (const k of ['pvType','pvValue','pvMax']) delete el.dataset[k];
    el.hidden = !view.texto;
  }
}
const pvAttribute = attr => /^((system\.)?pv)(\.value)?$/.test(attr ?? '');
export function ocultarBarraPV(token, number) {
  return modoPV(token?.actor) !== 'normal' && pvAttribute(token?.document?.[`bar${number + 1}`]?.attribute);
}
export function renderizarTokenPV(app, html) {
  const token = app.object, actor = token?.actor ?? token?.document?.actor;
  if (modoPV(actor) === 'normal') return;
  const root = html?.[0] ?? html;
  for (const n of [1,2]) if (pvAttribute(token?.document?.[`bar${n}`]?.attribute ?? token?.[`bar${n}`]?.attribute)) {
    const input = root?.querySelector?.(`input[name="bar${n}"]`);
    (input?.closest('.attribute') ?? input)?.remove();
  }
  const view = apresentarPV(actor);
  if (view.texto && root?.querySelector && !root.querySelector('.se-token-saude')) {
    const badge = document.createElement('div');badge.className='se-token-saude';badge.textContent=view.texto;
    (root.querySelector('.col.middle') ?? root).append(badge);
  }
}
function atualizar() {
  const apps = new Set(Object.values(globalThis.ui?.windows ?? {}));
  const actors = [...(game.actors?.contents ?? []),...(globalThis.canvas?.tokens?.placeables ?? []).map(t=>t.actor)];
  for (const a of actors) for (const app of Object.values(a?.apps ?? {})) apps.add(app);
  for (const app of apps) if (app.rendered) app.render(false);
  for (const token of globalThis.canvas?.tokens?.placeables ?? []) token.drawBars?.();
  globalThis.canvas?.tokens?.hud?.render?.(false);
  globalThis.ui?.chat?.render?.(true);
  Hooks.callAll('sangueEscuro.pvVisual');
}
export function registrarPVVisual() {
  game.settings.register(ID,'pvVisual',{
    name:'Pontos de Vida: apresentação aos jogadores',
    hint:'Apenas visual. O Mestre mantém os números e a edição; dano, cura, ferimentos e morte seguem as regras atuais. Recarregue os clientes após mudar. Dados dos personagens continuam acessíveis a seus proprietários.',
    scope:'world',config:true,type:String,default:'normal',requiresReload:true,
    choices:{normal:'Padrão — PVs numéricos',narrativo:'Narrativo — situação do personagem',oculto:'Oculto — sem indicador de PV'},onChange:atualizar
  });
  Hooks.on('renderChatMessageHTML',renderizarPVChat);
  Hooks.on('renderTokenHUD',renderizarTokenPV);
  Hooks.once('ready',()=>{
    const proto = globalThis.CONFIG?.Token?.objectClass?.prototype ?? globalThis.foundry?.canvas?.placeables?.Token?.prototype;
    if (!proto?._drawBar || proto._drawBar.sePVVisual) return;
    const original = proto._drawBar;
    function drawPV(number, bar, data) {
      if (ocultarBarraPV(this, number)) {bar.clear();return false;}
      return original.call(this, number, bar, data);
    }
    drawPV.sePVVisual=true;proto._drawBar=drawPV;
    atualizar();
  });
}
