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

// cursor trail: blue sparkles following the mouse (mouse/trackpad only, off for reduced motion)
(function(){
if(!matchMedia('(hover:hover) and (pointer:fine)').matches||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
const cv=document.createElement('canvas');cv.className='spark-canvas';cv.setAttribute('aria-hidden','true');document.body.appendChild(cv);
const cx=cv.getContext('2d');let W,H,dpr;
function size(){dpr=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;cv.width=W*dpr;cv.height=H*dpr;cx.setTransform(dpr,0,0,dpr,0,0)}
size();addEventListener('resize',size);
// pre-rendered glow sprites
function sprite(c){const s=document.createElement('canvas');s.width=s.height=64;const g=s.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'#fff');r.addColorStop(.18,c);r.addColorStop(1,'rgba(73,79,223,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return s}
const SPR=[sprite('#494fdf'),sprite('#6b72ff'),sprite('#9fa4ff'),sprite('#4fb3ff')];
const trail=[],parts=[];let mx=-99,my=-99,last=0,running=false;
addEventListener('mousemove',e=>{
  const dx=e.clientX-mx,dy=e.clientY-my,d=Math.hypot(dx,dy);mx=e.clientX;my=e.clientY;
  trail.push({x:mx,y:my,t:performance.now()});
  const n=Math.min(4,1+(d/12|0));
  for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,v=.3+Math.random()*1.4;
    parts.push({x:mx-dx*Math.random(),y:my-dy*Math.random(),vx:Math.cos(a)*v-dx*.04,vy:Math.sin(a)*v-dy*.04+.2,life:1,decay:.012+Math.random()*.02,s:6+Math.random()*12,spr:SPR[Math.random()*SPR.length|0],star:Math.random()<.35,rot:Math.random()*Math.PI})}
  if(parts.length>220)parts.splice(0,parts.length-220);
  if(!running){running=true;requestAnimationFrame(tick)}
},{passive:true});
document.addEventListener('mouseleave',()=>{mx=my=-99});
function star(x,y,r,rot,al){cx.save();cx.translate(x,y);cx.rotate(rot);cx.globalAlpha=al;cx.fillStyle='#fff';cx.beginPath();
  for(let i=0;i<4;i++){cx.rotate(Math.PI/2);cx.moveTo(0,0);cx.quadraticCurveTo(r*.12,r*.12,0,r);cx.quadraticCurveTo(-r*.12,r*.12,0,0)}cx.fill();cx.restore()}
function tick(now){
  cx.clearRect(0,0,W,H);
  while(trail.length&&now-trail[0].t>260)trail.shift();
  if(trail.length>1){cx.lineCap='round';cx.lineJoin='round';
    for(let i=1;i<trail.length;i++){const p=trail[i-1],q=trail[i],k=1-(now-q.t)/260;
      cx.strokeStyle=`rgba(107,114,255,${.55*k})`;cx.lineWidth=1+5*k;cx.beginPath();cx.moveTo(p.x,p.y);cx.lineTo(q.x,q.y);cx.stroke()}}
  cx.globalCompositeOperation='lighter';
  for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.x+=p.vx;p.y+=p.vy;p.vx*=.96;p.vy=p.vy*.96+.03;p.life-=p.decay;p.rot+=.05;
    if(p.life<=0){parts.splice(i,1);continue}
    const s=p.s*p.life;cx.globalAlpha=p.life;cx.drawImage(p.spr,p.x-s,p.y-s,s*2,s*2);
    if(p.star)star(p.x,p.y,s*.7,p.rot,p.life*.9)}
  cx.globalAlpha=1;cx.globalCompositeOperation='source-over';
  if(parts.length||trail.length)requestAnimationFrame(tick);else{running=false;cx.clearRect(0,0,W,H)}
}
})();
