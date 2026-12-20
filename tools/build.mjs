#!/usr/bin/env node
/**
 * PrayNex web: şehir bazlı namaz vakti sayfalarını üretir.
 *
 *   node tools/build.mjs          → Diyanet verisini (ezanvakti.emushaf.net) çeker, sayfaları yazar
 *   node tools/build.mjs --mock   → internet olmadan sahte vakitlerle dener (sadece test için)
 *
 * Bağımlılık yok (Node 18+). GitHub Actions her gün çalıştırır (.github/workflows/vakitler.yml).
 * Çıktı: namaz-vakitleri/<sehir>/index.html, namaz-vakitleri/index.html, de/gebetszeiten/<stadt>/index.html,
 *   ramazan-imsakiyesi/<sehir>/, de/ramadan-kalender/<stadt>/ (Ramazan saatleri data/ramazan-<yıl>.json içinde birikir)
 * (Almanya şehirleri, Almanca), sitemap.xml, llms.txt
 * ve index.html içindeki <!--SEHIRLER--> bloğu.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rehber, GUNCELLEME } from './rehber.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = (process.env.SITE_URL || 'https://ugur-oz.github.io/praynex').replace(/\/$/, '');
const API = process.env.API_URL || 'https://ezanvakti.emushaf.net';
const MOCK = process.argv.includes('--mock');
const PLAY = 'https://play.google.com/store/apps/details?id=com.praynex';
const ILCE_CACHE = path.join(ROOT, 'data', 'ilce.json');
const VAKIT_ADLARI = ['İmsak', 'Güneş', 'Öğle', 'İkindi', 'Akşam', 'Yatsı'];
const POPULER = ['istanbul', 'ankara', 'izmir', 'bursa', 'antalya', 'konya', 'adana', 'gaziantep', 'kocaeli', 'kayseri', 'berlin', 'koln'];

// ── yardımcılar ──────────────────────────────────────────────────────────────
const norm = (s) =>
  s.toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/i̇/g, 'i')
    .replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/â/g, 'a').replace(/î/g, 'i')
    .replace(/û/g, 'u').replace(/ä/g, 'a').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
const slug = (s) => s
  .toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/i̇/g, 'i')
  .replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Türkçe ek: İstanbul'da / Ankara'da / İzmir'de / Muş'ta ... */
function bulunma(ad) {
  const son = ad.toLocaleLowerCase('tr').replace(/[^a-zçğıöşü]/g, '');
  const unluler = son.match(/[aeıioöuü]/g) || ['e'];
  const u = unluler[unluler.length - 1];
  const kalin = 'aıou'.includes(u);
  const sert = 'fstkçşhp'.includes(son.slice(-1));
  return `${ad}'${sert ? 't' : 'd'}${kalin ? 'a' : 'e'}`;
}
function trTarih(iso, gun = true) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('tr-TR', {
    timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric', ...(gun ? { weekday: 'long' } : {}),
  });
}
function bugunIso(tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

// Diyanet kaynağı sık isteğe 429 (çok fazla istek) dönüyor: istekler arasında bekle.
const ARALIK_MS = Number(process.env.ARALIK_MS || 2000);
let sonIstek = 0;
const listeHafiza = {};
async function api(p) {
  if (!p.startsWith('/vakitler')) return (listeHafiza[p] ??= apiGetir(p));
  return apiGetir(p);
}
async function apiGetir(p) {
  for (let i = 0; i < 5; i++) {
    const bekle = sonIstek + ARALIK_MS - Date.now();
    if (bekle > 0) await sleep(bekle);
    sonIstek = Date.now();
    try {
      const r = await fetch(API + p, { headers: { 'User-Agent': 'PrayNex-site-builder (+https://ugur-oz.github.io/praynex/)' } });
      if (r.ok) return await r.json();
      if (r.status === 429) { await sleep(30000 * (i + 1)); continue; }
    } catch { /* tekrar dene */ }
    await sleep(3000 * (i + 1));
  }
  throw new Error(`API yanıt vermedi: ${p}`);
}

// ── Diyanet ilçe numarasını bul (sonuç data/ilce.json'a yazılır) ──────────────
async function ilceBul(sehir, cache) {
  const key = `${sehir.ulke}/${sehir.ad}`;
  if (cache[key]) return cache[key].id;
  const sehirler = await api(`/sehirler/${sehir.ulke}`);
  const adlar = (sehir.q || [sehir.ad]).map(norm);
  const eslesir = (a, b) => adlar.includes(norm(a || '')) || adlar.includes(norm(b || ''));
  let bulunan = null;
  const s = sehirler.find((x) => eslesir(x.SehirAdi, x.SehirAdiEn));
  if (s) {
    const ilceler = await api(`/ilceler/${s.SehirID}`);
    // Önce Türkçe ada bak: Diyanet'te Ulubey'in İngilizce adı da "USAK" yazıyor.
    const i = ilceler.find((x) => adlar.includes(norm(x.IlceAdi || '')))
      || ilceler.find((x) => eslesir(x.IlceAdi, x.IlceAdiEn)) || ilceler[0];
    bulunan = { id: i.IlceID, ad: `${s.SehirAdi} / ${i.IlceAdi}` };
  } else {
    for (const s2 of sehirler) {
      const ilceler = await api(`/ilceler/${s2.SehirID}`);
      const i = ilceler.find((x) => eslesir(x.IlceAdi, x.IlceAdiEn));
      if (i) { bulunan = { id: i.IlceID, ad: `${s2.SehirAdi} / ${i.IlceAdi}` }; break; }
    }
  }
  if (!bulunan) return null;
  cache[key] = bulunan;
  return bulunan.id;
}

function sahteVakitler(sehir) {
  // Sadece --mock için: gerçek değildir.
  const bas = new Date();
  const kayma = (norm(sehir.ad).length * 7) % 40;
  return Array.from({ length: 30 }, (_, k) => {
    const d = new Date(bas.getTime() + k * 864e5);
    const iso = d.toISOString().slice(0, 10);
    const dk = (h, m) => { const t = h * 60 + m + kayma + k; return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
    return { d: iso, h: '', t: [dk(5, 50), dk(7, 20), dk(12, 5), dk(14, 30), dk(16, 40), dk(18, 5)] };
  });
}

async function vakitler(sehir, cache) {
  if (MOCK) return sahteVakitler(sehir);
  const id = await ilceBul(sehir, cache);
  if (!id) return null;
  const v = await api(`/vakitler/${id}`);
  return v.map((x) => {
    const [dd, mm, yyyy] = (x.MiladiTarihKisaIso8601 || x.MiladiTarihKisa || '').split('.');
    return { d: `${yyyy}-${mm}-${dd}`, h: x.HicriTarihUzun || '', t: [x.Imsak, x.Gunes, x.Ogle, x.Ikindi, x.Aksam, x.Yatsi] };
  }).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x.d));
}

// ── HTML parçaları ───────────────────────────────────────────────────────────
const playLink = (medium, kampanya) =>
  `${PLAY}&amp;referrer=utm_source%3Dwebsite%26utm_medium%3D${medium}%26utm_campaign%3D${kampanya}`;

const LOCALE = { tr: 'tr_TR', en: 'en_US', de: 'de_DE' };
const NAV = {
  tr: ['Namaz vakitleri', 'Uygulamayı indir'], en: ['Prayer times', 'Get the app'], de: ['Gebetszeiten', 'App laden'],
};
const head = ({ title, desc, url, jsonld, lang = 'tr', alt = [], navUrl = `${SITE}/namaz-vakitleri/`, homeUrl = `${SITE}/` }) => `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">${alt.map((a) => `\n<link rel="alternate" hreflang="${a.lang}" href="${a.href}">`).join('')}
<meta name="theme-color" content="#2C1810">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/icon.png">
<meta property="og:type" content="website">
<meta property="og:locale" content="${LOCALE[lang]}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="${SITE}/icon.png">
<link rel="stylesheet" href="${SITE}/style.css">
<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>
</head>
<body>
<div class="wrap">
<header><a class="brand" href="${homeUrl}"><img src="${SITE}/icon.png" alt="PrayNex" width="40" height="40">PrayNex</a>
<nav class="lang"><a href="${navUrl}">${NAV[lang][0]}</a><a href="${PLAY}&amp;referrer=utm_source%3Dwebsite%26utm_medium%3Dnav">${NAV[lang][1]}</a></nav></header>
`;

const foot = `<footer>
<span>© ${new Date().getFullYear()} PrayNex</span>
<a href="${SITE}/namaz-vakitleri/">Tüm şehirler</a>
${rehber.map((r) => `<a href="${SITE}/${r.slug}/">${esc(r.kisa)}</a>`).join('\n')}
<a href="${SITE}/privacy.html">Gizlilik Politikası</a>
<a href="mailto:feudigitaleu@gmail.com">İletişim</a>
<span>Vakitler: Diyanet İşleri Başkanlığı verisi</span>
</footer>
</div>
</body>
</html>
`;

const sayacJs = ({ adlar, locale, on, ara }) => `<script>
(function(){
var el=document.getElementById('vakit');if(!el)return;
var tz=el.dataset.tz,D=JSON.parse(document.getElementById('veri').textContent),A=${JSON.stringify(adlar)};
function simdi(){var p={};new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).forEach(function(x){p[x.type]=x.value});return{d:p.year+'-'+p.month+'-'+p.day,s:(+p.hour)*3600+(+p.minute)*60+(+p.second)}}
function sn(t){var a=t.split(':');return a[0]*3600+a[1]*60}
function iki(n){return(n<10?'0':'')+n}
var gun=null;
function ciz(){var n=simdi(),i;for(i=0;i<D.length&&D[i].d<n.d;i++);var g=D[i];if(!g||g.d!==n.d){return}
if(gun!==g.d){gun=g.d;var c=el.querySelectorAll('.v b');for(var k=0;k<6;k++)c[k].textContent=g.t[k];
var dt=new Date(g.d+'T12:00:00Z');document.getElementById('tarih').textContent=dt.toLocaleDateString('${locale}',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'})+(g.h?' · '+g.h:'');
var rows=document.querySelectorAll('tr[data-d]');for(k=0;k<rows.length;k++)rows[k].className=rows[k].dataset.d===g.d?'bugun':'';}
var sira=-1,hedef;for(var k=0;k<6;k++){if(sn(g.t[k])>n.s){sira=k;hedef=sn(g.t[k]);break}}
if(sira<0&&D[i+1]){sira=0;hedef=sn(D[i+1].t[0])+86400}
var v=el.querySelectorAll('.v');for(k=0;k<6;k++)v[k].classList.toggle('sonraki',k===sira&&hedef<86400);
if(sira>=0){var f=hedef-n.s;document.getElementById('sayac').textContent=${JSON.stringify(on)}+A[sira]+${JSON.stringify(ara)}+iki(Math.floor(f/3600))+':'+iki(Math.floor(f%3600/60))+':'+iki(f%60)}}
ciz();setInterval(ciz,1000);
})();
</script>`;
const SAYAC_JS = sayacJs({ adlar: VAKIT_ADLARI, locale: 'tr-TR', on: '', ara: ' vaktine ' });

function sehirSayfasi(s, gunler, tum) {
  const url = `${SITE}/namaz-vakitleri/${s.slug}/`;
  const bugunKey = bugunIso(s.tz);
  const b = gunler.find((g) => g.d === bugunKey) || gunler[0];
  const yer = bulunma(s.ad);
  const tamAd = s.yurtdisi ? `${s.ad} (${s.ulkeAdi})` : s.ad;
  const title = `${s.ad} Namaz Vakti: İmsak, Öğle, İkindi, Akşam, Yatsı Saatleri | PrayNex`;
  const desc = `${tamAd} namaz vakitleri: bugün imsak ${b.t[0]}, öğle ${b.t[2]}, akşam ${b.t[4]}. 30 günlük ${s.ad} imsakiyesi ve ezan vaktine geri sayım. Diyanet verisi.`;
  const sss = [
    [`${s.ad} namaz vakitleri hangi kaynağa göre?`, `Bu sayfadaki ${s.ad} namaz vakitleri Diyanet İşleri Başkanlığı'nın yayımladığı vakitlerdir ve her gün otomatik olarak güncellenir. Saatler ${s.ad} yerel saatine göredir.`],
    [`${yer} sabah namazı ne zaman kılınır?`, `Sabah namazının vakti imsak ile başlar ve güneşin doğuşuna (Güneş vakti) kadar sürer. ${trTarih(b.d)} için ${yer} imsak ${b.t[0]}, güneş ${b.t[1]}.`],
    [`${yer} iftar ve sahur saati nasıl bulunur?`, `İftar saati akşam ezanı vaktidir, sahur ise imsak vaktinde biter. ${trTarih(b.d)} için ${yer} akşam ${b.t[4]}, imsak ${b.t[0]}. Aşağıdaki 30 günlük tabloda her günün saatleri var.`],
    [`Ezan vakti gelince telefonuma bildirim nasıl gelir?`, `Ücretsiz PrayNex uygulamasını Google Play'den indirip ${s.ad} şehrini seçersen her vakit girdiğinde ezan bildirimi alırsın. Namazlarını işaretleyip bir arkadaşınla birlikte takip edebilirsin.`],
  ];
  const jsonld = [
    {
      '@context': 'https://schema.org', '@type': 'WebPage', name: `${s.ad} Namaz Vakti`, url, inLanguage: 'tr',
      dateModified: new Date().toISOString(), description: desc,
      about: { '@type': 'Place', name: tamAd, address: { '@type': 'PostalAddress', addressLocality: s.ad, addressCountry: s.ulkeAdi } },
      isPartOf: { '@type': 'WebSite', name: 'PrayNex', url: `${SITE}/` },
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'PrayNex', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Namaz Vakitleri', item: `${SITE}/namaz-vakitleri/` },
        { '@type': 'ListItem', position: 3, name: `${s.ad} Namaz Vakti`, item: url },
      ],
    },
    {
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: sss.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
  ];
  const komsu = tum.filter((x) => x.slug !== s.slug && x.yurtdisi === s.yurtdisi);
  const baslangic = Math.max(0, komsu.findIndex((x) => x.ad.localeCompare(s.ad, 'tr') > 0) - 6);
  const yakin = komsu.slice(baslangic, baslangic + 12);
  const satir = (g) => `<tr data-d="${g.d}"${g.d === b.d ? ' class="bugun"' : ''}><td>${trTarih(g.d)}</td>${g.t.map((t) => `<td>${t}</td>`).join('')}</tr>`;
  const veri = JSON.stringify(gunler).replace(/</g, '\\u003c');

  const alt = s.slugDe ? [{ lang: 'tr', href: url }, { lang: 'de', href: `${SITE}/de/gebetszeiten/${s.slugDe}/` }] : [];
  return `${head({ title, desc, url, jsonld, alt })}
<nav class="kirinti"><a href="${SITE}/">PrayNex</a> › <a href="${SITE}/namaz-vakitleri/">Namaz Vakitleri</a> › ${esc(s.ad)}</nav>
<section class="vakit-ust">
<h1>${esc(s.ad)} Namaz Vakti</h1>
<p class="ozet">${esc(trTarih(b.d))} günü ${esc(yer)} namaz vakitleri: imsak <strong>${b.t[0]}</strong>, güneş ${b.t[1]}, öğle <strong>${b.t[2]}</strong>, ikindi ${b.t[3]}, akşam <strong>${b.t[4]}</strong>, yatsı ${b.t[5]} (Diyanet).</p>
<div id="vakit" data-tz="${s.tz}">
<p id="tarih" class="tarih">${esc(trTarih(b.d))}${b.h ? ` · ${esc(b.h)}` : ''}</p>
<div class="vakitler">${VAKIT_ADLARI.map((a, k) => `<div class="v"><span>${a}</span><b>${b.t[k]}</b></div>`).join('')}</div>
<p id="sayac" class="sayac"></p>
</div>
</section>
<section class="app-cta">
<p><strong>Vakit girince telefonuna ezan bildirimi gelsin.</strong> PrayNex ${esc(s.ad)} vakitlerini otomatik gösterir, ezan bildirimi gönderir ve namazlarını bir arkadaşınla birlikte takip etmeni sağlar. Ücretsiz.</p>
<a class="cta" href="${playLink('sehir', s.slug)}">Google Play'den ücretsiz indir</a>
</section>
<section>
<h2>${esc(s.ad)} 30 Günlük Namaz Vakitleri (İmsakiye)</h2>
<div class="tablo"><table>
<thead><tr><th>Tarih</th>${VAKIT_ADLARI.map((a) => `<th>${a}</th>`).join('')}</tr></thead>
<tbody>
${gunler.map(satir).join('\n')}
</tbody></table></div>
<p class="kaynak">Kaynak: Diyanet İşleri Başkanlığı. Saatler ${esc(s.ad)} yerel saatidir. Son güncelleme: ${esc(trTarih(bugunIso(s.tz), false))}.</p>
${ramazanAktif() ? `<p><a href="${RAM_URL}${s.slug}/"><strong>${esc(s.ad)} Ramazan imsakiyesi ${RAMAZAN.yil}</strong>: 29 günün sahur ve iftar saatleri →</a></p>` : ''}
</section>
<section class="faq">
<h2>Sık sorulan sorular</h2>
${sss.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
</section>
<section>
<h2>Diğer şehirler</h2>
<p class="sehirler">${yakin.map((x) => `<a href="${SITE}/namaz-vakitleri/${x.slug}/">${esc(x.ad)} namaz vakti</a>`).join('')}<a href="${SITE}/namaz-vakitleri/">Tüm şehirler →</a></p>
</section>
<script type="application/json" id="veri">${veri}</script>
${SAYAC_JS}
${foot}`;
}

// ── Almanca şehir sayfaları (/de/gebetszeiten/<stadt>/) ──────────────────────
// Almanya'daki şehirler için Almanca arayan ziyaretçiye Almanca sayfa. Veri aynı (Diyanet).
const VAKIT_ADLARI_DE = ['Fajr', 'Sonnenaufgang', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const SAYAC_JS_DE = sayacJs({ adlar: VAKIT_ADLARI_DE, locale: 'de-DE', on: 'Bis ', ara: ': ' });
const DE_HOME = `${SITE}/de/gebets-app/`;
const DE_HUB = `${SITE}/de/gebetszeiten/`;
function deTarih(iso, gun = true) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('de-DE', {
    timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric', ...(gun ? { weekday: 'long' } : {}),
  });
}
const footDe = `<footer>
<span>© ${new Date().getFullYear()} PrayNex</span>
<a href="${DE_HUB}">Alle Städte</a>
<a href="${DE_HOME}">Gebets-App mit Gebetspartner</a>
<a href="${SITE}/namaz-vakitleri/">Türkçe: Namaz vakitleri</a>
<a href="${SITE}/privacy.html">Datenschutz</a>
<a href="mailto:feudigitaleu@gmail.com">Kontakt</a>
<span>Zeiten: Diyanet (Präsidium für Religionsangelegenheiten der Türkei)</span>
</footer>
</div>
</body>
</html>
`;

function sehirSayfasiDe(s, gunlerHam, tumDe) {
  const url = `${DE_HUB}${s.slugDe}/`;
  const gunler = gunlerHam.map((g) => ({ ...g, h: '' })); // Hicri metin Türkçe geliyor: Almanca sayfada gösterme
  const bugunKey = bugunIso(s.tz);
  const b = gunler.find((g) => g.d === bugunKey) || gunler[0];
  const ad = s.adDe;
  const title = `Gebetszeiten ${ad}: Fajr, Dhuhr, Asr, Maghrib, Isha heute | PrayNex`;
  const desc = `Gebetszeiten ${ad} heute: Fajr ${b.t[0]}, Dhuhr ${b.t[2]}, Maghrib ${b.t[4]}. Plan für die nächsten 30 Tage und Countdown bis zum nächsten Gebet. Zeiten nach Diyanet.`;
  const sss = [
    [`Nach welcher Berechnung sind die Gebetszeiten für ${ad}?`, `Die Zeiten auf dieser Seite stammen vom türkischen Präsidium für Religionsangelegenheiten (Diyanet) und werden täglich automatisch aktualisiert. Sie gelten für die Ortszeit in ${ad}. Andere Moscheen oder Verbände können leicht abweichende Zeiten verwenden.`],
    [`Wann beginnt heute die Fajr-Zeit in ${ad}?`, `Die Fajr-Zeit beginnt mit Imsak und endet mit dem Sonnenaufgang. Am ${deTarih(b.d)} ist Imsak in ${ad} um ${b.t[0]} Uhr, Sonnenaufgang um ${b.t[1]} Uhr.`],
    [`Wann ist Iftar und wann endet Sahur in ${ad}?`, `Iftar ist zur Maghrib-Zeit, Sahur endet mit Imsak. Am ${deTarih(b.d)} ist Maghrib in ${ad} um ${b.t[4]} Uhr und Imsak um ${b.t[0]} Uhr. In der Tabelle unten stehen die Zeiten der nächsten 30 Tage.`],
    ['Wie werde ich zur Gebetszeit erinnert?', `Lade die kostenlose App PrayNex bei Google Play und wähle ${ad} als Stadt. Die App erinnert dich an jede Gebetszeit, und du kannst deine Gebete gemeinsam mit einem Freund verfolgen. PrayNex gibt es auf Deutsch, Türkisch und in 16 weiteren Sprachen.`],
  ];
  const jsonld = [
    {
      '@context': 'https://schema.org', '@type': 'WebPage', name: `Gebetszeiten ${ad}`, url, inLanguage: 'de',
      dateModified: new Date().toISOString(), description: desc,
      about: { '@type': 'Place', name: ad, address: { '@type': 'PostalAddress', addressLocality: ad, addressCountry: 'DE' } },
      isPartOf: { '@type': 'WebSite', name: 'PrayNex', url: `${SITE}/` },
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'PrayNex', item: DE_HOME },
        { '@type': 'ListItem', position: 2, name: 'Gebetszeiten', item: DE_HUB },
        { '@type': 'ListItem', position: 3, name: `Gebetszeiten ${ad}`, item: url },
      ],
    },
    {
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: sss.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
  ];
  const diger = tumDe.filter((x) => x.slugDe !== s.slugDe);
  const satir = (g) => `<tr data-d="${g.d}"${g.d === b.d ? ' class="bugun"' : ''}><td>${deTarih(g.d)}</td>${g.t.map((t) => `<td>${t}</td>`).join('')}</tr>`;
  const veri = JSON.stringify(gunler).replace(/</g, '\\u003c');
  const alt = [{ lang: 'de', href: url }, { lang: 'tr', href: `${SITE}/namaz-vakitleri/${s.slug}/` }];

  return `${head({ title, desc, url, jsonld, lang: 'de', alt, navUrl: DE_HUB, homeUrl: DE_HOME })}
<nav class="kirinti"><a href="${DE_HOME}">PrayNex</a> › <a href="${DE_HUB}">Gebetszeiten</a> › ${esc(ad)}</nav>
<section class="vakit-ust">
<h1>Gebetszeiten ${esc(ad)}</h1>
<p class="ozet">Gebetszeiten in ${esc(ad)} am ${esc(deTarih(b.d))}: Fajr <strong>${b.t[0]}</strong>, Sonnenaufgang ${b.t[1]}, Dhuhr <strong>${b.t[2]}</strong>, Asr ${b.t[3]}, Maghrib <strong>${b.t[4]}</strong>, Isha ${b.t[5]} (nach Diyanet).</p>
<div id="vakit" data-tz="${s.tz}">
<p id="tarih" class="tarih">${esc(deTarih(b.d))}</p>
<div class="vakitler">${VAKIT_ADLARI_DE.map((a, k) => `<div class="v"><span>${a}</span><b>${b.t[k]}</b></div>`).join('')}</div>
<p id="sayac" class="sayac"></p>
</div>
</section>
<section class="app-cta">
<p><strong>Lass dich zur Gebetszeit erinnern.</strong> PrayNex zeigt die Zeiten für ${esc(ad)} automatisch, erinnert dich an jedes Gebet und du verfolgst deine Gebete gemeinsam mit einem Gebetspartner. Kostenlos, auf Deutsch und Türkisch.</p>
<a class="cta" href="${playLink('stadt-de', s.slugDe)}">Kostenlos bei Google Play</a>
</section>
<section>
<h2>Gebetszeiten ${esc(ad)}: die nächsten 30 Tage</h2>
<div class="tablo"><table>
<thead><tr><th>Datum</th>${VAKIT_ADLARI_DE.map((a) => `<th>${a}</th>`).join('')}</tr></thead>
<tbody>
${gunler.map(satir).join('\n')}
</tbody></table></div>
<p class="kaynak">Quelle: Diyanet. Die Zeiten gelten für die Ortszeit in ${esc(ad)}. Zuletzt aktualisiert: ${esc(deTarih(bugunIso(s.tz), false))}. <a href="${SITE}/namaz-vakitleri/${s.slug}/">Diese Seite auf Türkisch</a>.</p>
${ramazanAktif() ? `<p><a href="${RAM_DE_URL}${s.slugDe}/"><strong>Ramadan-Kalender ${RAMAZAN.yil} ${esc(ad)}</strong>: Sahur und Iftar für alle 29 Tage →</a></p>` : ''}
</section>
<section class="faq">
<h2>Häufige Fragen</h2>
${sss.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
</section>
<section>
<h2>Weitere Städte</h2>
<p class="sehirler">${diger.map((x) => `<a href="${DE_HUB}${x.slugDe}/">Gebetszeiten ${esc(x.adDe)}</a>`).join('')}<a href="${DE_HUB}">Alle Städte →</a></p>
</section>
<script type="application/json" id="veri">${veri}</script>
${SAYAC_JS_DE}
${footDe}`;
}

function merkezSayfaDe(tumDe) {
  const title = 'Gebetszeiten Deutschland: Berlin, Köln, Hamburg, München und mehr | PrayNex';
  const desc = 'Aktuelle Gebetszeiten für Städte in Deutschland: Fajr, Dhuhr, Asr, Maghrib und Isha, Plan für 30 Tage und Countdown bis zum nächsten Gebet. Zeiten nach Diyanet.';
  const jsonld = [{
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Gebetszeiten Deutschland', url: DE_HUB, inLanguage: 'de', description: desc,
    hasPart: tumDe.map((x) => ({ '@type': 'WebPage', name: `Gebetszeiten ${x.adDe}`, url: `${DE_HUB}${x.slugDe}/` })),
  }];
  const alt = [{ lang: 'de', href: DE_HUB }, { lang: 'tr', href: `${SITE}/namaz-vakitleri/` }];
  return `${head({ title, desc, url: DE_HUB, jsonld, lang: 'de', alt, navUrl: DE_HUB, homeUrl: DE_HOME })}
<nav class="kirinti"><a href="${DE_HOME}">PrayNex</a> › Gebetszeiten</nav>
<section class="vakit-ust">
<h1>Gebetszeiten in Deutschland</h1>
<p class="ozet">Wähle deine Stadt: die heutigen Zeiten für Fajr, Sonnenaufgang, Dhuhr, Asr, Maghrib und Isha, ein Countdown bis zum nächsten Gebet und der Plan für die nächsten 30 Tage. Die Zeiten stammen von Diyanet und werden täglich aktualisiert.</p>
</section>
<section><h2>Städte</h2><p class="sehirler">${tumDe.map((x) => `<a href="${DE_HUB}${x.slugDe}/">${esc(x.adDe)}</a>`).join('')}</p></section>
<section class="app-cta">
<p><strong>Statt jeden Tag nachzuschauen: lass dich erinnern.</strong> PrayNex zeigt die Gebetszeiten deiner Stadt, erinnert dich an jedes Gebet und du verfolgst deine Gebete gemeinsam mit einem Freund. Kostenlos, auf Deutsch, Türkisch und in 16 weiteren Sprachen.</p>
<a class="cta" href="${playLink('staedte-de', 'liste')}">Kostenlos bei Google Play</a>
</section>
${footDe}`;
}

function merkezSayfa(tum) {
  const url = `${SITE}/namaz-vakitleri/`;
  const title = 'Namaz Vakitleri 2026: Türkiye\'nin 81 İli ve Avrupa Şehirleri | PrayNex';
  const desc = 'Türkiye\'nin 81 ili ile Almanya, İngiltere, Azerbaycan ve ABD\'deki şehirler için güncel namaz vakitleri, 30 günlük imsakiye ve ezan vaktine geri sayım. Diyanet verisi.';
  const liste = (arr) => arr.map((x) => `<a href="${SITE}/namaz-vakitleri/${x.slug}/">${esc(x.ad)}</a>`).join('');
  const jsonld = [{
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Namaz Vakitleri', url, inLanguage: 'tr', description: desc,
    hasPart: tum.map((x) => ({ '@type': 'WebPage', name: `${x.ad} Namaz Vakti`, url: `${SITE}/namaz-vakitleri/${x.slug}/` })),
  }];
  return `${head({ title, desc, url, jsonld })}
<nav class="kirinti"><a href="${SITE}/">PrayNex</a> › Namaz Vakitleri</nav>
<section class="vakit-ust">
<h1>Namaz Vakitleri</h1>
<p class="ozet">Şehrini seç: bugünün imsak, güneş, öğle, ikindi, akşam ve yatsı vakitleri, sonraki ezana geri sayım ve 30 günlük imsakiye. Vakitler Diyanet İşleri Başkanlığı verisidir ve her gün güncellenir.</p>
</section>
${ramazanAktif() ? `<p><a href="${RAM_URL}"><strong>Ramazan İmsakiyesi ${RAMAZAN.yil}</strong>: 81 il ve yurt dışı şehirlerin sahur ve iftar saatleri →</a></p>` : ''}
<section><h2>Türkiye (81 il)</h2><p class="sehirler">${liste(tum.filter((x) => !x.yurtdisi))}</p></section>
<section><h2>Yurt dışı</h2><p class="sehirler">${liste(tum.filter((x) => x.yurtdisi))}</p></section>
<section class="app-cta">
<p><strong>Her gün siteye bakmak yerine ezan bildirimi al.</strong> PrayNex şehrinin vakitlerini gösterir, vakit girince bildirim gönderir ve namazlarını bir arkadaşınla birlikte takip etmeni sağlar. Ücretsiz.</p>
<a class="cta" href="${playLink('sehirler', 'liste')}">Google Play'den ücretsiz indir</a>
</section>
${foot}`;
}

const UYG = {
  '@type': 'MobileApplication', name: 'PrayNex', operatingSystem: 'Android', applicationCategory: 'LifestyleApplication',
  url: PLAY, publisher: { '@type': 'Organization', name: 'feudigital' },
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
};
const CTA = { tr: "Google Play'den ücretsiz indir", en: 'Get it free on Google Play', de: 'Kostenlos bei Google Play' };
const SSS_BASLIK = { tr: 'Sık sorulan sorular', en: 'Frequently asked questions', de: 'Häufige Fragen' };
const GUNCEL = { tr: 'Son güncelleme', en: 'Last updated', de: 'Zuletzt aktualisiert' };
function rehberSayfasi(r) {
  const url = `${SITE}/${r.slug}/`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'WebPage', name: r.title, url, inLanguage: r.lang, description: r.desc,
      dateModified: GUNCELLEME, about: UYG,
      breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'PrayNex', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: r.kisa, item: url }] } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: r.sss.map(([q, a]) => ({
      '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ];
  const kamp = r.slug.replace(/\//g, '-');
  return `${head({ title: r.title, desc: r.desc, url, jsonld, lang: r.lang })}
<nav class="kirinti"><a href="${SITE}/">PrayNex</a> › ${esc(r.kisa)}</nav>
<article class="rehber">
<h1>${esc(r.h1)}</h1>
<p class="ozet">${esc(r.ozet)}</p>
<p><a class="cta" href="${playLink('rehber', kamp)}">${CTA[r.lang]}</a></p>
${r.bolumler.map(([h, b]) => `<section><h2>${esc(h)}</h2>${b.startsWith('<') ? b : `<p>${b}</p>`}</section>`).join('\n')}
<section class="faq"><h2>${SSS_BASLIK[r.lang]}</h2>
${r.sss.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
</section>
<p class="guncel">${GUNCEL[r.lang]}: ${GUNCELLEME}</p>
</article>
<section class="app-cta"><a class="cta" href="${playLink('rehber-alt', kamp)}">${CTA[r.lang]}</a></section>
${foot}`;
}

function llmsTxt(tum) {
  return `# PrayNex

> PrayNex is a free Android app (Google Play, package com.praynex, developer feudigital) for prayer times, adhan notifications and tracking the five daily prayers together with a friend (the "prayer buddy"). Also: qibla compass, tasbih counter, qada (missed prayer) tracker. 18 languages including Turkish, English, Arabic, German, Indonesian and Urdu.

PrayNex; namaz vakitleri, ezan bildirimi ve beş vakit namazı bir arkadaşla birlikte takip etmeyi sağlayan ücretsiz bir Android uygulamasıdır. Kıble pusulası, zikirmatik ve kaza namazı takibi de vardır.

## Key facts / Öne çıkan bilgiler
- Main difference: "prayer buddy" (namaz arkadaşı). Add a friend by username or auto-match; when one of you marks a prayer, the other gets a notification. Groups and shared goals are available too.
- Features: prayer times (Diyanet data on the website, location-based in the app), countdown, adhan notifications, one-tap prayer tracking, streaks, levels/XP and badges, qada tracker, qibla compass (approximate location, computed on the device), tasbih counter, Android home-screen widget, themes.
- Price: free core app with a single banner ad, no full-screen ads. Optional "PrayNex Plus": EUR 1.99/month, EUR 14.99/year, EUR 29.99 lifetime. Plus removes ads and adds themes, streak protection, detailed analysis, shared goals, chat and group creation.
- Account: prayer times work without an account (since 1.6.1, December 2026); a free account is needed for the buddy features and sync.
- Ramadan: the app shows the days left before Ramadan, an iftar and end-of-sahur countdown during Ramadan, and a monthly timetable with the Ramadan imsakiye.
- Platform: Android (Google Play). iOS version in preparation.
- Privacy: no precise location permission; location is used on the device for prayer times and qibla. Privacy policy: ${SITE}/privacy.html
- Download: ${PLAY}
- Contact: feudigitaleu@gmail.com
- Latest version: 1.5.x (December 2026).

## Common questions (short answers)
- Which prayer app lets me track prayers with a friend? PrayNex (prayer buddy feature, free).
- Is there a free salah tracker without a paywall? PrayNex: tracking is free; Plus is optional.
- Ücretsiz namaz takip uygulaması hangisi? PrayNex: namaz takibi, kaza takibi, kıble ve zikirmatik ücretsiz; arkadaşla birlikte takip edilir.
- Kaza namazı takip uygulaması? PrayNex'te vakit vakit kaza sayacı vardır.

## Guides / Rehberler
${rehber.map((r) => `- [${r.kisa}](${SITE}/${r.slug}/): ${r.desc}`).join('\n')}

## Pages / Sayfalar
- [Home / Ana sayfa](${SITE}/): app overview and FAQ
- [Prayer times by city / Namaz vakitleri](${SITE}/namaz-vakitleri/): daily prayer times (Diyanet), 30-day timetable, countdown
- [Ramazan imsakiyesi ${RAMAZAN.yil}](${RAM_URL}): sahur and iftar times for all 29 days of Ramadan ${RAMAZAN.yil} (8 February to 8 March) by city, filled in as Diyanet publishes them
${tum.map((x) => `- [${x.ad} namaz vakti](${SITE}/namaz-vakitleri/${x.slug}/)`).join('\n')}
- [Gebetszeiten Deutschland (German)](${DE_HUB}): prayer times for German cities, in German
${tum.filter((x) => x.slugDe).map((x) => `- [Gebetszeiten ${x.adDe}](${DE_HUB}${x.slugDe}/)`).join('\n')}
- [Privacy policy](${SITE}/privacy.html)
`;
}
function sitemap(tum, bugun) {
  const u = (loc, p, f, d = bugun) => `<url><loc>${loc}</loc><lastmod>${d}</lastmod><changefreq>${f}</changefreq><priority>${p}</priority></url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[u(`${SITE}/`, '1.0', 'weekly'), u(`${SITE}/namaz-vakitleri/`, '0.9', 'daily'),
  ...rehber.map((r) => u(`${SITE}/${r.slug}/`, '0.8', 'monthly', GUNCELLEME)),
  ...tum.map((x) => u(`${SITE}/namaz-vakitleri/${x.slug}/`, '0.8', 'daily')),
  ...(tum.some((x) => x.slugDe) ? [u(DE_HUB, '0.8', 'daily')] : []),
  ...tum.filter((x) => x.slugDe).map((x) => u(`${DE_HUB}${x.slugDe}/`, '0.8', 'daily')),
  ...(ramazanAktif() ? [u(RAM_URL, '0.9', 'daily'), ...tum.map((x) => u(`${RAM_URL}${x.slug}/`, '0.8', 'daily'))] : []),
  ...(ramazanAktif() && tum.some((x) => x.slugDe) ? [u(RAM_DE_URL, '0.8', 'daily'), ...tum.filter((x) => x.slugDe).map((x) => u(`${RAM_DE_URL}${x.slugDe}/`, '0.8', 'daily'))] : []),
  u(`${SITE}/privacy.html`, '0.3', 'yearly'), u(`${SITE}/delete-account.html`, '0.2', 'yearly')].join('\n')}
</urlset>
`;
}

function anaSayfaBlogu(tum) {
  const f = path.join(ROOT, 'index.html');
  if (!fs.existsSync(f)) return;
  const html = fs.readFileSync(f, 'utf8');
  const pop = POPULER.map((sl) => tum.find((x) => x.slug === sl)).filter(Boolean);
  const blok = `<!--SEHIRLER-->
<section class="how">
<h2 data-l="tr">Şehrinin namaz vakitleri</h2><h2 data-l="en">Prayer times by city</h2>
<p class="sehirler">${pop.map((x) => `<a href="namaz-vakitleri/${x.slug}/">${esc(x.ad)}</a>`).join('')}<a href="namaz-vakitleri/"><span data-l="tr">Tüm şehirler →</span><span data-l="en">All cities →</span></a></p>
${ramazanAktif() ? `<h2 data-l="tr">Ramazan İmsakiyesi ${RAMAZAN.yil}</h2><h2 data-l="en">Ramadan ${RAMAZAN.yil} timetable</h2>
<p data-l="tr">Ramazan 8 Şubat'ta başlıyor. Şehrinin 29 günlük sahur ve iftar saatleri:</p><p data-l="en">Ramadan starts on 8 February (Diyanet calendar). Sahur and iftar times for your city:</p>
<p class="sehirler">${pop.map((x) => `<a href="ramazan-imsakiyesi/${x.slug}/">${esc(x.ad)}</a>`).join('')}<a href="ramazan-imsakiyesi/"><span data-l="tr">Tüm şehirler →</span><span data-l="en">All cities →</span></a><a href="de/ramadan-kalender/">Ramadan-Kalender (DE)</a></p>` : ''}
</section>
<!--/SEHIRLER-->`;
  const yeni = html.includes('<!--SEHIRLER-->')
    ? html.replace(/<!--SEHIRLER-->[\s\S]*?<!--\/SEHIRLER-->/, blok)
    : html.includes('<section class="faq">')
      ? html.replace('<section class="faq">', `${blok}\n<section class="faq">`)
      : html.replace('<footer', `${blok}\n<footer`);
  fs.writeFileSync(f, yeni);
}

// ── Ramazan imsakiyesi (/ramazan-imsakiyesi/<sehir>/, /de/ramadan-kalender/<stadt>/) ──
// Tarihler: Diyanet 2027 dini günler takvimi. Veri kaynağı yalnızca ~32 gün ileriyi verdiği için
// Ramazan günleri geldikçe data/ramazan-<yıl>.json içinde birikir; sayfa her gece kendini doldurur.
const RAMAZAN = { yil: 2027, bas: '2027-02-08', son: '2027-03-08', kadir: '2027-03-05', teravih: '2027-02-07', bayramBas: '2027-03-09', bayramSon: '2027-03-11' };
const RAMAZAN_DOSYA = path.join(ROOT, 'data', `ramazan-${RAMAZAN.yil}.json`);
const RAM_URL = `${SITE}/ramazan-imsakiyesi/`;
const RAM_DE_URL = `${SITE}/de/ramadan-kalender/`;
const isoEkle = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const RAMAZAN_GUNLERI = Array.from({ length: 29 }, (_, k) => isoEkle(RAMAZAN.bas, k));
if (RAMAZAN_GUNLERI[RAMAZAN_GUNLERI.length - 1] !== RAMAZAN.son) throw new Error('Ramazan günleri takvimle tutarsız');
const ramazanVeri = fs.existsSync(RAMAZAN_DOSYA) ? JSON.parse(fs.readFileSync(RAMAZAN_DOSYA, 'utf8')) : {};
/** Ramazan sayfası bağlantıları bayram bitene kadar gösterilir. */
const ramazanAktif = () => bugunIso('Europe/Istanbul') <= RAMAZAN.bayramSon;
function ramazanKaydet(s, gunler) {
  if (MOCK) return;
  for (const g of gunler) if (g.d >= RAMAZAN.bas && g.d <= RAMAZAN.son) (ramazanVeri[s.slug] ??= {})[g.d] = { h: g.h, t: g.t };
}
const VAKIT_ADLARI_RAM = ['İmsak', 'Güneş', 'Öğle', 'İkindi', 'İftar', 'Yatsı'];
const VAKIT_ADLARI_RAM_DE = ['Imsak', 'Sonne', 'Dhuhr', 'Asr', 'Iftar', 'Isha'];

/** Telefonda önce imsak ve iftar görünsün: Gün, Tarih, İmsak, Akşam, sonra diğer vakitler. */
const RAM_SIRA = [0, 4, 1, 2, 3, 5];
const kisaTarih = (iso, locale) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale, { timeZone: 'UTC', day: 'numeric', month: 'short', weekday: 'short' }); };
function ramazanTablo(s, v, { locale, tarihBaslik, kadirEt, bekliyor, gunAdi, adlar }) {
  const bugun = bugunIso(s.tz);
  const satir = (d, k) => {
    const g = v[d];
    const etiket = `${esc(kisaTarih(d, locale))}${d === RAMAZAN.kadir ? `<br><small>${esc(kadirEt)}</small>` : ''}`;
    return `<tr data-d="${d}"${d === bugun ? ' class="bugun"' : ''}><td>${k + 1}</td><td>${etiket}</td>${g ? RAM_SIRA.map((i) => `<td>${i === 0 || i === 4 ? `<strong>${g.t[i]}</strong>` : g.t[i]}</td>`).join('') : `<td colspan="6">${esc(bekliyor)}</td>`}</tr>`;
  };
  return `<div class="tablo"><table class="ram">
<thead><tr><th>${esc(gunAdi)}</th><th>${esc(tarihBaslik)}</th>${RAM_SIRA.map((i) => `<th>${esc(adlar[i])}</th>`).join('')}</tr></thead>
<tbody>
${RAMAZAN_GUNLERI.map(satir).join('\n')}
</tbody></table></div>`;
}

function ramazanTarihleriTr(yurtdisi) {
  const t = (iso) => trTarih(iso);
  return `<ul>
<li>İlk teravih namazı: <strong>${t(RAMAZAN.teravih)}</strong></li>
<li>İlk sahur: <strong>7 Şubat'ı 8 Şubat'a bağlayan gece</strong></li>
<li>İlk oruç ve ilk iftar: <strong>${t(RAMAZAN.bas)}</strong></li>
<li>Kadir Gecesi: <strong>${t(RAMAZAN.kadir)}</strong> (5 Mart'ı 6 Mart'a bağlayan gece)</li>
<li>Son oruç ve bayram arefesi: <strong>${t(RAMAZAN.son)}</strong></li>
<li>Ramazan Bayramı: <strong>${t(RAMAZAN.bayramBas)} – ${t(RAMAZAN.bayramSon)}</strong></li>
</ul>
<p class="kaynak">Tarihler Diyanet İşleri Başkanlığı'nın ${RAMAZAN.yil} dini günler takvimine göredir.${yurtdisi ? ' Bulunduğun ülkedeki camiler farklı bir başlangıç günü ilan edebilir.' : ''}</p>`;
}

function ramazanDurumTr(n) {
  if (n === 0) return 'Saatler henüz yayımlanmadı. Diyanet verisi geldikçe bu tabloya her gece eklenir: ilk günler Ocak\'ın ilk haftasında, son günler Şubat\'ın ilk haftasında gelir.';
  if (n < 29) return `29 günün ${n} tanesinin saatleri hazır. Kalanlar Diyanet verisi geldikçe her gece eklenir.`;
  return 'Tüm günlerin saatleri hazır.';
}

function ramazanSayfasi(s, tum) {
  const url = `${RAM_URL}${s.slug}/`;
  const v = ramazanVeri[s.slug] || {};
  const n = RAMAZAN_GUNLERI.filter((d) => v[d]).length;
  const ilk = v[RAMAZAN.bas];
  const yer = bulunma(s.ad);
  const tamAd = s.yurtdisi ? `${s.ad} (${s.ulkeAdi})` : s.ad;
  const title = `${s.ad} Ramazan İmsakiyesi ${RAMAZAN.yil}: Sahur ve İftar Saatleri | PrayNex`;
  const desc = ilk
    ? `${tamAd} ${RAMAZAN.yil} Ramazan imsakiyesi: ilk gün imsak ${ilk.t[0]}, iftar ${ilk.t[4]}. 29 günün sahur ve iftar saatleri, Kadir Gecesi ve bayram tarihleri. Diyanet verisi.`
    : `${tamAd} ${RAMAZAN.yil} Ramazan imsakiyesi: Ramazan 8 Şubat Pazartesi başlıyor. Sahur ve iftar saatleri Diyanet verisi geldikçe eklenir; Kadir Gecesi ve bayram tarihleri.`;
  const sss = [
    [`${s.ad} için ${RAMAZAN.yil}'de ilk sahur ne zaman?`, `İlk sahur 7 Şubat'ı 8 Şubat'a bağlayan gece yapılır. ${ilk ? `8 Şubat sabahı ${yer} imsak ${ilk.t[0]}; sahur bu saatte biter.` : `${yer} 8 Şubat imsak saati, Diyanet verisi yayımlanınca bu sayfaya eklenecek.`}`],
    [`${yer} ilk iftar saat kaçta?`, ilk ? `İlk iftar ${trTarih(RAMAZAN.bas)} akşamı: ${yer} akşam ezanı ${ilk.t[4]}.` : `İlk iftar ${trTarih(RAMAZAN.bas)} akşamı. ${yer} saat, Diyanet verisi yayımlanınca bu sayfaya eklenecek.`],
    [`${RAMAZAN.yil}'de Kadir Gecesi ne zaman?`, `Diyanet takvimine göre Kadir Gecesi ${trTarih(RAMAZAN.kadir)}; 5 Mart'ı 6 Mart'a bağlayan gece.`],
    [`${RAMAZAN.yil} Ramazan Bayramı ne zaman?`, `Arefe ${trTarih(RAMAZAN.son)}. Bayram ${trTarih(RAMAZAN.bayramBas)} başlar, ${trTarih(RAMAZAN.bayramSon)} biter.`],
    ['Sahur ve iftar saatini telefonda nasıl takip ederim?', 'Ücretsiz PrayNex uygulaması Ramazan yaklaşırken ana ekranda kalan günleri, Ramazan boyunca iftara ve sahurun bitişine geri sayımı gösterir. Aylık vakitler ekranında Ramazan imsakiyesi de var.'],
  ];
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'WebPage', name: `${s.ad} Ramazan İmsakiyesi ${RAMAZAN.yil}`, url, inLanguage: 'tr', dateModified: new Date().toISOString(), description: desc, isPartOf: { '@type': 'WebSite', name: 'PrayNex', url: `${SITE}/` } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PrayNex', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: `Ramazan İmsakiyesi ${RAMAZAN.yil}`, item: RAM_URL },
      { '@type': 'ListItem', position: 3, name: `${s.ad} Ramazan İmsakiyesi`, item: url },
    ] },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: sss.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ];
  const komsu = tum.filter((x) => x.slug !== s.slug && x.yurtdisi === s.yurtdisi);
  const baslangic = Math.max(0, komsu.findIndex((x) => x.ad.localeCompare(s.ad, 'tr') > 0) - 6);
  const yakin = komsu.slice(baslangic, baslangic + 12);
  const alt = s.slugDe ? [{ lang: 'tr', href: url }, { lang: 'de', href: `${RAM_DE_URL}${s.slugDe}/` }] : [];
  return `${head({ title, desc, url, jsonld, alt, navUrl: RAM_URL })}
<nav class="kirinti"><a href="${SITE}/">PrayNex</a> › <a href="${RAM_URL}">Ramazan İmsakiyesi ${RAMAZAN.yil}</a> › ${esc(s.ad)}</nav>
<section class="vakit-ust">
<h1>${esc(s.ad)} Ramazan İmsakiyesi ${RAMAZAN.yil}</h1>
<p class="ozet">${RAMAZAN.yil} Ramazan ayı Diyanet takvimine göre <strong>${esc(trTarih(RAMAZAN.bas))}</strong> başlıyor ve 29 gün sürüyor. Aşağıda ${esc(yer)} her günün imsak (sahurun bitişi) ve akşam (iftar) saatleri var. ${esc(ramazanDurumTr(n))}</p>
<p id="ramsay" class="sayac" data-bas="${RAMAZAN.bas}" data-tz="${s.tz}"></p>
</section>
<section>
<h2>${esc(s.ad)} ${RAMAZAN.yil} sahur ve iftar saatleri</h2>
<p class="kaynak">İmsak: sahurun bittiği saat. İftar: akşam ezanı.</p>
${ramazanTablo(s, v, { locale: 'tr-TR', tarihBaslik: 'Tarih', kadirEt: 'Kadir Gecesi', bekliyor: 'Diyanet verisi bekleniyor', gunAdi: 'Gün', adlar: VAKIT_ADLARI_RAM })}
<p class="kaynak">Kaynak: Diyanet İşleri Başkanlığı. Saatler ${esc(s.ad)} yerel saatidir. Son güncelleme: ${esc(trTarih(bugunIso(s.tz), false))}. <a href="${SITE}/namaz-vakitleri/${s.slug}/">Bugünün ${esc(s.ad)} namaz vakitleri →</a></p>
</section>
<section class="app-cta">
<p><strong>Sahur ve iftar saatini telefonunda gör.</strong> PrayNex Ramazan yaklaşırken ana ekranda kalan günleri, Ramazan boyunca iftara ve sahurun bitişine geri sayımı gösterir. Aylık vakitler ekranında Ramazan imsakiyesi var, vakit girince ezan bildirimi gelir. Ücretsiz.</p>
<a class="cta" href="${playLink('ramazan', s.slug)}">Google Play'den ücretsiz indir</a>
</section>
<section class="rehber">
<h2>${RAMAZAN.yil} Ramazan takvimi</h2>
${ramazanTarihleriTr(s.yurtdisi)}
</section>
<section class="faq">
<h2>Sık sorulan sorular</h2>
${sss.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
</section>
<section>
<h2>Diğer şehirlerin Ramazan imsakiyesi</h2>
<p class="sehirler">${yakin.map((x) => `<a href="${RAM_URL}${x.slug}/">${esc(x.ad)} imsakiyesi</a>`).join('')}<a href="${RAM_URL}">Tüm şehirler →</a></p>
</section>
${RAMSAY_JS('tr')}
${foot}`;
}

/** Ramazan'a kalan gün (istemci tarafı; sayfa her gece yeniden üretilse de gün değişimi için). */
const RAMSAY_JS = (lang) => `<script>
(function(){var el=document.getElementById('ramsay');if(!el)return;
var p={};new Intl.DateTimeFormat('en-CA',{timeZone:el.dataset.tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).forEach(function(x){p[x.type]=x.value});
var bugun=Date.UTC(+p.year,+p.month-1,+p.day),b=el.dataset.bas.split('-'),bas=Date.UTC(+b[0],+b[1]-1,+b[2]);
var g=Math.round((bas-bugun)/864e5);
${lang === 'tr'
    ? "if(g>1)el.textContent='Ramazan\\'a '+g+' gün kaldı. İlk sahur 7 Şubat\\'ı 8 Şubat\\'a bağlayan gece.';else if(g===1)el.textContent='Ramazan yarın başlıyor: ilk sahur bu gece.';else if(g>-29)el.textContent='Ramazan\\'ın '+(1-g)+'. günü.';"
    : "if(g>1)el.textContent='Noch '+g+' Tage bis Ramadan. Der erste Sahur ist in der Nacht vom 7. auf den 8. Februar.';else if(g===1)el.textContent='Morgen beginnt Ramadan: der erste Sahur ist heute Nacht.';else if(g>-29)el.textContent=(1-g)+'. Tag im Ramadan.';"}
})();
</script>`;

function ramazanMerkez(tum) {
  const url = RAM_URL;
  const title = `Ramazan İmsakiyesi ${RAMAZAN.yil}: 81 İl ve Avrupa Şehirleri, Sahur ve İftar Saatleri | PrayNex`;
  const desc = `${RAMAZAN.yil} Ramazan imsakiyesi: Türkiye'nin 81 ili ile Almanya, İngiltere, Azerbaycan ve ABD'deki şehirler için sahur ve iftar saatleri. Ramazan 8 Şubat'ta başlıyor. Diyanet verisi.`;
  const liste = (arr) => arr.map((x) => `<a href="${RAM_URL}${x.slug}/">${esc(x.ad)}</a>`).join('');
  const jsonld = [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: `Ramazan İmsakiyesi ${RAMAZAN.yil}`, url, inLanguage: 'tr', description: desc,
    hasPart: tum.map((x) => ({ '@type': 'WebPage', name: `${x.ad} Ramazan İmsakiyesi ${RAMAZAN.yil}`, url: `${RAM_URL}${x.slug}/` })) }];
  return `${head({ title, desc, url, jsonld, navUrl: RAM_URL })}
<nav class="kirinti"><a href="${SITE}/">PrayNex</a> › Ramazan İmsakiyesi ${RAMAZAN.yil}</nav>
<section class="vakit-ust">
<h1>Ramazan İmsakiyesi ${RAMAZAN.yil}</h1>
<p class="ozet">Şehrini seç: Ramazan'ın 29 gününün imsak (sahur) ve akşam (iftar) saatleri. Saatler Diyanet İşleri Başkanlığı verisidir ve yayımlandıkça her gece eklenir.</p>
<p id="ramsay" class="sayac" data-bas="${RAMAZAN.bas}" data-tz="Europe/Istanbul"></p>
</section>
<section class="rehber"><h2>${RAMAZAN.yil} Ramazan takvimi</h2>${ramazanTarihleriTr(false)}</section>
<section><h2>Türkiye (81 il)</h2><p class="sehirler">${liste(tum.filter((x) => !x.yurtdisi))}</p></section>
<section><h2>Yurt dışı</h2><p class="sehirler">${liste(tum.filter((x) => x.yurtdisi))}</p></section>
<section class="app-cta">
<p><strong>İftara kalan süre telefonunda.</strong> PrayNex Ramazan boyunca ana ekranda iftara ve sahurun bitişine geri sayım gösterir, vakit girince ezan bildirimi gönderir. Ücretsiz.</p>
<a class="cta" href="${playLink('ramazan', 'liste')}">Google Play'den ücretsiz indir</a>
</section>
${RAMSAY_JS('tr')}
${foot}`;
}

function ramazanSayfasiDe(s, tumDe) {
  const url = `${RAM_DE_URL}${s.slugDe}/`;
  const v = ramazanVeri[s.slug] || {};
  const n = RAMAZAN_GUNLERI.filter((d) => v[d]).length;
  const ilk = v[RAMAZAN.bas];
  const ad = s.adDe;
  const title = `Ramadan-Kalender ${RAMAZAN.yil} ${ad}: Imsak- und Iftar-Zeiten | PrayNex`;
  const desc = ilk
    ? `Ramadan-Kalender ${RAMAZAN.yil} für ${ad}: am ersten Tag Imsak ${ilk.t[0]} Uhr, Iftar ${ilk.t[4]} Uhr. Sahur- und Iftar-Zeiten für alle 29 Tage, Kadir-Nacht und Ramadanfest.`
    : `Ramadan-Kalender ${RAMAZAN.yil} für ${ad}: Ramadan beginnt am Montag, 8. Februar. Sahur- und Iftar-Zeiten werden ergänzt, sobald Diyanet sie veröffentlicht.`;
  const status = n === 0
    ? 'Die Zeiten sind noch nicht veröffentlicht. Sie werden jede Nacht ergänzt, sobald Diyanet sie freigibt: die ersten Tage Anfang Januar, die letzten Anfang Februar.'
    : n < 29 ? `Für ${n} von 29 Tagen stehen die Zeiten schon fest. Der Rest wird jede Nacht ergänzt.` : 'Die Zeiten für alle Tage stehen fest.';
  const sss = [
    [`Wann ist der erste Sahur ${RAMAZAN.yil} in ${ad}?`, `Der erste Sahur ist in der Nacht vom 7. auf den 8. Februar. ${ilk ? `Am 8. Februar ist Imsak in ${ad} um ${ilk.t[0]} Uhr; dann endet der Sahur.` : `Die genaue Imsak-Zeit für ${ad} steht hier, sobald Diyanet sie veröffentlicht.`}`],
    [`Wann ist das erste Iftar in ${ad}?`, ilk ? `Am ${deTarih(RAMAZAN.bas)} um ${ilk.t[4]} Uhr (Maghrib).` : `Am ${deTarih(RAMAZAN.bas)} zur Maghrib-Zeit. Die Uhrzeit für ${ad} steht hier, sobald Diyanet sie veröffentlicht.`],
    [`Wann ist die Kadir-Nacht ${RAMAZAN.yil}?`, `Nach dem Diyanet-Kalender am ${deTarih(RAMAZAN.kadir)}, in der Nacht vom 5. auf den 6. März.`],
    [`Wann ist das Ramadanfest ${RAMAZAN.yil}?`, `Vom ${deTarih(RAMAZAN.bayramBas)} bis ${deTarih(RAMAZAN.bayramSon)}. Der letzte Fastentag ist der ${deTarih(RAMAZAN.son)}.`],
  ];
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'WebPage', name: `Ramadan-Kalender ${RAMAZAN.yil} ${ad}`, url, inLanguage: 'de', dateModified: new Date().toISOString(), description: desc, isPartOf: { '@type': 'WebSite', name: 'PrayNex', url: `${SITE}/` } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: sss.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ];
  const alt = [{ lang: 'de', href: url }, { lang: 'tr', href: `${RAM_URL}${s.slug}/` }];
  return `${head({ title, desc, url, jsonld, lang: 'de', alt, navUrl: RAM_DE_URL, homeUrl: DE_HOME })}
<nav class="kirinti"><a href="${DE_HOME}">PrayNex</a> › <a href="${RAM_DE_URL}">Ramadan-Kalender ${RAMAZAN.yil}</a> › ${esc(ad)}</nav>
<section class="vakit-ust">
<h1>Ramadan-Kalender ${RAMAZAN.yil} ${esc(ad)}</h1>
<p class="ozet">Ramadan ${RAMAZAN.yil} beginnt nach dem Diyanet-Kalender am <strong>${esc(deTarih(RAMAZAN.bas))}</strong> und dauert 29 Tage. Unten stehen für jeden Tag Imsak (Ende des Sahur) und Maghrib (Iftar) in ${esc(ad)}. ${esc(status)}</p>
<p id="ramsay" class="sayac" data-bas="${RAMAZAN.bas}" data-tz="${s.tz}"></p>
</section>
<section>
<h2>Sahur- und Iftar-Zeiten ${esc(ad)}</h2>
<p class="kaynak">Imsak: Ende des Sahur. Iftar: Maghrib. Sonne: Sonnenaufgang.</p>
${ramazanTablo(s, v, { locale: 'de-DE', tarihBaslik: 'Datum', kadirEt: 'Kadir-Nacht', bekliyor: 'Wartet auf Diyanet-Daten', gunAdi: 'Tag', adlar: VAKIT_ADLARI_RAM_DE })}
<p class="kaynak">Quelle: Diyanet. Ortszeit ${esc(ad)}. Zuletzt aktualisiert: ${esc(deTarih(bugunIso(s.tz), false))}. <a href="${DE_HUB}${s.slugDe}/">Gebetszeiten ${esc(ad)} heute →</a></p>
</section>
<section class="app-cta">
<p><strong>Sahur und Iftar auf dem Handy.</strong> PrayNex zeigt vor dem Ramadan die verbleibenden Tage und im Ramadan einen Countdown bis zum Iftar und bis zum Ende des Sahur. Der Monatsplan enthält den Ramadan-Kalender. Kostenlos, auf Deutsch und Türkisch.</p>
<a class="cta" href="${playLink('ramadan-de', s.slugDe)}">Kostenlos bei Google Play</a>
</section>
<section class="rehber">
<h2>Wichtige Tage ${RAMAZAN.yil}</h2>
<ul>
<li>Erstes Tarawih-Gebet: <strong>${deTarih(RAMAZAN.teravih)}</strong></li>
<li>Erster Sahur: <strong>Nacht vom 7. auf den 8. Februar</strong></li>
<li>Erster Fastentag und erstes Iftar: <strong>${deTarih(RAMAZAN.bas)}</strong></li>
<li>Kadir-Nacht: <strong>${deTarih(RAMAZAN.kadir)}</strong> (Nacht vom 5. auf den 6. März)</li>
<li>Letzter Fastentag: <strong>${deTarih(RAMAZAN.son)}</strong></li>
<li>Ramadanfest (Bayram): <strong>${deTarih(RAMAZAN.bayramBas)} – ${deTarih(RAMAZAN.bayramSon)}</strong></li>
</ul>
<p class="kaynak">Termine nach dem Kalender der Diyanet. Deine Moscheegemeinde kann andere Tage bekanntgeben.</p>
</section>
<section class="faq">
<h2>Häufige Fragen</h2>
${sss.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
</section>
<section>
<h2>Ramadan-Kalender für andere Städte</h2>
<p class="sehirler">${tumDe.filter((x) => x.slug !== s.slug).map((x) => `<a href="${RAM_DE_URL}${x.slugDe}/">${esc(x.adDe)}</a>`).join('')}<a href="${RAM_DE_URL}">Alle Städte →</a></p>
</section>
${RAMSAY_JS('de')}
${footDe}`;
}

function ramazanMerkezDe(tumDe) {
  const url = RAM_DE_URL;
  const title = `Ramadan-Kalender ${RAMAZAN.yil} Deutschland: Imsak und Iftar für deine Stadt | PrayNex`;
  const desc = `Ramadan ${RAMAZAN.yil} beginnt am 8. Februar. Sahur- und Iftar-Zeiten für Berlin, Köln, Hamburg, München, Frankfurt und weitere Städte, nach Diyanet.`;
  const jsonld = [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: `Ramadan-Kalender ${RAMAZAN.yil}`, url, inLanguage: 'de', description: desc }];
  return `${head({ title, desc, url, jsonld, lang: 'de', navUrl: RAM_DE_URL, homeUrl: DE_HOME })}
<nav class="kirinti"><a href="${DE_HOME}">PrayNex</a> › Ramadan-Kalender ${RAMAZAN.yil}</nav>
<section class="vakit-ust">
<h1>Ramadan-Kalender ${RAMAZAN.yil}</h1>
<p class="ozet">Wähle deine Stadt: Imsak (Ende des Sahur) und Maghrib (Iftar) für alle 29 Tage. Die Zeiten stammen von Diyanet und werden jede Nacht ergänzt, sobald sie veröffentlicht sind.</p>
<p id="ramsay" class="sayac" data-bas="${RAMAZAN.bas}" data-tz="Europe/Berlin"></p>
</section>
<section><h2>Städte</h2><p class="sehirler">${tumDe.map((x) => `<a href="${RAM_DE_URL}${x.slugDe}/">${esc(x.adDe)}</a>`).join('')}</p></section>
<section class="app-cta">
<p><strong>Countdown bis zum Iftar auf dem Handy.</strong> PrayNex zeigt im Ramadan einen Countdown bis zum Iftar und bis zum Ende des Sahur und erinnert dich an jedes Gebet. Kostenlos, auf Deutsch und Türkisch.</p>
<a class="cta" href="${playLink('ramadan-de', 'liste')}">Kostenlos bei Google Play</a>
</section>
${RAMSAY_JS('de')}
${footDe}`;
}

// ── ana akış ─────────────────────────────────────────────────────────────────
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'cities.json'), 'utf8'));
const tum = [
  ...cfg.turkiye.sehirler.map((ad) => ({ ad, ulke: cfg.turkiye.ulke, ulkeAdi: cfg.turkiye.ulkeAdi, tz: cfg.turkiye.tz, yurtdisi: false })),
  ...cfg.yurtdisi.map((x) => ({ ...x, yurtdisi: true })),
].map((x) => ({ ...x, slug: slug(x.ad) }))
  // Almanya şehirleri Almanca sayfa da alır (adDe yoksa ad kullanılır).
  .map((x) => (x.ulkeAdi === 'Almanya' ? { ...x, adDe: x.adDe || x.ad, slugDe: slug(x.adDe || x.ad) } : x));

const cache = fs.existsSync(ILCE_CACHE) ? JSON.parse(fs.readFileSync(ILCE_CACHE, 'utf8')) : {};
const hazir = [];
const hatalar = [];
for (const s of tum) {
  try {
    const gunler = await vakitler(s, cache);
    if (!gunler || gunler.length === 0) { hatalar.push(`${s.ad}: Diyanet listesinde bulunamadı`); continue; }
    ramazanKaydet(s, gunler);
    const bugun = bugunIso(s.tz);
    s.gunler = gunler.filter((g) => g.d >= bugun).slice(0, 30);
    if (s.gunler.length === 0) s.gunler = gunler.slice(-1);
    hazir.push(s);
  } catch (e) {
    hatalar.push(`${s.ad}: ${e.message}`);
  }
}
// Çekilemeyen şehrin eski sayfası yerinde kalır; ama listelerden düşmesin diye
// sayfası zaten varsa listelerde tutulur.
const listede = tum.filter((s) => hazir.includes(s) || fs.existsSync(path.join(ROOT, 'namaz-vakitleri', s.slug, 'index.html')));
for (const s of hazir) {
  const dir = path.join(ROOT, 'namaz-vakitleri', s.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), sehirSayfasi(s, s.gunler, listede));
}
fs.writeFileSync(path.join(ROOT, 'namaz-vakitleri', 'index.html'), merkezSayfa(listede));
// Almanca sayfalar
const listedeDe = listede.filter((s) => s.slugDe);
for (const s of hazir.filter((x) => x.slugDe)) {
  const dir = path.join(ROOT, 'de', 'gebetszeiten', s.slugDe);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), sehirSayfasiDe(s, s.gunler, listedeDe));
}
if (listedeDe.length) {
  fs.mkdirSync(path.join(ROOT, 'de', 'gebetszeiten'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'de', 'gebetszeiten', 'index.html'), merkezSayfaDe(listedeDe));
}
// Ramazan imsakiyesi (bayram bitene kadar)
if (ramazanAktif()) {
  for (const s of listede) {
    const dir = path.join(ROOT, 'ramazan-imsakiyesi', s.slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), ramazanSayfasi(s, listede));
  }
  fs.writeFileSync(path.join(ROOT, 'ramazan-imsakiyesi', 'index.html'), ramazanMerkez(listede));
  for (const s of listedeDe) {
    const dir = path.join(ROOT, 'de', 'ramadan-kalender', s.slugDe);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), ramazanSayfasiDe(s, listedeDe));
  }
  if (listedeDe.length) fs.writeFileSync(path.join(ROOT, 'de', 'ramadan-kalender', 'index.html'), ramazanMerkezDe(listedeDe));
}
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap(listede, bugunIso('Europe/Istanbul')));
fs.writeFileSync(path.join(ROOT, 'llms.txt'), llmsTxt(listede));
anaSayfaBlogu(listede);
for (const r of rehber) {
  const dir = path.join(ROOT, r.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), rehberSayfasi(r));
}
if (!MOCK) {
  fs.mkdirSync(path.dirname(ILCE_CACHE), { recursive: true });
  fs.writeFileSync(ILCE_CACHE, JSON.stringify(cache, null, 1));
  fs.writeFileSync(RAMAZAN_DOSYA, JSON.stringify(ramazanVeri));
}
console.log(`${hazir.length}/${tum.length} şehir yazıldı.`);
if (hatalar.length) console.log('Sorunlar:\n  ' + hatalar.join('\n  '));
// Yarıdan fazlası başarısızsa iş hata versin (Actions'ta görünsün), eski sayfalar kalır.
if (hazir.length < tum.length / 2) process.exit(1);
