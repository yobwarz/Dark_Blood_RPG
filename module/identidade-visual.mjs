const SIMBOLO = "systems/sangue-escuro/assets/simbolos/risco-biologico.png";

// Apenas a arte: o Foundry continua controlando estado, legenda e visibilidade.
export function aplicarSimboloPausa(app, html) {
  const raiz = (html?.querySelector ? html : html?.[0]) ?? app?.element;
  const imagem = raiz?.querySelector("img");
  if (!imagem) return;
  imagem.setAttribute("src", SIMBOLO);
  imagem.classList.add("se-simbolo-pausa");
}

export function registrarIdentidadeVisual() {
  // Foundry 13: GamePause é uma ApplicationV2, não a antiga Pause.
  Hooks.on("renderGamePause", aplicarSimboloPausa);
  // Também cobre o painel caso já tenha sido renderizado durante o início.
  Hooks.once("ready", () => aplicarSimboloPausa(globalThis.ui?.pause));
}
