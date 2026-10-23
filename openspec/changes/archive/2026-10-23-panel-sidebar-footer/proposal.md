# Proposal

## Why

Dizin ağacının altındaki metin menüsü ve sağ üstteki ad düğmesi, kabuğun asıl gezintisi olan dizinin önüne geçiyor. Panel sayfası da yalnızca karşılama ve hesap kartı gösteriyor. Hesabı olan biri odaya, projesi olmayan biri ilk kuruluma düşmeli.

## What Changes

- Hesap menüsü sağ üstten çıkar. Dizin sütununun altında, baş harf ikonu olarak sabit kalır. Menü yukarı açılır ve e-posta, platform rolü ve çıkışı gösterir.
- Panel, Projeler, Zaman kaydı ve Kullanıcılar satırları ağacın altından kalkar. Projeler ile Zaman kaydı tek bir sayfalar menüsündedir. Kullanıcılar, platform rolü `ADMIN` olan hesapta ayrı bir yönetim menüsündedir. `USER` bu ikonu görmez.
- Dil, tema, bildirim ve arama üst barda kalır. Uygulama adı etiket olarak kalır.
- Panel rotası (`/`) durur ve menüde yer almaz. Görünür bir workspace odası varsa dizin sırasındaki ilk aktif odaya gider. Yoksa panelde kurulum yönergesi kalır: proje, sonra workspace, sonra ilk oda. Yönerge platform rolüne bakmaz. Proje oluşturma bugün her giriş yapmış hesapta açıktır.
- Özel ve grup odaları bu inişin hedefi değildir. Arşivli oda, arşiv düğmesi kapalıyken hedef değildir.
- Ayarlar ekranı eklenmez. Veritabanı değişmez.

`design.md` panel inişini ve alt şeridin kabukla ilişkisini bir Mermaid diyagramıyla gösterir.

## Capabilities

### New Capabilities

- Yok.

### Modified Capabilities

- `panel-directory-shell`: Kullanıcı kontrolü üst bardan dizin altındaki ikon menüsüne iner. Ağaç altındaki Panel, Projeler, Zaman kaydı ve Kullanıcılar satırları iki ikon menüsü olur. Panel rotası ilk aktif workspace odasına gider ya da kurulum yönergesini gösterir.

## Impact

- `apps/panel` kabuğu: `AppTopbar`, `UserMenu`, `AppNav`, `AppDirectory`, `DashboardView`, `en` / `tr`.
- Yeni API yok. Proje, workspace ve oda oluşturma mevcut uçları kullanır.
- `panel-shell` gereksinimleri yer değiştirmiyor: hesap menüsü, dil ve tema görünür kalır. Dar ekranda dizin hâlâ çekmecededir.
