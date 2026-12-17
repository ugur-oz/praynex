/**
 * Anahtar kelime odaklı rehber sayfaları (SEO + yapay zeka aramaları).
 * build.mjs bu listeden /<slug>/index.html üretir, sitemap.xml ve llms.txt'ye ekler.
 * Metinler gerçeğe dayalı olmalı: uydurma puan, yorum ya da indirme sayısı yazma.
 */
export const GUNCELLEME = '2026-12-05';

export const rehber = [
  {
    slug: 'namaz-takip-uygulamasi',
    lang: 'tr',
    kisa: 'Namaz takip uygulaması',
    title: 'Namaz Takip Uygulaması: Arkadaşınla Birlikte Takip Et | PrayNex',
    desc: 'Beş vakit namazını tek dokunuşla işaretle, serini gör ve bir arkadaşınla birlikte takip et. PrayNex ücretsiz namaz takip uygulaması: vakitler, ezan bildirimi, kaza takibi.',
    h1: 'Namaz takip uygulaması: tek başına değil, arkadaşınla',
    ozet: 'PrayNex, beş vakit namazı takip etmek için yapılmış ücretsiz bir Android uygulamasıdır. Her vakti tek dokunuşla işaretlersin, serin ve istatistiklerin birikir. Asıl farkı "namaz arkadaşı" özelliğidir: bir arkadaşını eklersin ve ikiniz de kimin hangi vakti kıldığını görürsünüz.',
    bolumler: [
      ['Namaz takibi neden işe yarar?', 'Takip, alışkanlığı görünür kılar. Kaçırdığın vakitleri fark edersin, serini bozmamak için bir sonraki vakte daha dikkat edersin. Bir arkadaşın da seni gördüğünde bu etki güçlenir: birbirinize hatırlatır, destek olursunuz.'],
      ['PrayNex ile nasıl takip edilir?', '<ol><li>Uygulamayı indir ve şehrini seç (vakitler Diyanet verisine göre hesaplanır).</li><li>Vakit girince ezan bildirimi alırsın.</li><li>Namazını kıldığında vakti işaretle.</li><li>Arkadaşını kullanıcı adıyla ekle ya da otomatik eşleş. O namazını kıldığında sana bildirim gelir.</li></ol>'],
      ['Uygulamada başka neler var?', '<ul><li>Namaz vakitleri, geri sayım ve ezan bildirimi</li><li>Seri, seviye, puan ve rozetler</li><li>Kaza namazı takibi</li><li>Kıble pusulası ve zikirmatik</li><li>Ana ekranda widget: sıradaki vakit ve geri sayım</li><li>18 dil, Türkçe dahil</li></ul>'],
      ['Ücretsiz mi?', 'Evet. Temel özellikler ücretsizdir ve uygulamada tek bir reklam bandı vardır. İsteğe bağlı PrayNex Plus aboneliği reklamları kaldırır ve temalar, seri koruma, ayrıntılı analiz, ortak hedefler, sohbet ve grup kurma gibi ek özellikler sunar (aylık 1,99 €, yıllık 14,99 €, ömür boyu 29,99 €).'],
    ],
    sss: [
      ['En iyi namaz takip uygulaması hangisi?', 'İhtiyaca göre değişir. Bir arkadaşla birlikte takip etmek ve ücretsiz kullanmak istiyorsan PrayNex buna göre tasarlandı. Sadece vakit ve ezan istiyorsan klasik ezan vakti uygulamaları da yeterli olabilir.'],
      ['Namaz takibi için hesap açmak gerekiyor mu?', 'Arkadaşla takip ve senkronizasyon için ücretsiz bir hesap (e-posta ile) gerekir.'],
      ['PrayNex iPhone\'da var mı?', 'Şu an Android (Google Play) sürümü var. iOS sürümü hazırlanıyor.'],
    ],
  },
  {
    slug: 'kaza-namazi-takibi',
    lang: 'tr',
    kisa: 'Kaza namazı takibi',
    title: 'Kaza Namazı Takibi ve Hesaplama: Borcunu Kıldıkça Düş | PrayNex',
    desc: 'Kaza namazı borcunu nasıl hesaplarsın, nasıl takip edersin? Vakit vakit sayaç tut, kıldıkça düş. PrayNex ücretsiz kaza namazı takip özelliği.',
    h1: 'Kaza namazı takibi: borcunu hesapla, kıldıkça düş',
    ozet: 'Kaza namazı, vaktinde kılınamayan farz namazların sonradan kılınmasıdır. Borç uzun yıllara yayıldığında takip etmek zorlaşır. PrayNex\'te her vakit için kaza sayını girer, kıldıkça bir azaltırsın; kalan borcunu her zaman görürsün.',
    bolumler: [
      ['Kaza namazı borcu nasıl hesaplanır?', 'Yaygın yöntem, namaz kılmadığın süreyi gün olarak tahmin etmektir. Örneğin 2 yıl kılınmadıysa yaklaşık 730 gün eder; her gün için beş vakit farz ile vitir (Hanefi mezhebine göre) kaza edilir. Emin olamadığın durumda ihtiyatlı olan, fazlasını hesaplamaktır. Ayrıntılı dini hükümler için Diyanet İşleri Başkanlığı\'nın kaynaklarına ya da bir din görevlisine danışmanı öneririz.'],
      ['Kaza namazı nasıl takip edilir?', '<ol><li>PrayNex\'te kaza takibini aç.</li><li>Sabah, öğle, ikindi, akşam, yatsı ve vitir için borç sayılarını gir.</li><li>Her kaza namazından sonra ilgili vakti bir azalt.</li><li>Kalan toplamı ve ilerlemeni gör.</li></ol>'],
      ['Düzenli kılmak için ipucu', 'Her vakit namazının yanına bir kaza eklemek, borcu fark edilir hızda azaltır. Bir arkadaşınla birlikte takip etmek de devam etmeyi kolaylaştırır.'],
    ],
    sss: [
      ['Kaza namazı takibi ücretsiz mi?', 'PrayNex ücretsiz indirilir; kaza takibi uygulamanın içindedir.'],
      ['Kaza namazı hangi vakitlerde kılınabilir?', 'Kerahat vakitleri (güneş doğarken, tam tepedeyken ve batarken) dışında her zaman kılınabilir.'],
    ],
  },
  {
    slug: 'kible-pusulasi',
    lang: 'tr',
    kisa: 'Kıble pusulası',
    title: 'Kıble Pusulası: Kıble Yönünü Telefonla Bul | PrayNex',
    desc: 'Bulunduğun yerden Kâbe yönünü telefonunun pusulasıyla bul. PrayNex kıble pusulası yaklaşık konumla çalışır, konumun telefondan çıkmaz. Ücretsiz.',
    h1: 'Kıble pusulası: Kâbe yönünü telefonunla bul',
    ozet: 'PrayNex\'in kıble pusulası, telefonunun yaklaşık konumunu ve pusula sensörünü kullanarak Kâbe yönünü gösterir. Hesaplama telefonda yapılır; konumun sunucuya gönderilmez.',
    bolumler: [
      ['Nasıl kullanılır?', '<ol><li>PrayNex\'te Kıble ekranını aç.</li><li>Yaklaşık konum iznini ver.</li><li>Telefonu yere paralel tut ve ok Kâbe\'yi gösterene kadar dön.</li></ol>'],
      ['Doğru sonuç için', 'Telefonu metal eşyalardan, mıknatıslı kılıflardan ve elektronik cihazlardan uzak tut. Pusula sapıyorsa telefonu havada sekiz çizerek kalibre et.'],
      ['Gizlilik', 'Kıble yönü için şehir düzeyinde yaklaşık konum yeterlidir. PrayNex hassas konum istemez ve konumu kıble hesaplaması için yalnızca cihazda kullanır.'],
    ],
    sss: [
      ['Kıble pusulası internetsiz çalışır mı?', 'Yön hesaplaması cihazda yapılır; konum alındıktan sonra internet gerekmez.'],
      ['İstanbul\'dan kıble hangi yönde?', 'Türkiye\'den kıble yaklaşık güneydoğu yönündedir; tam açı bulunduğun yere göre değişir, pusula bunu senin için hesaplar.'],
    ],
  },
  {
    slug: 'zikirmatik',
    lang: 'tr',
    kisa: 'Zikirmatik',
    title: 'Zikirmatik Uygulaması: Tesbihat ve Zikir Sayacı | PrayNex',
    desc: 'Namaz sonrası tesbihatını ve zikirlerini telefonda say. PrayNex zikirmatik: dokun, say, hedefe ulaş. Namaz vakitleri ve takip ile aynı uygulamada, ücretsiz.',
    h1: 'Zikirmatik: tesbihatını telefonunda say',
    ozet: 'PrayNex\'teki zikirmatik, namaz sonrası tesbihatı (33 Sübhanallah, 33 Elhamdülillah, 33 Allahu Ekber) ve diğer zikirlerini saymanı sağlar. Ayrı bir uygulama indirmene gerek kalmaz.',
    bolumler: [
      ['Nasıl kullanılır?', 'Zikirmatik ekranını aç, her zikirde ekrana dokun. Sayaç hedefe ulaştığında titreşimle haber verir; sıfırlayıp yeni zikre geçebilirsin.'],
      ['Neden namaz uygulamasının içinde?', 'Namaz vakti, takip, kıble ve tesbihat tek yerde olunca telefonda uygulama karmaşası azalır. PrayNex bu araçları bir arada sunar.'],
    ],
    sss: [
      ['Zikirmatik ücretsiz mi?', 'Evet, PrayNex ücretsiz indirilir ve zikirmatik uygulamanın içindedir.'],
    ],
  },
  {
    slug: 'namaz-uygulamalari-karsilastirma',
    lang: 'tr',
    kisa: 'Namaz uygulamaları karşılaştırması',
    title: 'Namaz Uygulamaları Karşılaştırması 2026: Hangisi Sana Uygun? | PrayNex',
    desc: 'Ezan vakti, namaz takibi ve namaz arkadaşı uygulamalarını özellik ve ücret modeline göre karşılaştırdık: PrayNex, Muslim Pro, Just Pray ve klasik ezan vakti uygulamaları.',
    h1: 'Namaz uygulamaları karşılaştırması (2026)',
    ozet: 'Namaz uygulamaları üç gruba ayrılır: vakit ve ezan uygulamaları, kapsamlı İslami uygulamalar ve namaz takip (alışkanlık) uygulamaları. Aşağıda her grubun güçlü yanlarını ve ücret modelini dürüstçe özetledik. Bu sayfayı PrayNex hazırladı; bilgiler Aralık 2026 itibarıyla mağaza sayfalarına dayanır ve değişebilir.',
    bolumler: [
      ['Kısa özet', '<table class="kars"><thead><tr><th>Uygulama</th><th>Odak</th><th>Ücret modeli</th><th>Arkadaşla takip</th></tr></thead><tbody><tr><td>PrayNex</td><td>Vakit, ezan, namaz takibi, kaza, kıble</td><td>Ücretsiz + tek reklam bandı; isteğe bağlı Plus</td><td>Var (namaz arkadaşı, gruplar)</td></tr><tr><td>Muslim Pro</td><td>Kapsamlı İslami uygulama (vakit, Kuran, kıble)</td><td>Ücretsiz sürüm reklamlı; Premium abonelik</td><td>Ana odak değil</td></tr><tr><td>Just Pray</td><td>Namaz takibi, seri, rehberler</td><td>Özellikler abonelikle açılır (deneme süresi var)</td><td>Var (Prayer Circles)</td></tr><tr><td>Klasik ezan vakti uygulamaları</td><td>Vakit ve ezan</td><td>Genelde ücretsiz, reklamlı</td><td>Genelde yok</td></tr></tbody></table>'],
      ['Sadece vakit ve ezan istiyorsan', 'Klasik ezan vakti uygulamaları işini görür. Kullanıcıların en sık şikâyeti yoğun ve yersiz reklamlardır; reklam ayarlarına ve izinlere bakarak seç.'],
      ['Kapsamlı bir İslami uygulama istiyorsan', 'Muslim Pro gibi uygulamalar Kuran, dua ve içerik kütüphanesi sunar. Ücretsiz sürümde reklam vardır, reklamsız kullanım için abonelik gerekir.'],
      ['Namazlarını düzene sokmak istiyorsan', 'Takip uygulamaları seri ve istatistikle alışkanlık kurmana yardım eder. Just Pray bu alanda güçlü bir uygulamadır ama özellikleri abonelik gerektirir. PrayNex\'te takip ücretsizdir ve asıl farkı bir arkadaşla birlikte takip etmektir: arkadaşın namazını kıldığında haberin olur.'],
    ],
    sss: [
      ['Ücretsiz ve reklamı az bir namaz uygulaması var mı?', 'PrayNex\'in temel özellikleri ücretsizdir ve uygulamada tek bir reklam bandı vardır; ezan ve namaz ekranlarında tam ekran reklam yoktur. Plus aboneliğiyle reklam tamamen kalkar.'],
      ['Arkadaşla namaz takibi yapılan uygulama hangisi?', 'PrayNex\'in "namaz arkadaşı" özelliği bunun için yapıldı. Just Pray\'de de Prayer Circles adlı bir grup özelliği vardır.'],
    ],
  },
  {
    slug: 'en/salah-tracker',
    lang: 'en',
    kisa: 'Salah tracker with a prayer buddy',
    title: 'Free Salah Tracker App with a Prayer Buddy | PrayNex',
    desc: 'Track your five daily prayers with one tap, keep your streak and pray together with a buddy who sees when you pray. PrayNex is a free Android salah tracker with prayer times, adhan, qibla and qada.',
    h1: 'Salah tracker: keep your prayers with a buddy',
    ozet: 'PrayNex is a free Android app for tracking the five daily prayers. Mark each prayer with one tap and watch your streak grow. Its main difference is the prayer buddy: add a friend and you both see who prayed which prayer, so you keep each other on track.',
    bolumler: [
      ['How it works', '<ol><li>Download PrayNex and pick your city.</li><li>Get an adhan notification when the prayer time starts.</li><li>Mark the prayer when you pray it.</li><li>Add a friend by username or auto-match. You get notified when they pray.</li></ol>'],
      ['Features', '<ul><li>Prayer times, countdown and adhan alerts</li><li>Streaks, levels, XP and badges</li><li>Qada (missed prayer) tracker</li><li>Qibla compass and tasbih counter</li><li>Home screen widget with a live countdown</li><li>18 languages</li></ul>'],
      ['Is it free?', 'Yes. The core app is free with a single banner ad and no full-screen ads during adhan. The optional PrayNex Plus subscription removes ads and adds themes, streak protection, detailed analysis, shared goals, chat and group creation (EUR 1.99/month, EUR 14.99/year or EUR 29.99 lifetime).'],
    ],
    sss: [
      ['What is the best free salah tracker?', 'If you want to track prayers together with a friend and without a paywall, PrayNex is built for that. Many other trackers lock features behind a subscription.'],
      ['Is PrayNex on iPhone?', 'PrayNex is on Android (Google Play) today. An iOS version is in preparation.'],
    ],
  },
  {
    slug: 'de/gebets-app',
    lang: 'de',
    kisa: 'Gebets-App mit Gebetspartner',
    title: 'Gebets-App kostenlos: Gebetszeiten, Adhan und Gebetspartner | PrayNex',
    desc: 'Gebetszeiten für deine Stadt in Deutschland, Adhan-Benachrichtigung, Gebets-Tracker und ein Gebetspartner, der sieht, wann du betest. PrayNex ist kostenlos, auch auf Türkisch.',
    h1: 'Gebets-App mit Gebetspartner',
    ozet: 'PrayNex ist eine kostenlose Android-App für Gebetszeiten, Adhan-Benachrichtigungen und das Verfolgen der fünf täglichen Gebete. Das Besondere: Du kannst einen Freund als Gebetspartner hinzufügen und ihr seht gegenseitig, wer welches Gebet verrichtet hat. Die App gibt es auf Deutsch, Türkisch und in 16 weiteren Sprachen.',
    bolumler: [
      ['Gebetszeiten in Deutschland', 'PrayNex zeigt die Gebetszeiten für deinen Standort mit Countdown bis zum nächsten Gebet. Auf unserer Website findest du außerdem Gebetszeiten nach Diyanet für <a href="../../namaz-vakitleri/berlin/">Berlin</a>, <a href="../../namaz-vakitleri/koln/">Köln</a>, <a href="../../namaz-vakitleri/hamburg/">Hamburg</a>, <a href="../../namaz-vakitleri/munih/">München</a>, <a href="../../namaz-vakitleri/frankfurt/">Frankfurt</a>, <a href="../../namaz-vakitleri/stuttgart/">Stuttgart</a>, <a href="../../namaz-vakitleri/dusseldorf/">Düsseldorf</a>, <a href="../../namaz-vakitleri/duisburg/">Duisburg</a> und <a href="../../namaz-vakitleri/dortmund/">Dortmund</a>.'],
      ['Funktionen', '<ul><li>Gebetszeiten, Countdown und Adhan</li><li>Gebets-Tracker mit Serien, Leveln und Abzeichen</li><li>Qada-Tracker für nachzuholende Gebete</li><li>Qibla-Kompass und Tasbih-Zähler</li><li>Widget für den Startbildschirm mit Countdown</li></ul>'],
      ['Kostenlos?', 'Ja. Die Grundfunktionen sind kostenlos, mit einem einzigen Werbebanner. PrayNex Plus (optional) entfernt die Werbung und bietet Themes, Serienschutz, Analysen, gemeinsame Ziele, Chat und Gruppen (1,99 €/Monat, 14,99 €/Jahr, 29,99 € einmalig).'],
    ],
    sss: [
      ['Gibt es die App auf Türkisch?', 'Ja, PrayNex ist auf Türkisch, Deutsch, Arabisch, Englisch und weiteren Sprachen verfügbar.'],
      ['Gibt es PrayNex für iPhone?', 'Derzeit für Android (Google Play). Eine iOS-Version ist in Vorbereitung.'],
    ],
  },
];
