# Design

## Context

`README.md` repoyu SaaS boilerplate ve GitHub template olarak anlatıyor. Büyük bölümü marka rename ve `apps/web` adımları. Repoda `apps/web` yok. Ürün kararı `proposal.md` içinde. Bu değişiklik yalnızca o metni değiştirir.

## Goals / Non-Goals

**Goals:**

- README, abitrack'i proje çalışma alanı olarak anlatsın.
- Lokal kurulum (env, migrate, `pnpm dev`) durur.
- Şablon türetme anlatımı kalkar.

**Non-Goals:**

- API, panel, şema, contracts veya Bruno değişikliği.
- Yeni davranış spec'i.

## Decisions

### README iskeleti

1. Ürün: proje, üyeler, kanallar ve sohbet, işe bağlı olmayan zaman kaydı, poker lobisi ve odalar. Bir oda bir puanlamadır. Konular sırayla oylanır. Aynı konu aynı odada yeniden oylanabilir. Yeni puanlama yeni odadır.
2. Stack ve repo düzeni. `apps/web` satırı yok.
3. Lokal çalıştırma ve script tablosu.
4. Bugün çalışan yüzey: kayıt, giriş, oturum, panel kabuğu. Ürün davranışı henüz API'de yok; bunu bir cümle söyler.
5. Ortam dosyaları, Docker/sürüm ve `@app/contracts` kısa notu.

Alternatif: README'yi yalnızca ürün hikâyesi yapmak. Geliştirici kurulumu kaybolur; elendi.

### Dil

README Türkçe kalır. Kod yorumları İngilizce kuralı bu dosyaya uygulanmaz.

## Risks / Trade-offs

- [README, henüz sunulmayan davranışı ürün diye anlatır] → Aynı sayfada API'nin bu davranışı henüz sunmadığı yazar.
- [Eski `ARCHITECTURE.md` hâlâ boilerplate planıdır] → README onu ürün kaynağı diye göstermez.

## Migration Plan

Tek dosya değişir. Geri alma, önceki README metnini geri koymaktır.

## Open Questions

Yok.
