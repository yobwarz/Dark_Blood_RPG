/** Medidas geométricas sem alterar documentos, recursos ou permissões. */
const numero=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
const documento=v=>v?.document??v;
const modos=new Set(['bordas','centros','saques']);
const unidades=new Set(['cena','quadrados']);
function cena(d){const s=d?.parent??d?.scene;return s&&(s.documentName==='Scene'||s.grid)&&s.id?s:null;}
function forma(d,s){
 const tamanho=Number(s.grid?.size);if(!(tamanho>0))return null;
 if(d.documentName==='Wall'){
  if(!Array.isArray(d.c)||d.c.length!==4||!d.c.every(numero))return null;
  return {segmento:d.c.map(Number),x:(Number(d.c[0])+Number(d.c[2]))/2,y:(Number(d.c[1])+Number(d.c[3]))/2,w:0,h:0};
 }
 if(!['Token','Tile','Point'].includes(d.documentName)||!numero(d.x)||!numero(d.y))return null;
 const fator=d.documentName==='Token'?tamanho:1,w=d.documentName==='Point'?0:Number(d.width)*fator,h=d.documentName==='Point'?0:Number(d.height)*fator;
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<0||h<0)return null;
 return {x:Number(d.x)+w/2,y:Number(d.y)+h/2,w,h};
}
function pontoSegmento(x,y,[ax,ay,bx,by]){const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/l)):0;return Math.hypot(x-ax-t*dx,y-ay-t*dy);}
function segmentos(a,b){
 const cruz=(ax,ay,bx,by,cx,cy)=>(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
 if(cruz(...a,b[0],b[1])*cruz(...a,b[2],b[3])<0&&cruz(...b,a[0],a[1])*cruz(...b,a[2],a[3])<0)return 0;
 return Math.min(pontoSegmento(a[0],a[1],b),pontoSegmento(a[2],a[3],b),pontoSegmento(b[0],b[1],a),pontoSegmento(b[2],b[3],a));
}
function segmentoRetangulo(segmento,r){
 if(r.segmento)return segmentos(segmento,r.segmento);
 const l=r.x-r.w/2,t=r.y-r.h/2,d=r.x+r.w/2,b=r.y+r.h/2;
 if(segmento[0]>=l&&segmento[0]<=d&&segmento[1]>=t&&segmento[1]<=b||segmento[2]>=l&&segmento[2]<=d&&segmento[3]>=t&&segmento[3]<=b)return 0;
 return Math.min(...[[l,t,d,t],[d,t,d,b],[d,b,l,b],[l,b,l,t]].map(e=>segmentos(segmento,e)));
}
function altura(d){const v=d.documentName==='Wall'?d.flags?.['sangue-escuro']?.elevacaoInteracao:d.elevation;return numero(v)?Number(v):0;}
export function detalheDistancia(origem,destino,{unidade='cena',medida='bordas',elevacao=false}={}){
 const a=documento(origem),b=documento(destino),sa=cena(a),sb=cena(b);
 if(!unidades.has(unidade)||!modos.has(medida))return {valida:false,motivo:'opcoes-invalidas'};
 if(!sa||!sb)return {valida:false,motivo:'sem-cena'};
 if((sa.uuid??sa.id)!==(sb.uuid??sb.id))return {valida:false,motivo:'cenas-diferentes'};
 const size=Number(sa.grid?.size),scale=Number(sa.grid?.distance);
 if(!(size>0)||unidade==='cena'&&!(scale>0))return {valida:false,motivo:'escala-invalida'};
 const fa=forma(a,sa),fb=forma(b,sb);if(!fa||!fb)return {valida:false,motivo:'geometria-invalida'};
 let pixels;
 if(medida==='centros')pixels=Math.hypot(fa.x-fb.x,fa.y-fb.y);
 else if(fa.segmento||fb.segmento){if(medida==='saques')return {valida:false,motivo:'geometria-invalida'};pixels=fa.segmento?segmentoRetangulo(fa.segmento,fb):segmentoRetangulo(fb.segmento,fa);}
 else{
  // O saque legado desconta apenas o espaço que excede um quadrado por objeto.
  const ajuste=medida==='saques'?2*size:0;
  pixels=Math.hypot(Math.max(0,Math.abs(fa.x-fb.x)-(fa.w+fb.w-ajuste)/2),Math.max(0,Math.abs(fa.y-fb.y)-(fa.h+fb.h-ajuste)/2));
 }
 let distancia=pixels/size*(unidade==='cena'?scale:1);
 if(elevacao){if(!(scale>0))return {valida:false,motivo:'escala-invalida'};distancia=Math.hypot(distancia,Math.abs(altura(a)-altura(b))/(unidade==='quadrados'?scale:1));}
 return {valida:true,motivo:'medida',distancia,unidade,medida};
}
export function medirDistancia(origem,destino,opcoes={}){const r=detalheDistancia(origem,destino,opcoes);return r.valida?r.distancia:null;}
export function avaliarAlcance(origem,destino,{alcance,...opcoes}={}){
 if(!numero(alcance)||Number(alcance)<0)return {permitido:false,motivo:'alcance-invalido'};
 const r=detalheDistancia(origem,destino,opcoes);if(!r.valida)return {...r,permitido:false};
 const permitido=r.distancia<=Number(alcance)+1e-6;return {...r,permitido,motivo:permitido?'ao-alcance':'fora-do-alcance',alcance:Number(alcance)};
}
