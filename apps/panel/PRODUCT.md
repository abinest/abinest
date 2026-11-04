# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Birincil kullanıcılar küçük yazılım ve ürün ekipleridir. Ekip üyeleri proje iletişimini,
zaman kaydını ve planning poker tahminlerini aynı çalışma alanında yürütmek ister.

Proje yöneticileri üyeleri, davetleri, çalışma alanlarını ve odaları yönetir. Ekip üyeleri
kendilerine açık proje alanlarında iletişim kurar ve kendi çalışma kayıtlarını yönetir.

## Product Purpose

abitrack, proje etrafında yürüyen ekip çalışmasını tek bir web uygulamasında toplar. Proje
üyeliği, sohbet ve konu odaları, zaman kaydı ve planning poker akışlarını bir araya getirerek
ekibin bağlam ve araç değiştirme maliyetini azaltır.

Başarı; bir ekibin günlük proje iletişimini, çalışma süresi kaydını ve tahmin sürecini ayrı
araçlara dağılmadan yürütebilmesidir.

## Positioning

abitrack'in ayrıştırıcı ilkesi, dağınık ekip araçlarını proje merkezli ve sade tek bir çalışma
alanında birleştirmektir. Üyelik, iletişim, zaman ve tahmin aynı proje bağlamını paylaşır.

## Operating Context

- Kullanıcılar kimlik doğrulamasından sonra bir veya daha fazla projede çalışır.
- Proje yöneticileri üyeleri ve katılım bağlantılarını, çalışma alanlarını ve odaları yönetir.
- Ekip iletişimi sohbet, konu, direkt mesaj ve grup odalarında gerçekleşir.
- Mesajlaşma; yanıt, alıntı, bahsetme, düzenleme, kalıcı bağlantı, bildirim ve arama akışlarını
  içerir.
- Zaman, proje bazında haftalık kayıtlarla tutulur.
- Arayüz Türkçe ve İngilizce kullanılır.

## Capabilities and Constraints

- Uygulanan panel kapsamı; hesap ve profil yönetimi, projeler, üyeler, katılım bağlantıları,
  çalışma alanları, odalar, mesajlaşma, bildirimler, global arama ve haftalık zaman kaydıdır.
- Proje içeriği üyelik ve rol sınırlarıyla korunur. Platform rolleri ile proje rolleri farklı
  sorumlulukları temsil eder.
- Her kullanıcı yalnızca kendi zaman kayıtlarını değiştirir; proje üyeleri proje kayıtlarını
  görebilir.
- Planning poker ürün kapsamındadır ancak mevcut panel rotalarında henüz uygulanmış bir yüzeyi
  yoktur. Gelecek tasarım ve geliştirme bunu mevcut özellik gibi göstermemelidir.
- Panel bir Vue 3 SPA'dır ve masaüstü ile dar ekranlarda çalışır.
- Kullanıcıya görünen metinler Türkçe ve İngilizce yerelleştirme kaynaklarından gelir.

## Brand Commitments

- Ürün adı `abitrack` olarak, küçük harfle yazılır.
- Ürün dili kısa, doğrudan ve görev odaklıdır.
- Türkçe ve İngilizce deneyimler yapısal olarak eşdeğer tutulur.

## Evidence on Hand

- Ürün kapsamı ve temel iş akışları `README.md` içinde belgelenmiştir.
- Mevcut yetenekler panel rotaları, görünümleri, yerelleştirme metinleri ve API sözleşmeleriyle
  doğrulanabilir.
- Planning poker yönü `README.md` içinde tanımlıdır ancak mevcut panel uygulamasında henüz
  görünür değildir.
- Doğrulanmış müşteri referansı, kullanım metriği, performans iddiası veya pazarlama kanıtı
  bulunmamaktadır; gelecek çalışmalar bunları uydurmamalıdır.

## Product Principles

1. Proje bağlamını iletişim, zaman ve tahmin boyunca koru.
2. Sık kullanılan ekip işlerini az adımlı ve kolay taranabilir tut.
3. Yetki ve üyelik sınırlarını arayüzde açık, sunucuda kesin uygula.
4. Türkçe ve İngilizce kullanıcı deneyimlerini birlikte tamamla.
5. Henüz uygulanmamış yetenekleri mevcut veya kanıtlanmış gibi sunma.
