# Tasks

## 1. Contracts ve şema

- [x] 1.1 `messageSchema` içine `editedAt` (`string datetime | null`) ekle; `messageUpdatedEventSchema` (`type: "message.updated"`, `roomId`, `message`) yaz ve `realtimeEventSchema` union’ına al. Create chat / announcement root şemalarını PATCH DTO olarak yeniden kullan (cevap/sohbet: body; kök: title + optional body; `parentId` yok). `pnpm --filter @abinest/contracts typecheck` geçtiğini doğrula.
- [x] 1.2 Prisma `Message.editedAt` optional datetime, default yok. `pnpm --filter @abinest/api db:create-migration -- --name message-edited-at` ile create-only migration üret; SQL’i elle yazma; backfill ekleme. `toMessage` `editedAt` map etsin (null → null). `db:generate` sonrası client’ın alanı gördüğünü ve mevcut unique/index’lerin durduğunu doğrula.

## 2. API: PATCH, mention farkı, realtime

- [x] 2.1 `MessagesService.update`: görünür oda, arşiv `409 ROOM_ARCHIVED`, yazar değil / unknown `404 MESSAGE_NOT_FOUND`, gizli oda `404 ROOM_NOT_FOUND`, kind’e göre create ile aynı alan kuralları. No-op (trim title+body aynı) satır ve `editedAt` değiştirmez, mention yazmaz, event emit etmez. İçerik değişince `editedAt` yaz, `sequence` / `parentId` / `lastActivityAt` / `lastMessageSequence` dokunma. Service spec ile chat body, kök title, no-op, yabancı yazar, arşiv ve boş body senaryolarını doğrula.
- [x] 2.2 Aynı PATCH transaction’ında eski `MessageMention` oku, `buildMentionRows` uygula, geçersizde `422 MENTION_INVALID` ve rollback, başarıda `deleteMany` + `createMany`. Boş kök body index’i boşaltsın. `MentionNotifier` yalnız `newTargets \ oldTargets` için `message.mentioned` üretsin; çıkan bildirimi silmesin. Notifier/service spec ile yeni mention, zaten var olan, yeni `@everyone` ve drop senaryolarını doğrula.
- [x] 2.3 `RealtimePublisher.emitMessageUpdated` oda kanalına `message.updated` yazsın; PATCH sonrası unread emit etme. Controller `PATCH messages/:id` + `bruno/messages/patch.bru`. Auth’suz 401. Commit fail’de event olmadığını spec ile doğrula.

## 3. Panel: cache, composer, satır

- [x] 3.1 `replaceConfirmedMessage` ekle; `useRealtimeRooms` `message.updated` ile `rooms.messages`, `messages.older/newer/detail/replies` içinde id replace etsin, yoksa no-op, created prepend yoluna düşmesin. Reconnect `["messages"]` prefix’ini de invalidate etsin. HTTP PATCH `onSuccess` aynı replace’i kullansın. Çift kopya olmadığını ve `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [x] 3.2 `messagesApi.update` + `MessageComposer` / thread kartı düzenleme kipi: şerit (düzenleniyor + hedef özeti + Vazgeç), taslak kenara alma, vazgeç istek atmaz, kaydet meşgul olana kadar, hata composer’da, başarı toast yok, outbox’a girmez. Sohbet/özel/grup alt composer; duyuru kök/cevap o kartın içinde; list yeni-kök formu edit olmaz. Boş compact body client’ta gitmesin. i18n `en`/`tr` (düzenle, düzenleniyor, vazgeç, kaydet, düzenlendi). Composer kipinin typecheck ve locale anahtarlarıyla durduğunu doğrula.
- [x] 3.3 Kendi onaylı satırında hover sağ kalem (`aria-label`); başkasında, outbox/in-flight ve arşivde yok. Kaynak satır edit bitene kadar işaretli. `editedAt` dolu satırda gövde sonunda küçük “düzenlendi”; zaman etiketi yerinde. Kalem `auth.me` ile yazar eşleşsin. Stream ve `ThreadCard`’ta kalem/etiketin göründüğünü doğrula.

## 4. Doğrulama

- [x] 4.1 `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/api test -- messages.service.spec.ts mention-notifier.spec.ts`, `pnpm --filter @abinest/panel typecheck` ve ilgili lint’in geçtiğini doğrula.
- [x] 4.2 Elle: kendi sohbet mesajını kalemle düzelt, “düzenlendi” ve diğer oturumda yerinde güncelle; vazgeç taslağı geri getirsin; yabancı mesajda kalem yok; arşivde yok; yeni mention bildirim alsın, eski mention ikinci bildirim almasın; duyuru kökü kart içinde title+body; cevap kart içinde; no-op `editedAt` yazmasın; silme ucu hâlâ yok.
