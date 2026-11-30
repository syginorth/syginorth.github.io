const CONTACT_EMAIL = "hardek.blanka@gmail.com";

const WORKS = [
  {name:"Słój", kind:"Stolarz, meble na wymiar", city:"Nowy Sącz", cat:"uslugi", id:"strona-3", url:"https://syginorth.github.io/strona-3/",
   desc:"Kuchnie, szafy i schody z litego drewna. Bezpłatny pomiar i orientacyjna cena w kilku kliknięciach."},
  {name:"Forhend", kind:"Klub i akademia tenisowa", city:"Wrocław", cat:"zdrowie", id:"strona-2", url:"https://syginorth.github.io/strona-2/",
   desc:"Treningi dla dzieci i dorosłych, grupa wyczynowa i rezerwacja kortów."},
  {name:"Grań", kind:"Odzież górska", city:"Nowy Targ", cat:"sklep", id:"strona-4", url:"https://syginorth.github.io/strona-4/",
   desc:"Sklep szwalni odzieży do biegania po górach. Mocne zdjęcia, jedno hasło, prosta ścieżka zakupu."},
  {name:"NOCTIS", kind:"Studio detailingu", city:"Kraków", cat:"uslugi", id:"detailing", url:"https://syginorth.github.io/detailing/",
   desc:"Czarno złota strona premium z suwakiem przed i po, usługami z cenami i formularzem rezerwacji."},
  {name:"Syk", kind:"Marka napoju", city:"Landing produktu", cat:"sklep", id:"soda", url:"https://syginorth.github.io/larp-stronki/soda/",
   desc:"Interaktywna puszka 3D, zmiana smaku z animacją i koszyk. Pokaz, ile da się zrobić na jednej stronie."},
  {name:"Halny Transfer", kind:"Przewozy z lotniska", city:"Zakopane", cat:"uslugi", id:"halny-transfer", url:"https://syginorth.github.io/halny-transfer/",
   desc:"Formularz wyceny przejazdu od razu na pierwszym ekranie. Klient wpisuje skąd i dokąd, zanim zdąży się rozmyślić."},
  {name:"Pion", kind:"Firma budowlana", city:"Łódź", cat:"uslugi", id:"pion-budowlana", url:"https://syginorth.github.io/pion-budowlana/",
   desc:"Rodzinna firma, ostatnie budowy w galerii i kalkulator kosztu domu."},
  {name:"Pogłos", kind:"Studio nagrań podcastów", city:"Łódź", cat:"uslugi", id:"poglos-studio", url:"https://syginorth.github.io/poglos-studio/",
   desc:"Ciemny interfejs jak odtwarzacz muzyki, wolne terminy i rezerwacja sesji."},
  {name:"Sosna", kind:"Fizjoterapia i pilates", city:"Gdynia", cat:"zdrowie", id:"sosna-pracownia-ruchu", url:"https://syginorth.github.io/sosna-pracownia-ruchu/",
   desc:"Spokojna strona gabinetu: plan terapii, grafik zajęć z wolnymi miejscami, zespół i cennik."},
  {name:"Wierchy Outdoor", kind:"Manufaktura plecaków", city:"Nowy Targ", cat:"sklep", id:"wierchy-outdoor", url:"https://syginorth.github.io/wierchy-outdoor/",
   desc:"Mini sklep z konfiguratorem plecaka, koszykiem i kodem rabatowym."}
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
    <a class="work-shot" href="${w.url}" target="_blank" rel="noopener" aria-label="Otwórz stronę ${w.name}">
      <span class="live" data-w="1440" data-url="${w.url}"><iframe title="Podgląd strony ${w.name}" tabindex="-1" aria-hidden="true" loading="lazy"></iframe><span class="loading">Wczytuję stronę…</span></span>
    </a>
    <div class="work-body">
      <div class="work-top"><h3>${w.name}</h3><span style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${i<5?'<span class="badge" style="background:var(--ink);color:#fff">Wyróżniona</span>':''}<span class="badge">${w.city}</span></span></div>
      <p class="kind">${w.kind}</p>
      <p>${w.desc}</p>
      <div class="work-foot">
        <a class="btn btn-dark" href="${w.url}" target="_blank" rel="noopener">Zobacz na żywo ${arrow}</a>
        <span class="concept">Projekt koncepcyjny</span>
      </div>
    </div>
  </article>`).join('')+(grid.dataset.cta==='more'?`
  <article class="cta-card half rv">
    <div><h3>I jeszcze ${WORKS.length-LIMIT} realizacji</h3><p>Przewozy, budowlanka, studio nagrań, gabinet fizjoterapii i sklep z plecakami. Wszystkie do obejrzenia na żywo.</p></div>
    <a class="btn btn-primary btn-hero" href="realizacje.html">Zobacz wszystkie</a>
  </article>`:grid.dataset.cta==='no'?'':`
  <article class="cta-card rv">
    <div><h3>Tu może być Twoja firma</h3><p>Warsztat, salon, gabinet, pensjonat czy sklep. Pokaż mi, czym się zajmujesz, a zaprojektuję stronę w Twoim stylu.</p></div>
    <a class="btn btn-primary btn-hero" href="kontakt.html">Wyceń swoją stronę</a>
  </article>`);
const lio=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){load(e.target,e.target.dataset.url);lio.unobserve(e.target)}}),{rootMargin:'300px'});
grid.querySelectorAll('.live').forEach(b=>lio.observe(b));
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
  const m=f.msg.value.trim().length>=10; setErr(f.msg,m?'':'Napisz kilka słów o firmie, minimum 10 znaków.'); if(!m) ok=false;
  if(!ok){status.textContent='Popraw zaznaczone pola i wyślij ponownie.';return}
  const body=`Imię: ${f.name.value}\nE-mail: ${f.email.value}\nFirma: ${f.company.value}\nPakiet: ${f.pkg.value}\n\n${f.msg.value}`;
  location.href=`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Zapytanie o stronę: '+(f.company.value||f.name.value))}&body=${encodeURIComponent(body)}`;
  status.textContent='Otwieram Twój program pocztowy z gotową wiadomością. Wystarczy kliknąć „Wyślij”.';
});
}
