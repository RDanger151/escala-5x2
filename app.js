{
const $=id=>document.getElementById(id);
const EMP={lev:"LEVANTECH",loc:"LOC GUINDASTES"},DIAS=["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"];
const FIXOS={folga:"Folga",ferias:"Férias",atestado:"Atestado",falta:"Falta"};
let db=null,emp="lev",aba="semana",func={},turnos={},esc={},armado=null,alvo=null,carregou=false,tmr=null;
const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const soma=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const inicio=()=>{const s=new Date();s.setHours(12,0,0,0);return soma(s,-((s.getDay()+6)%7))};
let seg=inicio();
const br=d=>String(d.getDate()).padStart(2,"0")+"/"+String(d.getMonth()+1).padStart(2,"0");
const key=(f,s=seg)=>emp+"_"+iso(s)+"_"+f;
const dias=(f,s)=>((esc[key(f,s)]||{}).dias||["","","","","","",""]).slice();
const min=h=>{const[a,b]=(h||"0:0").split(":").map(Number);return a*60+b};
const dur=t=>{let d=min(t.fim)-min(t.ini);if(d<0)d+=1440;return Math.max(0,d-(+t.pausa||0))};
const hm=m=>Math.floor(m/60)+"h"+(m%60?String(m%60).padStart(2,"0"):"");
const antes=(s=seg)=>iso(soma(s,6))<"2026-12-16";
const limite=(s=seg)=>antes(s)?44:iso(s)>="2027-12-13"?40:42;
// semanas encerradas guardam o horário antigo do turno em escalas.t
const turno=(f,s,c)=>((esc[key(f,s)]||{}).t||{})[c]||turnos[c];
const hhmm=m=>String(Math.floor(m/60)%24).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
const saida=(ini,jorn,pausa)=>hhmm((min(ini)+jorn+(+pausa||0))%1440);
// horário do dia: o do turno ou o ajuste feito só para aquele dia (escalas.aj)
function efetivo(f,s,i){
  const t=turno(f,s,dias(f,s)[i]);if(!t)return;
  const a=((esc[key(f,s)]||{}).aj||{})[i];if(!a)return{...t,extra:0};
  const v={nome:t.nome,ini:a.ini,fim:a.real||saida(a.ini,a.jorn,a.pausa),pausa:a.pausa,ajustado:true};
  const dif=dur(v)-a.jorn;v.excesso=Math.max(0,dif);v.banco=a.banco?dif:0;v.extra=a.banco?0:v.excesso;return v;
}
const saldoTxt=m=>m?(m>0?"crédito ":"débito ")+hm(Math.abs(m)):"0h";
// saldo de todas as semanas até hoje
function saldo(id){
  const hoje=iso(new Date());let m=0;
  Object.entries(esc).forEach(([k,e])=>{const[c,ini,f]=k.split("_");if(c!==emp||f!==id||!e.aj)return;
    Object.entries(e.aj).forEach(([i,a])=>{if(!a.banco||iso(soma(new Date(ini+"T12:00:00"),+i))>hoje)return;
      m+=dur({ini:a.ini,fim:a.real||saida(a.ini,a.jorn,a.pausa),pausa:a.pausa})-a.jorn})});
  return m;
}
const temEscala=(id,s)=>dias(id,s).some(Boolean);
const porNome=(a,b)=>(a[1].nome||"").localeCompare(b[1].nome||"");
const lista=(s=seg)=>Object.entries(func).filter(([id,f])=>f.empresa===emp&&(f.ativo!==false||(temEscala(id,s)&&iso(soma(s,6))<iso(new Date())))).sort(porNome);
const ativos=()=>lista().filter(([,f])=>f.ativo!==false);
const nomeCod=c=>FIXOS[c]||(turnos[c]?turnos[c].nome:"");
function aviso(t){const s=$("status");s.textContent=t;s.classList.toggle("on",!!t);clearTimeout(tmr);if(t)tmr=setTimeout(()=>s.classList.remove("on"),3200)}

function analisar(id,s=seg){
  const d=dias(id,s),A=antes(s),L=limite(s);let total=0,extra=0,banco=0,trab=0,folgas=0,aus=0,vazio=0;const al=[];
  d.forEach((c,i)=>{
    const t=efetivo(id,s,i);
    if(!c||(!t&&!FIXOS[c])){vazio++;return}
    if(c==="folga"){folgas++;return}
    if(!t){aus++;return}
    trab++;total+=dur(t);extra+=t.extra;banco+=t.banco||0;
    if(t.excesso>120)al.push(["b",DIAS[i]+": mais de 2h extras"]);
    const bruto=(min(t.fim)-min(t.ini)+1440)%1440;
    if(bruto>360&&(+t.pausa||0)<60)al.push(["b",DIAS[i]+": intervalo menor que 1h"]);
    const p=i?efetivo(id,s,i-1):efetivo(id,soma(s,-7),6);
    if(p){let fimP=min(p.fim);if(fimP<=min(p.ini))fimP+=1440;
      if(min(t.ini)+1440-fimP<660)al.push(["b",DIAS[i]+": menos de 11h de descanso"])}
  });
  if(total>L*60)al.unshift(["b","Passou "+hm(total-L*60)+" de "+L+"h"]);
  if(trab>(A?6:5))al.push(["b","Mais de "+(A?6:5)+" dias de trabalho"]);
  if(!vazio&&folgas<(A?1:2)&&!aus)al.push(["b",A?"Sem folga":"Menos de 2 folgas"]);
  if(d[6]&&turno(id,s,d[6]))al.push(["w","Trabalha no domingo"]);
  if(vazio&&vazio<7)al.push(["w",vazio+" dia(s) sem definir"]);
  if(vazio===7)al.push(["w","Sem escala"]);
  return{total,extra,banco,al};
}
function el(tag,txt,cls){const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e}

function semana(){
  const foco=document.activeElement&&document.activeElement.dataset.k;
  $("semana").textContent=br(seg)+" a "+br(soma(seg,6));
  $("regra").textContent=soma(seg,6).getFullYear()+" · limite "+limite()+"h e "+(antes()?"1 folga":"2 folgas")+" por pessoa."+(iso(seg)==="2026-12-14"?" A 5x2 passa a valer na quarta, 16/12.":antes()?" Semana anterior à 5x2.":" (EC 141/2026)");
  const P=$("pessoas"),C=$("cob");P.textContent="";C.textContent="";
  const L=lista(),cont=[0,0,0,0,0,0,0];
  if(!L.length){const v=el("div",null,"vaz");v.append(el("h3","Nenhum funcionário ainda"),el("p","Cadastre as pessoas e os turnos para montar a escala.","mut"));
    const b=el("button","Ir para cadastros","pri");b.onclick=()=>irAba("cad");v.append(b);P.append(v)}
  L.forEach(([id,f])=>{
    const a=analisar(id),d=dias(id),art=el("article",null,"p"),hd=el("header"),nm=el("div",null,"nm"),hr=el("div",null,"hr"+(a.total>limite()*60?" over":""));
    nm.append(el("strong",f.nome||"(sem nome)"));if(f.funcao)nm.append(el("span",f.funcao,"mut"));
    hr.append(el("b",hm(a.total)),el("span","de "+limite()+"h","mut"));hd.append(nm,hr);
    const g=el("div",null,"dias");
    d.forEach((c,i)=>{
      const t=efetivo(id,seg,i);if(t)cont[i]++;
      const b=el("button",null,"d"+(c==="folga"?" folga":FIXOS[c]?" aus":!t?" vazio":"")+(t&&t.ajustado?" aj":""));
      b.dataset.k=id+"d"+i;b.setAttribute("aria-label",(f.nome||"")+", "+DIAS[i]+" "+br(soma(seg,i))+": "+(t?t.ini+" às "+t.fim:nomeCod(c)||"sem definir"));
      const dn=el("span",DIAS[i],"dn");dn.append(el("span"," "+soma(seg,i).getDate(),"dt"));b.append(dn);
      if(t){b.append(el("span",t.ini,"hi"),el("span",t.fim,"hi"));
        const x=t.extra?"+"+hm(t.extra):t.banco?(t.banco>0?"+":"−")+hm(Math.abs(t.banco))+" bh":"";if(x)b.append(el("span",x,"ex"))}
      else b.append(el("span",nomeCod(c)||"—","st"));
      b.onclick=()=>abrir(id,i);g.append(b);
    });
    const ft=el("div",null,"tags"),sb=saldo(id);
    ft.append(el("span","Banco "+(sb<0?"−":sb>0?"+":"")+hm(Math.abs(sb)),"tag"));
    if(a.extra)ft.append(el("span","Extra "+hm(a.extra),"tag"));
    if(a.al.length){const dt=el("details",null,"al"),ul=el("ul");dt.append(el("summary",a.al.length+(a.al.length>1?" alertas":" alerta")));a.al.forEach(([,x])=>ul.append(el("li",x)));dt.append(ul);ft.append(dt)}
    art.append(hd,g,ft);P.append(art);
  });
  const hj=iso(new Date());cont.forEach((n,i)=>{const x=el("div",null,iso(soma(seg,i))===hj?"hj":!n&&i<5&&L.length?"z":"");x.append(el("b",n),DIAS[i],el("span"," "+soma(seg,i).getDate(),"dt"));C.append(x)});
  if(foco){const x=P.querySelector('[data-k="'+foco+'"]');if(x)x.focus()}
}

function historico(){
  const B=$("bk"),H=$("hist");B.textContent="";H.textContent="";
  const fs=Object.entries(func).filter(([id,f])=>f.empresa===emp&&(f.ativo!==false||saldo(id))).sort(porNome);
  if(!fs.length)B.append(el("p","Nenhum funcionário cadastrado.","mut"));
  fs.forEach(([id,f])=>{const s=saldo(id),c=el("div",null,s<0?"neg":"");c.append(el("span",f.nome||"(sem nome)","mut"),el("b",(s<0?"−":s>0?"+":"")+hm(Math.abs(s))),el("span",s<0?"débito":s>0?"crédito":"zerado","mut"));B.append(c)});
  const ws=[...new Set(Object.keys(esc).filter(k=>k.startsWith(emp+"_")&&(esc[k].dias||[]).some(Boolean)).map(k=>k.split("_")[1]))].sort().reverse();
  if(!ws.length){const v=el("div",null,"vaz");v.append(el("h3","Nada arquivado ainda"),el("p","Cada semana montada fica guardada aqui automaticamente.","mut"));H.append(v)}
  ws.forEach(w=>{
    const s=new Date(w+"T12:00:00"),c=el("article",null,"hw"),hd=el("header");
    hd.append(el("h3",br(s)+" a "+br(soma(s,6))+" de "+soma(s,6).getFullYear()));
    const b=el("button","Abrir");b.onclick=()=>{seg=s;irAba("semana")};hd.append(b);
    const sc=el("div",null,"scroll"),t=el("table"),h=t.createTHead().insertRow();
    ["Funcionário","Horas","Extra","Banco"].forEach(x=>h.append(el("th",x)));
    const tb=t.createTBody();
    lista(s).filter(([id])=>temEscala(id,s)).forEach(([id,f])=>{const a=analisar(id,s),r=tb.insertRow();
      [f.nome||"(sem nome)",hm(a.total),a.extra?hm(a.extra):"—",a.banco?(a.banco>0?"+":"−")+hm(Math.abs(a.banco)):"—"].forEach(x=>r.insertCell().textContent=x)});
    sc.append(t);c.append(hd,sc);H.append(c);
  });
}

const lerDur=v=>{const m=/^(\d{1,2})(?:[:h]([0-5]\d)?)?$/.exec(String(v).trim());const n=m?+m[1]*60+(+m[2]||0):0;return n>0&&n<=1080?n:0};
const lerAj=()=>({ini:$("aIni").value,jorn:lerDur($("aJorn").value),pausa:Math.min(600,Math.max(0,+$("aPausa").value||0)),real:$("aReal").value,banco:$("aDest").value==="banco"});
function previa(){
  const a=lerAj();if(!a.ini||!a.jorn){$("aRes").textContent="Informe a entrada e a jornada prevista (ex.: 8:24).";$("aAviso").textContent="";return}
  $("aAviso").textContent=a.jorn<alvo.turno?"A jornada está menor que a do turno ("+hm(alvo.turno)+"). Se a pessoa saiu mais cedo, deixe a jornada em "+hm(alvo.turno)+" e preencha a Saída real.":"";
  const v={ini:a.ini,fim:a.real||saida(a.ini,a.jorn,a.pausa),pausa:a.pausa},x=Math.max(0,dur(v)-a.jorn),falta=Math.max(0,a.jorn-dur(v));
  const R=$("aRes"),lin=(k,v,f)=>{const d=el("div",null,f?"f":"");d.append(el("span",k),el("b",v));R.append(d)};R.textContent="";
  if(a.real&&dur(v)>960){$("aAviso").textContent="Confira a saída real: do jeito que está daria "+hm(dur(v))+" de trabalho.";}
  lin("Saída prevista",saida(a.ini,a.jorn,a.pausa));lin("Saída real",a.real||"igual à prevista");lin("Horas trabalhadas",hm(dur(v)));
  lin(x?(a.banco?"Crédito no banco":"Hora extra"):falta?(a.banco?"Débito no banco":"Faltaram"):"Diferença",x?"+"+hm(x):falta?"−"+hm(falta):"nenhuma",1);
}
function opcoes(){
  const {id,i}=alvo,c=dias(id)[i],O=$("dOpc");O.textContent="";
  const ops=[...Object.entries(turnos).map(([k,v])=>[k,v.nome]),...Object.entries(FIXOS),["","Sem definir"]];
  if(c&&!FIXOS[c]&&!turnos[c]&&turno(id,seg,c))ops.unshift([c,turno(id,seg,c).nome]);
  ops.forEach(([v,n])=>{const b=el("button",n);b.setAttribute("aria-pressed",v===c);b.onclick=()=>{
    const nd=dias(id);nd[i]=v;const aj={...(esc[key(id)]||{}).aj};delete aj[i];salvar("escalas",key(id),{...esc[key(id)],dias:nd,aj});
    if(efetivo(id,seg,i)){opcoes();preencher()}else $("dia").close()};O.append(b)});
}
function preencher(){
  const {id,i}=alvo,t=efetivo(id,seg,i);$("dAj").hidden=!t;if(!t)return;
  const a=((esc[key(id)]||{}).aj||{})[i];alvo.turno=dur(turno(id,seg,dias(id)[i]));
  $("aIni").value=t.ini;const j=a?a.jorn:dur(t);$("aJorn").value=Math.floor(j/60)+":"+String(j%60).padStart(2,"0");$("aPausa").value=t.pausa;$("aReal").value=a?a.real:"";$("aDest").value=a&&a.banco===false?"pag":"banco";
  $("aTurno").hidden=!a;previa();
}
function abrir(id,i){
  alvo={id,i,k:key(id)};$("dTit").textContent=(func[id].nome||"")+" · "+DIAS[i]+" "+br(soma(seg,i));
  opcoes();preencher();$("dia").showModal();
}
function gravarAj(v){
  const e=esc[alvo.k],aj={...e.aj};if(v)aj[alvo.i]=v;else delete aj[alvo.i];
  salvar("escalas",alvo.k,{...e,aj});$("dia").close();
}
["aIni","aJorn","aPausa","aReal","aDest"].forEach(x=>$(x).oninput=previa);
$("aSalvar").onclick=()=>{const a=lerAj();if(!a.ini||!a.jorn||(a.real&&dur({ini:a.ini,fim:a.real,pausa:a.pausa})>960))return previa();gravarAj(a)};
$("aTurno").onclick=()=>gravarAj(null);
$("dFechar").onclick=()=>$("dia").close();

function campo(rot,val,tipo,k,fn,cls){
  const l=el("label",rot,"f"+(cls?" "+cls:"")),i=el("input");i.type=tipo;i.value=val??"";i.dataset.k=k;i.id="c"+k;
  i.onchange=()=>fn(i.value);l.append(i);return l;
}
function excluir(col,id){
  const b=el("button",armado===col+id?"Confirmar remoção":"Remover");
  b.onclick=()=>{if(armado===col+id){armado=null;remover(col,id)}else{armado=col+id;cadastros(true)}};return b;
}
function cadastros(forcar){
  if(!forcar&&document.activeElement&&document.activeElement.tagName==="INPUT"&&$("pCad").contains(document.activeElement))return;
  const F=$("funcs");F.textContent="";
  const A=ativos();if(!A.length)F.append(el("p","Nenhum funcionário nesta empresa.","mut"));
  A.forEach(([id,f])=>{const d=el("div",null,"item");
    d.append(campo("Nome",f.nome,"text","n"+id,v=>salvar("func",id,{...func[id],nome:v})),
      campo("Função",f.funcao,"text","f"+id,v=>salvar("func",id,{...func[id],funcao:v})),excluir("func",id));F.append(d)});
  const T=$("turnos");T.textContent="";
  Object.entries(turnos).forEach(([id,t])=>{const d=el("div",null,"item");
    const up=(c,v)=>{congelar(id);salvar("turnos",id,{...turnos[id],[c]:v})};
    d.append(campo("Nome",t.nome,"text","tn"+id,v=>up("nome",v)),campo("Início",t.ini,"time","ti"+id,v=>up("ini",v),"s"),
      campo("Fim",t.fim,"time","tf"+id,v=>up("fim",v),"s"),campo("Intervalo (min)",t.pausa,"number","tp"+id,v=>up("pausa",Math.min(600,Math.max(0,+v||0))),"s"),
      el("span",hm(dur(t)),"dur"),excluir("turnos",id));T.append(d)});
}
const mapa={func:()=>func,turnos:()=>turnos,escalas:()=>esc};
function tudo(){semana();cadastros();if(aba==="hist")historico()}
let logCarregado=false;
function falhou(){aviso("Não consegui salvar. Recarregue a página e tente de novo.")}
function salvar(col,id,v){const d=descrever(col,id,v);mapa[col]()[id]=v;tudo();enfileirar(col,id,v,d)}
function apagar(col,id){const d=descrever(col,id,null);delete mapa[col]()[id];cadastros(true);semana();enfileirar(col,id,null,d)}
function congelar(c){
  const hoje=iso(new Date());
  Object.entries(esc).forEach(([k,e])=>{const ini=new Date(k.split("_")[1]+"T12:00:00");
    if(iso(soma(ini,6))<hoje&&(e.dias||[]).includes(c)&&!(e.t||{})[c])salvar("escalas",k,{...e,t:{...e.t,[c]:{...turnos[c]}}})});
}
// funcionário removido sai das próximas escalas, mas continua nas semanas já montadas
function remover(col,id){
  if(col==="func"){salvar("func",id,{...func[id],ativo:false});cadastros(true)}
  else{congelar(id);apagar(col,id)}
}
const novoId=()=>"x"+Date.now().toString(36);
function irAba(a){aba=a;document.querySelectorAll("[data-aba]").forEach(x=>x.setAttribute("aria-pressed",x.dataset.aba===a));
  $("pSemana").hidden=a!=="semana";$("pHist").hidden=a!=="hist";$("pCad").hidden=a!=="cad";$("texto").hidden=true;
  if(a==="cad")cadastros(true);if(a==="hist")verLog();tudo();window.scrollTo(0,0)}

document.querySelectorAll("[data-aba]").forEach(b=>b.onclick=()=>irAba(b.dataset.aba));
document.querySelectorAll("[data-emp]").forEach(b=>b.onclick=()=>{emp=b.dataset.emp;document.querySelectorAll("[data-emp]").forEach(x=>x.setAttribute("aria-pressed",x===b));$("texto").hidden=true;cadastros(true);tudo()});
$("ant").onclick=()=>{seg=soma(seg,-7);$("texto").hidden=true;semana()};
$("prox").onclick=()=>{seg=soma(seg,7);$("texto").hidden=true;semana()};
$("hoje").onclick=()=>{seg=inicio();$("texto").hidden=true;semana()};
$("addF").onclick=()=>{const n=$("nfNome").value.trim();if(!n){aviso("Escreva o nome do funcionário");$("nfNome").focus();return}
  salvar("func",novoId(),{empresa:emp,nome:n,funcao:$("nfFun").value.trim()});$("nfNome").value="";$("nfFun").value="";aviso(n+" foi adicionado");cadastros(true)};
$("addT").onclick=()=>{const n=$("ntNome").value.trim(),i=$("ntIni").value,f=$("ntFim").value;
  if(!n){aviso("Escreva o nome do turno");$("ntNome").focus();return}if(!i||!f)return aviso("Preencha o início e o fim do turno");
  salvar("turnos",novoId(),{nome:n,ini:i,fim:f,pausa:Math.min(600,Math.max(0,+$("ntPausa").value||0))});$("ntNome").value="";aviso("Turno "+n+" adicionado");cadastros(true)};
$("padrao").onclick=()=>{
  const t=Object.keys(turnos)[0];if(!t)return aviso("Cadastre um turno primeiro.");
  const base=turnos.integral?"integral":t;let n=0;
  ativos().forEach(([id])=>{const d=dias(id),nd=d.map((c,i)=>c||(i<5?base:"folga"));if(nd.join()!==d.join()){n++;salvar("escalas",key(id),{...esc[key(id)],dias:nd})}});
  aviso(n?"Dias vazios preenchidos":"Não havia dias vazios");
};
$("copiar").onclick=()=>{
  let n=0;ativos().forEach(([id])=>{const a=dias(id,soma(seg,-7)),d=dias(id),nd=d.map((c,i)=>c||(["ferias","atestado","falta"].includes(a[i])?"":a[i]));if(nd.join()!==d.join()){n++;salvar("escalas",key(id),{...esc[key(id)],dias:nd})}});
  aviso(n?"Copiado para os dias vazios":"Nada para copiar");
};
function textoZap(){return "*ESCALA "+EMP[emp]+"*\n"+br(seg)+" a "+br(soma(seg,6))+"\n\n"+lista().map(([id,f])=>"*"+f.nome+"*\n"+dias(id).map((c,i)=>{const t=efetivo(id,seg,i);return DIAS[i]+" "+br(soma(seg,i))+": "+(t?t.ini+" às "+t.fim+(t.extra?" (extra "+hm(t.extra)+")":"")+(t.banco?" (banco: "+saldoTxt(t.banco)+")":""):nomeCod(c)||"a definir")}).join("\n")).join("\n\n")}
function textoCSV(){
  const q=s=>'"'+String(s).replace(/^[=+\-@\t\r]/,"'$&").replace(/"/g,'""')+'"';
  const linhas=[["Funcionário","Função",...DIAS.map((n,i)=>n+" "+br(soma(seg,i))),"Horas","Hora extra","Banco na semana","Saldo do banco","Assinatura"],
    ...lista().map(([id,f])=>{const a=analisar(id);return[f.nome,f.funcao||"",...dias(id).map((c,i)=>{const t=efetivo(id,seg,i);return t?t.ini+"-"+t.fim:nomeCod(c)}),hm(a.total),hm(a.extra),saldoTxt(a.banco),saldoTxt(saldo(id)),""]})];
  return "\ufeff"+linhas.map(l=>l.map(q).join(";")).join("\r\n");
}
$("zap").onclick=async()=>{
  const txt=textoZap();
  try{await navigator.clipboard.writeText(txt);aviso("Copiado. É só colar no WhatsApp.")}
  catch(e){$("texto").hidden=false;$("texto").value=txt;$("texto").select();aviso("Selecione e copie o texto abaixo")}
};
$("csv").onclick=()=>baixar("escala_"+emp+"_"+iso(seg)+".csv",textoCSV(),"text/csv");
// ganchos só para os testes automáticos (endereço terminado em #teste)
if(location.hash==="#teste")window.__t={min,dur,hm,saida,efetivo,analisar,saldo,limite,antes,lerDur,saldoTxt,textoZap,textoCSV,iso,soma,key,
  set:(o)=>{if(o.func)func=o.func;if(o.turnos)turnos=o.turnos;if(o.esc)esc=o.esc;if(o.seg)seg=new Date(o.seg+"T12:00:00");if(o.emp)emp=o.emp;tudo()},get:()=>({func,turnos,esc,seg:iso(seg),emp})};
// sincronização com o Supabase. Cópia local para abrir rápido e não perder nada sem internet.
const lerJ=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
const gravaJ=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const K={cfg:"escala5x2:sb",cache:"escala5x2:c3",fila:"escala5x2:f3",visto:"escala5x2:visto2",uso:"escala5x2:uso"};
// a cópia local (escala e alterações ainda não enviadas) fica criptografada com AES-GCM.
// A chave é criada no próprio aparelho, não pode ser exportada e some ao tocar em Sair.
const cofre=(()=>{let chave=null,fim=Promise.resolve();
  const banco=()=>new Promise((ok,er)=>{const r=indexedDB.open("escala5x2",1);r.onupgradeneeded=()=>r.result.createObjectStore("k");r.onsuccess=()=>ok(r.result);r.onerror=()=>er(r.error)});
  const op=(modo,fn)=>banco().then(d=>new Promise((ok,er)=>{const t=d.transaction("k",modo),r=fn(t.objectStore("k"));t.oncomplete=()=>{d.close();ok(r&&r.result)};t.onerror=()=>{d.close();er(t.error)}}));
  async function obter(criar){if(chave)return chave;let k=await op("readonly",s=>s.get("c"));
    if(!k&&criar){k=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);await op("readwrite",s=>s.put(k,"c"))}return chave=k||null}
  const b64=u=>{let t="";for(let i=0;i<u.length;i+=8192)t+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(t)};
  const bin=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
  async function gravar(k,v){
    if(v==null){localStorage.removeItem(k);return}
    const c=await obter(true),iv=crypto.getRandomValues(new Uint8Array(12));
    const x=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},c,new TextEncoder().encode(JSON.stringify(v))));
    localStorage.setItem(k,"x1:"+b64(iv)+":"+b64(x));
  }
  return{
    gravar:(k,v)=>fim=fim.then(()=>gravar(k,v)).catch(()=>{try{localStorage.removeItem(k)}catch(e){}}),
    async ler(k){try{await fim;const t=localStorage.getItem(k);if(!t||!t.startsWith("x1:"))return null;const c=await obter(false);if(!c)return null;
      const[,iv,x]=t.split(":");return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:bin(iv)},c,bin(x))))}catch(e){return null}},
    async esquecer(){chave=null;await fim.catch(()=>{});try{await op("readwrite",s=>s.delete("c"))}catch(e){}}
  };
})();
let demo=false,demoLog=[],cfg=lerJ(K.cfg),fila=[],enviando=false,tEnvio=null,sb=null,eu=null,canal=null,perdeu=false;
function estado(t,c){const b=$("sync");b.textContent=t;b.className=c||""}
function descrever(col,id,v){
  if(col==="escalas"){const[e,s,f]=id.split("_");return "Escala de "+((func[f]||{}).nome||"funcionário")+" ("+(EMP[e]||e)+"), semana de "+br(new Date(s+"T12:00:00"))}
  if(col==="func")return(v&&v.ativo===false?"Removeu ":"Cadastro de ")+((v||func[id]||{}).nome||"funcionário");
  return(v?"Turno ":"Removeu o turno ")+((v||turnos[id]||{}).nome||"");
}
function cliente(){if(!cfg||!window.supabase)return null;if(!sb)sb=window.supabase.createClient(cfg.url,cfg.key,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"escala5x2-auth"}});return sb}
const guardarCache=()=>{if(!demo&&eu)cofre.gravar(K.cache,{func,turnos,escalas:esc,eu})};
const guardarFila=()=>cofre.gravar(K.fila,fila.length?fila:null);
const aplicarFila=()=>fila.forEach(o=>{if(o.v==null)delete mapa[o.col]()[o.id];else mapa[o.col]()[o.id]=o.v});
const msgErro=e=>/jwt|auth|401|403|42501|row-level|permission/i.test(String((e&&(e.message||e.code))||""))?"Sem permissão · entre de novo":"Sem internet · alterações guardadas";
function enfileirar(col,id,v,desc){
  if(demo){demoLog.unshift({quando:new Date(),quem:"Você",oque:desc});return}
  fila=fila.filter(o=>!(o.col===col&&o.id===id));fila.push({col,id,v:v??null,desc});guardarFila();guardarCache();
  estado("Salvando…","on");clearTimeout(tEnvio);tEnvio=setTimeout(enviar,800);
}
// baixa um arquivo. No app do Windows a janela não baixa sozinha, então quem grava é o próprio app (pasta Downloads).
async function baixar(nome,data,tipo){
  const T=window.__TAURI_INTERNALS__;
  if(T&&T.invoke){try{const c=await T.invoke("salvar_arquivo",{nome,conteudo:data});aviso("Salvo em "+c);return true}catch(e){aviso("Não consegui salvar o arquivo: "+e);return false}}
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([data],{type:tipo}));a.download=nome;document.body.append(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);return true;
}
async function baixarTudo(){
  const n={func:{},turnos:{},escalas:{}};
  for(let de=0;;de+=1000){const{data,error}=await sb.from("registros").select("col,id,dados").order("col").order("id").range(de,de+999);if(error)throw error;
    data.forEach(r=>{if(n[r.col])n[r.col][r.id]=r.dados});if(data.length<1000)break}
  func=n.func;turnos=n.turnos;esc=n.escalas;aplicarFila();guardarCache();carregou=true;cadastros(true);tudo();if(aba==="hist")verLog();
}
async function gravarOps(ops,desc){
  const agora=new Date().toISOString(),up=ops.filter(o=>o.v!=null).map(o=>({col:o.col,id:o.id,dados:o.v,por:eu.nome,atualizado_em:agora}));
  for(let i=0;i<up.length;i+=500){const{error}=await sb.from("registros").upsert(up.slice(i,i+500));if(error)throw error}
  for(const o of ops.filter(o=>o.v==null)){const{error}=await sb.from("registros").delete().eq("col",o.col).eq("id",o.id);if(error)throw error}
  if(desc){const{error}=await sb.from("alteracoes").insert({quem:eu.nome,o_que:desc.slice(0,300)});if(error)throw error}
}
async function enviar(){
  if(enviando||!fila.length||!sb||!eu)return;enviando=true;let erro=false;const lote=fila.slice();
  try{const ds=[...new Set(lote.map(o=>o.desc).filter(Boolean))];
    await gravarOps(lote,ds.slice(0,3).join("; ")+(ds.length>3?" e mais "+(ds.length-3):""));
    fila=fila.filter(o=>!lote.includes(o));guardarFila();
    if(perdeu&&!fila.length){perdeu=false;await baixarTudo()}else guardarCache();
    estado(fila.length?"Salvando…":"Sincronizado","");
  }catch(e){erro=true;estado(msgErro(e),"bad");tEnvio=setTimeout(enviar,15000)}
  finally{enviando=false;if(!erro&&fila.length)tEnvio=setTimeout(enviar,800)}
}
function avisoOutro(u){
  const q=new Date(u.quando);$("novoTxt").textContent=u.quem+" alterou "+(u.desc?"· "+u.desc:"a escala")+" ("+q.toLocaleDateString("pt-BR")+" às "+q.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})+")";
  $("novo").hidden=false;try{if(document.hidden&&"Notification"in window&&Notification.permission==="granted")new Notification("Escala 5x2",{body:"A escala foi alterada. Abra o app para ver."})}catch(e){}
}
function tema(esc){document.documentElement.classList.toggle("escuro",esc);$("tema").textContent=esc?"Modo claro":"Modo escuro";$("tema").setAttribute("aria-pressed",esc);
  document.querySelector('meta[name=theme-color]').content=esc?"#121a10":"#f8f4ec";try{localStorage.setItem("escala5x2:tema",esc?"escuro":"claro")}catch(e){}}
$("tema").onclick=()=>tema(!document.documentElement.classList.contains("escuro"));
tema(document.documentElement.classList.contains("escuro"));
$("novoOk").onclick=()=>{$("novo").hidden=true};
// tempo real: a outra pessoa muda, a tela atualiza e aparece o aviso
function ouvir(){
  if(canal)sb.removeChannel(canal);
  canal=sb.channel("escala5x2")
    .on("postgres_changes",{event:"*",schema:"public",table:"registros"},p=>{
      if(fila.length||enviando){perdeu=true;return}
      const r=p.eventType==="DELETE"?p.old:p.new;if(!r||!mapa[r.col])return;
      if(p.eventType==="DELETE")delete mapa[r.col]()[r.id];else mapa[r.col]()[r.id]=r.dados;
      guardarCache();tudo()})
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"alteracoes"},p=>{
      const a=p.new;gravaJ(K.visto,Math.max(lerJ(K.visto)||0,a.id));
      if(a.quem&&a.quem!==eu.nome)avisoOutro({quem:a.quem,desc:a.o_que,quando:a.quando});if(aba==="hist")verLog()})
    .subscribe(st=>{if(st==="SUBSCRIBED"){perdeu=true;verificar()}else if(st==="CHANNEL_ERROR"||st==="TIMED_OUT"){perdeu=true;if(!navigator.onLine)estado("Sem internet","bad")}});
}
async function verificar(inicio){
  if(demo||!sb||!eu||enviando)return;
  try{if(inicio||(perdeu&&!fila.length)){perdeu=false;await baixarTudo()}
    const{data,error}=await sb.from("alteracoes").select("id,quando,quem,o_que").order("id",{ascending:false}).limit(1);if(error)throw error;
    const u=data[0],visto=lerJ(K.visto)||0;if(u&&u.id>visto&&u.quem&&u.quem!==eu.nome)avisoOutro({quem:u.quem,desc:u.o_que,quando:u.quando});if(u)gravaJ(K.visto,Math.max(visto,u.id));
    if(fila.length)enviar();else estado("Sincronizado","")}
  catch(e){estado(msgErro(e),"bad")}
}
async function verLog(){
  const L=$("log");if(demo){mostrarLog(demoLog);return}if(!sb||!eu)return;
  try{const{data,error}=await sb.from("alteracoes").select("quando,quem,o_que").order("id",{ascending:false}).limit(40);if(error)throw error;
    mostrarLog(data.map(x=>({quando:x.quando,quem:x.quem,oque:x.o_que})))}
  catch(e){L.textContent="";L.append(el("p","Não consegui carregar as alterações agora.","mut"))}
}
function mostrarLog(log){const L=$("log");L.textContent="";if(!log.length)L.append(el("p","Nenhuma alteração registrada ainda.","mut"));
    log.forEach(x=>{const d=el("div",null,"lg"),q=new Date(x.quando),t=el("time",q.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})+" "+q.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}));
      d.append(t,el("span",(x.quem?x.quem+": ":"")+x.oque));L.append(d)})}
async function exportar(){if(await baixar("escala5x2_copia_"+iso(new Date())+".json",JSON.stringify({app:"escala5x2",salvoEm:new Date().toISOString(),func,turnos,escalas:esc},null,1),"application/json")&&!window.__TAURI_INTERNALS__)aviso("Cópia salva nos Downloads")}
$("exp").onclick=exportar;
$("sync").onclick=()=>{estado("Verificando…","on");perdeu=true;verificar()};
// importar: da planilha antiga ou de uma cópia de segurança
async function importar(o,origem){
  const ops=[];["func","turnos"].forEach(c=>Object.entries(o[c]||{}).forEach(([id,v])=>ops.push({col:c,id,v})));Object.entries(o.escalas||{}).forEach(([id,v])=>ops.push({col:"escalas",id,v}));
  if(!ops.length)return aviso("Nada para importar");
  if(demo||!sb||!eu)return aviso("Entre na sua conta antes de importar");
  $("impMsg").textContent="Importando "+ops.length+" registros…";
  try{await gravarOps(ops,"Importou "+ops.length+" registros "+origem);await baixarTudo();$("impMsg").textContent="Pronto: "+ops.length+" registros importados.";aviso("Importação concluída")}
  catch(e){$("impMsg").textContent="Não consegui importar. "+msgErro(e)}
}
$("impArqB").onclick=()=>$("impArq").click();
$("impArq").onchange=async()=>{const f=$("impArq").files[0];$("impArq").value="";if(!f)return;
  try{const o=JSON.parse(await f.text());if(o.app!=="escala5x2")throw 0;importar(o,"da cópia de segurança")}catch(e){$("impMsg").textContent="Esse arquivo não é uma cópia de segurança do app."}};
// tela de entrada
$("sqlTxt").value=$("sql").textContent.trim();
$("copSql").onclick=async()=>{try{await navigator.clipboard.writeText($("sqlTxt").value);aviso("Código copiado")}catch(e){$("sqlTxt").hidden=false;$("sqlTxt").select();aviso("Selecione e copie o código")}};
function abrirCfg(msg){$("cUrl").value=cfg?cfg.url:"";$("cKey").value=cfg?cfg.key:"";$("cEmail").value=eu?eu.email:"";$("cSenha").value="";$("cMsg").textContent=msg||"";
  $("cProj").open=!cfg;$("cPrim").hidden=!!cfg;$("cFechar").hidden=!(eu||demo);$("cfgD").showModal()}
$("cfgD").addEventListener("cancel",e=>{if(!eu&&!demo)e.preventDefault()});
$("cFechar").onclick=()=>$("cfgD").close();
async function limparAparelho(){fila=[];eu=null;try{[K.cache,K.fila,K.visto,K.uso,"escala5x2:cache2","escala5x2:fila2","escala5x2-auth"].forEach(k=>localStorage.removeItem(k))}catch(e){}await cofre.esquecer()}
async function sair(msg){try{if(sb)await sb.auth.signOut()}catch(e){}await limparAparelho();func={};turnos={};esc={};tudo();cadastros(true);infoCon();estado("Entrar","bad");abrirCfg(msg)}
$("trocar").onclick=()=>sair();
async function quemSou(){
  const{data:{user},error:e1}=await sb.auth.getUser();if(e1||!user)throw e1||new Error("sessao");
  const{data,error}=await sb.from("membros").select("nome,email").eq("user_id",user.id).maybeSingle();if(error)throw error;
  if(!data)throw new Error("naomembro");return{email:user.email,nome:data.nome};
}
$("cSalvar").onclick=async()=>{
  const n={url:$("cUrl").value.trim().replace(/^(https:\/\/[a-z0-9-]+\.supabase\.co)\/.*$/i,"$1").replace(/\/+$/,"").toLowerCase(),key:$("cKey").value.trim()},email=$("cEmail").value.trim(),senha=$("cSenha").value;
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(n.url))return $("cMsg").textContent="Cole o endereço do projeto, que termina em .supabase.co";
  if(n.key.length<20)return $("cMsg").textContent="Cole a chave pública (anon / publishable) do projeto.";
  if(!email||!senha)return $("cMsg").textContent="Preencha o e-mail e a senha.";
  if(!window.supabase)return $("cMsg").textContent="Sem internet para entrar agora. Tente de novo em instantes.";
  $("cMsg").textContent="Entrando…";
  if(!cfg||cfg.url!==n.url||cfg.key!==n.key){sb=null;cfg=n}cliente();if(demo){demo=false;func={};turnos={};esc={}}
  try{const{error}=await sb.auth.signInWithPassword({email,password:senha});if(error)throw error;
    eu=await quemSou();usou();gravaJ(K.cfg,cfg);guardarCache();$("cfgD").close();infoCon();estado("Carregando…","on");ouvir();await verificar(true)}
  catch(e){const m=String((e&&e.message)||"");
    if(m==="naomembro"){try{await sb.auth.signOut()}catch(x){}eu=null;$("cMsg").textContent="Este e-mail entrou, mas não está liberado no app. Inclua o e-mail na tabela membros do Supabase."}
    else $("cMsg").textContent=/invalid login|credentials/i.test(m)?"E-mail ou senha incorretos.":/email not confirmed/i.test(m)?"Confirme o e-mail antes de entrar (ou marque Auto Confirm ao criar o usuário).":/permission denied|42501/i.test(m)?"O Supabase bloqueou o acesso às tabelas. Rode de novo o código SQL do passo 3 e tente outra vez.":/PGRST20|relation|schema cache|does not exist/i.test(m)?"O Supabase não tem as tabelas do app. Rode o código SQL do passo 3 (sem erro) e tente de novo.":/api ?key|apikey|jwt|401|unauthorized/i.test(m)?"A chave pública não confere. Copie de novo a chave publishable (ou anon) do projeto.":"Não consegui falar com o Supabase. Confira o endereço, a chave e a internet."}
};
const _k=()=>{try{return atob("bXltc2Fp").split("").reverse().join("")}catch(e){return"\u0000"}};
const fxOn=()=>(((eu&&eu.nome)||"")+" "+((eu&&eu.email)||"")).toLowerCase().includes(_k());
const fxDesl=()=>{try{return localStorage.getItem("escala5x2:fx")==="0"}catch(e){return false}};
function fx(){const pode=fxOn(),on=pode&&!fxDesl();document.body.classList.toggle("fx",on);$("fxB").hidden=!pode;$("fxB").textContent=on?"Tirar gatinhos":"Mostrar gatinhos"}
$("fxB").onclick=()=>{try{localStorage.setItem("escala5x2:fx",fxDesl()?"1":"0")}catch(e){}fx()};
function infoCon(){fx();$("conInfo").textContent=eu?"Conectada como "+eu.nome+" ("+eu.email+"). Cada alteração vai para o Supabase e a outra pessoa é avisada na hora.":""}
// abre com a última cópia local enquanto busca o Supabase
async function abrirLocal(){
  // versões antigas guardavam a cópia sem criptografia: passa para o cofre e apaga
  const v=lerJ("escala5x2:cache2"),vf=lerJ("escala5x2:fila2");
  if(v||vf){try{localStorage.removeItem("escala5x2:cache2");localStorage.removeItem("escala5x2:fila2")}catch(e){}if(v)cofre.gravar(K.cache,v);if(vf&&vf.length)cofre.gravar(K.fila,vf)}
  fila=(await cofre.ler(K.fila))||[];
  const c0=await cofre.ler(K.cache);if(c0){func=c0.func||{};turnos=c0.turnos||{};esc=c0.escalas||{};eu=c0.eu||null;aplicarFila();tudo()}
  infoCon();
}
// modo demonstração: dados de exemplo só na memória, nada é salvo
function iniciarDemo(){
  demo=true;esc={};$("cfgD").open&&$("cfgD").close();estado("Demonstração","on");
  const s=iso(seg),a=iso(soma(seg,-7)),A=soma(seg,-14);
  turnos={integral:{nome:"Integral",ini:"08:00",fim:"17:00",pausa:60},manha:{nome:"Manhã",ini:"06:00",fim:"14:20",pausa:60},tarde:{nome:"Tarde",ini:"13:00",fim:"21:20",pausa:60}};
  func={d1:{empresa:"lev",nome:"Ana Souza",funcao:"Operadora de guindaste"},d2:{empresa:"lev",nome:"Bruno Lima",funcao:"Mecânico"},d3:{empresa:"lev",nome:"Carla Mendes",funcao:"Administrativo"},
    d4:{empresa:"loc",nome:"Diego Alves",funcao:"Motorista"},d5:{empresa:"loc",nome:"Elisa Rocha",funcao:"Sinaleira"}};
  const I="integral",F="folga",M="manha",T="tarde";
  const sem=(k,d,aj)=>{esc[k]={dias:d,aj:aj||{}}};
  [[s,a],[a,iso(A)]].forEach(([w],n)=>{
    sem("lev_"+w+"_d1",[I,I,I,I,I,F,F],n?{}:{1:{ini:"08:00",jorn:480,pausa:60,real:"18:30",banco:true}});
    sem("lev_"+w+"_d2",[F,M,M,M,M,M,F],n?{}:{3:{ini:"06:00",jorn:440,pausa:60,real:"15:20",banco:false}});
    sem("lev_"+w+"_d3",[I,I,"atestado",I,I,F,F]);
    sem("loc_"+w+"_d4",[T,T,T,T,T,F,F]);
    sem("loc_"+w+"_d5",[I,I,I,"ferias","ferias",F,F]);
  });
  esc["lev_"+a+"_d1"].aj={4:{ini:"08:00",jorn:480,pausa:60,real:"16:00",banco:true}};
  demoLog=[{quando:new Date(Date.now()-36e5),quem:"Maria",oque:"Escala de Bruno Lima (LEVANTECH), semana de "+br(seg)},{quando:new Date(Date.now()-864e5),quem:"Joana",oque:"Turno Tarde"}];
  carregou=true;cadastros(true);tudo();infoCon();
  $("conInfo").textContent="Modo demonstração: dados de exemplo, nada é salvo. Para usar de verdade, toque em Sair e entrar.";
  setTimeout(()=>avisoOutro({quem:"Maria",desc:"Escala de Bruno Lima (LEVANTECH), semana de "+br(seg),quando:new Date()}),4000);
}
$("demoB").onclick=iniciarDemo;
const PRAZO=14*864e5;
const usou=()=>gravaJ(K.uso,Date.now());
async function iniciar(){
  await abrirLocal();
  const u=lerJ(K.uso);if(u&&Date.now()-u>PRAZO){await sair("Por segurança, entre de novo: o app ficou mais de 14 dias sem uso neste aparelho.");return}
  if(!cfg){estado("Entrar","bad");abrirCfg();return}
  if(!cliente()){estado("Sem internet","bad");if(!eu)abrirCfg("Sem internet para entrar agora.");return}
  const{data:{session}}=await sb.auth.getSession();
  if(!session){eu=null;infoCon();estado("Entrar","bad");abrirCfg();return}
  estado("Conectando…","on");
  try{eu=await quemSou();usou();guardarCache();infoCon();ouvir();await verificar(true)}
  catch(e){const m=String((e&&e.message)||"");if(m==="naomembro"){await sair("Este e-mail não está liberado no app.")}else estado(msgErro(e),"bad")}
}
if(location.hash==="#teste"){}
else if(window.DEMO||location.hash.startsWith("#demo")||new URLSearchParams(location.search).has("demo"))iniciarDemo();
else iniciar();
setInterval(()=>{if(!document.hidden){perdeu=true;verificar()}},120000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden){if(eu&&!demo)usou();perdeu=true;verificar()}});
window.addEventListener("online",()=>{if(eu){perdeu=true;verificar()}});
window.addEventListener("storage",async e=>{if(!demo&&e.key===K.cache){const c=await cofre.ler(K.cache);if(c){func=c.func;turnos=c.turnos;esc=c.escalas;aplicarFila();tudo()}}});
let pedido=null;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();pedido=e;$("inst").hidden=false});
window.addEventListener("appinstalled",()=>{$("inst").hidden=true;aviso("App instalado")});
$("inst").onclick=async()=>{if(!pedido)return;pedido.prompt();try{await pedido.userChoice}catch(e){}pedido=null;$("inst").hidden=true};
if("serviceWorker"in navigator&&location.protocol==="https:")navigator.serviceWorker.register("sw.js").catch(()=>{});
try{if("Notification"in window&&Notification.permission==="default")document.addEventListener("click",()=>Notification.requestPermission().catch(()=>{}),{once:true})}catch(e){}
}
