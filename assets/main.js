const CONTACT_EMAIL = "hardek.blanka@gmail.com";

const WORKS = [
  {name:"Słój", kind:"Stolarz, meble na wymiar", city:"Nowy Sącz", cat:"uslugi", id:"strona-3", url:"https://syginorth.github.io/strona-3/",
   desc:"Kuchnie, szafy i schody z litego drewna. Klient sam sprawdza orientacyjną cenę i umawia darmowy pomiar."},
  {name:"Forhend", kind:"Klub i akademia tenisowa", city:"Wrocław", cat:"zdrowie", id:"strona-2", url:"https://syginorth.github.io/strona-2/",
   desc:"Treningi dla dzieci i dorosłych, grupa wyczynowa i rezerwacja kortu bez dzwonienia."},
  {name:"Grań", kind:"Odzież górska", city:"Nowy Targ", cat:"sklep", id:"strona-4", url:"https://syginorth.github.io/strona-4/",
   desc:"Sklep małej szwalni, która szyje ubrania do biegania po górach. Duże zdjęcia i prosta droga do zakupu."},
  {name:"NOCTIS", kind:"Studio detailingu", city:"Kraków", cat:"uslugi", id:"detailing", url:"https://syginorth.github.io/detailing/",
   desc:"Elegancka czarno złota strona. Suwak pokazuje auto przed i po, są ceny usług i rezerwacja terminu."},
  {name:"Syk", kind:"Marka napoju", city:"Strona produktu", cat:"sklep", id:"soda", url:"https://syginorth.github.io/syk/",
   desc:"Puszkę można obracać, zmieniać smaki i dodać do koszyka. Pokazuje, ile da się zmieścić na jednej stronie."},
  {name:"Halny Transfer", kind:"Przewozy z lotniska", city:"Zakopane", cat:"uslugi", id:"halny-transfer", url:"https://syginorth.github.io/halny-transfer/",
   desc:"Wycena przejazdu od razu na pierwszym ekranie. Klient wpisuje, skąd i dokąd jedzie, zanim zdąży się rozmyślić."},
  {name:"Pion", kind:"Firma budowlana", city:"Łódź", cat:"uslugi", id:"pion-budowlana", url:"https://syginorth.github.io/pion-budowlana/",
   desc:"Rodzinna firma budowlana. Zdjęcia ostatnich budów i kalkulator, który pokazuje, ile może kosztować dom."},
  {name:"Sosna", kind:"Fizjoterapia i pilates", city:"Gdynia", cat:"zdrowie", id:"sosna-pracownia-ruchu", url:"https://syginorth.github.io/sosna-pracownia-ruchu/",
   desc:"Spokojna strona gabinetu. Plan terapii, grafik zajęć z wolnymi miejscami, zespół i cennik."},
  {name:"Wierchy Outdoor", kind:"Manufaktura plecaków", city:"Nowy Targ", cat:"sklep", id:"wierchy-outdoor", url:"https://syginorth.github.io/wierchy-outdoor/",
   desc:"Mały sklep, w którym klient sam składa swój plecak, dodaje go do koszyka i wpisuje kod rabatowy."}
];
const arrow='<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M200 64v104a8 8 0 0 1-16 0V83.31L69.66 197.66a8 8 0 0 1-11.32-11.32L172.69 72H88a8 8 0 0 1 0-16h104a8 8 0 0 1 8 8z"/></svg>';

// live previews: real sites in scaled iframes
function fit(box){const f=box.querySelector('iframe'),w=+box.dataset.w,sc=box.clientWidth/w;f.style.width=w+'px';f.style.height=(box.clientHeight/sc)+'px';f.style.transform=`scale(${sc})`}
const ro=new ResizeObserver(es=>es.forEach(e=>fit(e.target)));
function load(box,url){box.classList.remove('ready');const f=box.querySelector('iframe');f.onload=()=>box.classList.add('ready');f.src=url;fit(box);ro.observe(box)}

if(document.getElementById('dev-screen')){
// hero mockup switcher (no auto-rotate: each switch loads the real site)
const HERO=["strona-3","strona-2","strona-4","detailing","soda"];
const heroWorks=HERO.map(id=>WORKS.find(w=>w.id===id));
const dev=document.getElementById('dev-screen'), ph=document.getElementById('phone-screen'), sw=document.getElementById('switcher'), urlEl=document.getElementById('dev-url');
heroWorks.forEach(w=>sw.insertAdjacentHTML('beforeend',`<button type="button" aria-pressed="false">${w.name}</button>`));
function show(i){const w=heroWorks[i];[...sw.children].forEach((b,j)=>b.setAttribute('aria-pressed',j===i));urlEl.textContent=w.url.replace('https://','').replace(/\/$/,'');load(dev,w.url);load(ph,w.url)}
[...sw.children].forEach((b,i)=>b.addEventListener('click',()=>show(i)));
show(0);

}

// work grid
const grid=document.getElementById('work-grid');
if(grid){
const LIMIT=+(grid.dataset.limit||WORKS.length);
grid.innerHTML=WORKS.slice(0,LIMIT).map((w,i)=>`
  <article class="work rv" data-cat="${w.cat}">
    <div class="work-shot" data-url="${w.url}">
      <span class="live" data-w="1440" data-url="${w.url}"><iframe title="Podgląd strony ${w.name}" loading="lazy"></iframe><span class="loading">Wczytuję stronę…</span></span>
      <span class="scroll-hint" aria-hidden="true">Przewiń podgląd</span>
    </div>
    <div class="work-body">
      <div class="work-top"><h3>${w.name}</h3><span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${i<5?'<span class="badge" style="background:var(--ink);color:#fff">Wyróżniona</span>':''}<span class="badge">${w.city}</span></span></div>
      <p class="kind">${w.kind}</p>
      <p>${w.desc}</p>
      <div class="work-foot">
        <a class="btn btn-dark" href="${w.url}" target="_blank" rel="noopener">Otwórz stronę ${arrow}</a>
        <span class="concept">Projekt koncepcyjny</span>
      </div>
    </div>
  </article>`).join('')+(grid.dataset.cta==='more'?`
  <article class="cta-card half rv">
    <div><h3>I jeszcze ${WORKS.length-LIMIT} projekty</h3><p>Przewozy z lotniska, firma budowlana, gabinet fizjoterapii i sklep z plecakami. Wszystkie obejrzysz na żywo.</p></div>
    <a class="btn btn-primary btn-hero" href="realizacje.html">Zobacz wszystkie</a>
  </article>`:grid.dataset.cta==='no'?'':`
  <article class="cta-card rv">
    <div><h3>Tu może być Twoja firma</h3><p>Warsztat, salon, gabinet, pensjonat albo sklep. Opowiedz mi o swojej firmie, a zrobię stronę, która do niej pasuje.</p></div>
    <a class="btn btn-primary btn-hero" href="kontakt.html">Zapytaj o wycenę</a>
  </article>`);
const lio=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){load(e.target,e.target.dataset.url);lio.unobserve(e.target)}}),{rootMargin:'300px'});
grid.querySelectorAll('.live').forEach(b=>lio.observe(b));
// touch screens: the preview is not scrollable there (it would trap page scroll), a tap opens the site
grid.querySelectorAll('.work-shot').forEach(s=>s.addEventListener('click',()=>{if(!matchMedia('(hover:hover) and (pointer:fine)').matches)window.open(s.dataset.url,'_blank','noopener')}));
document.querySelectorAll('.filters .pill-sm').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('.filters .pill-sm').forEach(x=>x.setAttribute('aria-pressed',x===b));
  const f=b.dataset.f; grid.querySelectorAll('.work').forEach(c=>{c.hidden=!(f==='all'||c.dataset.cat===f)});grid.querySelectorAll('.work:not([hidden]) .live').forEach(fit);
}));
}

// mobile menu
const menuBtn=document.querySelector('.menu-btn'), mm=document.getElementById('mobile-menu');
function setMenu(open){document.body.classList.toggle('menu-open',open);menuBtn.setAttribute('aria-expanded',open);menuBtn.setAttribute('aria-label',open?'Zamknij menu':'Otwórz menu');mm.setAttribute('aria-hidden',!open);document.body.style.overflow=open?'hidden':''}
menuBtn.addEventListener('click',()=>setMenu(!document.body.classList.contains('menu-open')));
mm.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>setMenu(false)));
document.addEventListener('keydown',e=>{if(e.key==='Escape')setMenu(false)});

// scroll reveal
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.12});
document.querySelectorAll('.rv').forEach(el=>io.observe(el));

// active nav: current page
const page=document.body.dataset.page;
document.querySelectorAll('[data-nav]').forEach(a=>{if(a.dataset.nav===page)a.setAttribute('aria-current','page')});

// tagline word reveal
const rl=document.getElementById('reveal');
if(rl){
rl.innerHTML=rl.textContent.trim().split(/\s+/).map(w=>`<span class="w">${w}</span>`).join(' ');
const words=[...rl.querySelectorAll('.w')]; let ticking=false;
function upd(){const line=innerHeight*.72;words.forEach(w=>w.classList.toggle('on',w.getBoundingClientRect().top<line));ticking=false}
addEventListener('scroll',()=>{if(!ticking){ticking=true;requestAnimationFrame(upd)}},{passive:true});upd();
}

// package preselect from ?pakiet=
const pkgSel=document.getElementById('pkg');
const pq=new URLSearchParams(location.search).get('pakiet');
if(pkgSel&&pq){[...pkgSel.options].forEach(o=>{if(o.text===pq)pkgSel.value=o.text})}

// form
const form=document.getElementById('form'), status=document.getElementById('form-status');
if(form){
function setErr(el,msg){el.setAttribute('aria-invalid',!!msg);const e=el.parentElement.querySelector('.err');if(e)e.textContent=msg||''}
form.addEventListener('submit',e=>{
  e.preventDefault(); const f=form.elements; let ok=true;
  const n=f.name.value.trim(); setErr(f.name,n?'':'Wpisz swoje imię.'); if(!n) ok=false;
  const em=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.value.trim()); setErr(f.email,em?'':'Wpisz poprawny adres e-mail, np. jan@firma.pl.'); if(!em) ok=false;
  const m=f.msg.value.trim().length>=10; setErr(f.msg,m?'':'Napisz choć kilka słów o swojej firmie.'); if(!m) ok=false;
  if(!ok){status.textContent='Popraw zaznaczone pola i wyślij jeszcze raz.';return}
  const body=`Imię: ${f.name.value}\nE-mail: ${f.email.value}\nFirma: ${f.company.value}\nPakiet: ${f.pkg.value}\n\n${f.msg.value}`;
  location.href=`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Zapytanie o stronę: '+(f.company.value||f.name.value))}&body=${encodeURIComponent(body)}`;
  status.textContent='Otwieram Twoją pocztę z gotową wiadomością. Wystarczy kliknąć „Wyślij”.';
});
}

// cursor trail: smooth cobalt comet with a few fine sparks (mouse/trackpad only, off for reduced motion)
(function(){
if(!matchMedia('(hover:hover) and (pointer:fine)').matches||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
const cv=document.createElement('canvas');cv.className='spark-canvas';cv.setAttribute('aria-hidden','true');document.body.appendChild(cv);
const cx=cv.getContext('2d');let W,H;
function size(){const d=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;cv.width=W*d;cv.height=H*d;cx.setTransform(d,0,0,d,0,0)}
size();addEventListener('resize',size);
const N=22,pts=[];let tx=-200,ty=-200,hx=-200,hy=-200,active=false,running=false,idle=0;const sparks=[];
addEventListener('mousemove',e=>{tx=e.clientX;ty=e.clientY;
  if(!active){hx=tx;hy=ty;pts.length=0;active=true}
  idle=0;
  if(Math.random()<.22)sparks.push({x:tx,y:ty,vx:(Math.random()-.5)*.6,vy:(Math.random()-.5)*.6,life:1,r:.8+Math.random()*1.1});
  if(!running){running=true;requestAnimationFrame(tick)}
},{passive:true});
document.addEventListener('mouseleave',()=>{active=false});
function tick(){
  cx.clearRect(0,0,W,H);
  // head follows the pointer with easing, tail follows the head
  hx+=(tx-hx)*.35;hy+=(ty-hy)*.35;
  if(active){pts.unshift({x:hx,y:hy});if(pts.length>N)pts.pop()}else if(pts.length)pts.pop();
  idle++; if(idle>2&&pts.length>1){pts.pop()}
  if(pts.length>2){cx.lineCap='round';cx.lineJoin='round';
    for(let i=1;i<pts.length;i++){const k=1-i/pts.length,a=pts[i-1],b=pts[i];
      cx.strokeStyle=`rgba(110,118,255,${.85*k})`;cx.lineWidth=.6+3*k;cx.beginPath();cx.moveTo(a.x,a.y);cx.lineTo(b.x,b.y);cx.stroke()}}
  if(pts.length>1){const g=cx.createRadialGradient(pts[0].x,pts[0].y,0,pts[0].x,pts[0].y,14);g.addColorStop(0,'rgba(140,146,255,.45)');g.addColorStop(1,'rgba(140,146,255,0)');cx.fillStyle=g;cx.beginPath();cx.arc(pts[0].x,pts[0].y,14,0,7);cx.fill()}
  for(let i=sparks.length-1;i>=0;i--){const p=sparks[i];p.x+=p.vx;p.y+=p.vy;p.life-=.03;if(p.life<=0){sparks.splice(i,1);continue}
    cx.fillStyle=`rgba(160,166,255,${.9*p.life})`;cx.beginPath();cx.arc(p.x,p.y,p.r,0,7);cx.fill()}
  if(pts.length>1||sparks.length)requestAnimationFrame(tick);else{running=false;cx.clearRect(0,0,W,H)}
}
})();

// ---------- micro-interactions ----------
(function(){
const fine=matchMedia('(hover:hover) and (pointer:fine)').matches;
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;

// reading progress bar
const bar=document.createElement('div');bar.className='progress';bar.setAttribute('aria-hidden','true');document.body.appendChild(bar);
let pt=false;function prog(){const h=document.documentElement.scrollHeight-innerHeight;bar.style.transform=`scaleX(${h>0?Math.min(1,scrollY/h):0})`;pt=false}
addEventListener('scroll',()=>{if(!pt){pt=true;requestAnimationFrame(prog)}},{passive:true});addEventListener('resize',prog);prog();

// counters: prices count up when they appear
const nums=[...document.querySelectorAll('.amount strong, .teaser .price')];
function setNum(el,v){const t=[...el.childNodes].find(n=>n.nodeType===3&&/\d/.test(n.textContent));if(t)t.textContent=t.textContent.replace(/\d+/,v)}
nums.forEach(el=>{const t=[...el.childNodes].find(n=>n.nodeType===3&&/\d/.test(n.textContent));if(t)el.dataset.to=t.textContent.match(/\d+/)[0]});
if(!calm){
  nums.forEach(el=>{if(el.dataset.to)setNum(el,0)});
  const cio=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;cio.unobserve(e.target);
    const el=e.target,to=+el.dataset.to,t0=performance.now(),d=1100;
    (function step(now){const k=Math.min(1,(now-t0)/d),ease=1-Math.pow(1-k,3);setNum(el,Math.round(to*ease));if(k<1)requestAnimationFrame(step)})(t0);
  }),{threshold:.6});
  nums.forEach(el=>{if(el.dataset.to)cio.observe(el)});
}

if(!fine)return;

// spotlight following the cursor on cards
function bindGlow(el){el.classList.add('glow');el.addEventListener('pointermove',e=>{const r=el.getBoundingClientRect();el.style.setProperty('--mx',(e.clientX-r.left)+'px');el.style.setProperty('--my',(e.clientY-r.top)+'px')})}
document.querySelectorAll('.plan,.inc,.feature,.teaser,.step,.work,.cta-card').forEach(bindGlow);

if(calm)return;

// magnetic buttons
document.querySelectorAll('.btn-primary,.btn-hero,.btn-dark').forEach(b=>{
  b.addEventListener('pointermove',e=>{const r=b.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);b.style.transform=`translate(${dx*.18}px,${dy*.3}px)`});
  b.addEventListener('pointerleave',()=>{b.style.transform=''});
});

// gentle 3D tilt on work cards (stops while the cursor is inside the live preview)
document.querySelectorAll('.work').forEach(c=>{
  c.classList.add('tilt');
  const reset=()=>{c.style.transform=''};
  c.addEventListener('pointermove',e=>{if(e.target.closest('.work-shot'))return reset();const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;c.style.transform=`perspective(1200px) translateY(-4px) rotateX(${(-y*4).toFixed(2)}deg) rotateY(${(x*5).toFixed(2)}deg)`});
  c.addEventListener('pointerleave',reset);
  const shot=c.querySelector('.work-shot');if(shot)shot.addEventListener('pointerenter',reset);
});
})();
