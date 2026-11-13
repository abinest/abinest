# Tasks

## 1. Contracts ve şema

- [x] 1.1 `@abinest/contracts` içine `MENTION_INVALID` error code ekle (default status 422), mention token parse/serialize yardımcıları ve mention candidates / notification `data` Zod şekillerini ekle. `pnpm --filter @abinest/contracts typecheck` geçtiğini doğrula.
- [x] 1.2 Prisma’ya `MessageMentionKind` enum ve `MessageMention` modelini ekle (`message_mentions`, USER/EVERYONE kuralları, `Message`/`User` ilişkileri, `(messageId, userId)` unique, `messageId` ve `userId` index, cascade). `pnpm --filter @abinest/api db:create-migration -- --name message-mentions` ile create-only migration üret. Migration SQL’inin elle yazılmadığını ve `db:generate` sonrası client’ın modeli gördüğünü doğrula.

## 2. API: parse, create, adaylar, bildirim

- [x] 2.1 Mentions parse + participant/self doğrulamasını paylaşılabilir bir api helper’da topla. Geçersiz hedef veya self için `AppException(MENTION_INVALID, 422)` fırlat. Unit test: geçerli USER, duplicate collapse, EVERYONE tek satır, non-participant ve self reddi. Testlerin geçtiğini doğrula.
- [x] 2.2 `MessagesService` create yollarında (chat / private / group / announcement body / reply) aynı transaction içinde `MessageMention` satırlarını yaz. Boş announcement body’de satır yazma. Commit sonrası `MentionNotifier` çağır. Bruno veya service spec ile geçerli mention create ve `MENTION_INVALID` senaryolarını doğrula.
- [x] 2.3 `MentionNotifier` ekle: USER ∪ (EVERYONE → RoomParticipant) − author, userId dedupe, `type: message.mentioned`, `channels: [in_app]`, `data: { messageId, roomId, mentionKind }`. Notifications disabled iken no-op. Bir alıcı queue fail’inde diğerlerine devam. Spec veya notifier unit test ile doğrudan mention, everyone expand, overlap dedupe ve disabled davranışını doğrula.
- [x] 2.4 Görünür oda için mention candidates endpoint’i ekle (`everyone` + users, caller hariç; `q` yokken max 5 name/id sırası; `q` varken name/email filtre max 20). Contracts + Bruno. Görülemeyen oda `404 ROOM_NOT_FOUND`. Endpoint’in sözleşmeye uyduğunu doğrula.

## 3. Panel: popover, serialize, render

- [x] 3.1 `en.ts` / `tr.ts` içine mention popover ve `errors.MENTION_INVALID` metinlerini ekle. İki dilde anahtarların durduğunu doğrula.
- [x] 3.2 `RichMessageField` içine TipTap mention + `@` suggestion popover bağla: aday API, ilk 5 + filtre, `@everyone`, caller yok, seçimde stabil token, popover açıkken Enter submit etmesin. Compact ve thread yoğunluklarında çalıştığını ve `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [x] 3.3 `renderMessageMarkdown` / `MessageBody` user mention ve `@everyone` token’larını chip/span olarak bassın; `user:` http link gibi açılmasın; sanitize korunsun. Akış ve thread’de bir örnek body ile görünümü doğrula.

## 4. Doğrulama

- [x] 4.1 `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/panel typecheck` ve ilgili lint/test scriptlerinin geçtiğini doğrula.
- [ ] 4.2 Elle: `@` popover açılır; self listede yoktur; participant seçimi token üretir; non-participant API 422 verir; `@everyone` tek EVERYONE satırı + diğer participant’lara bildirim; yazar zil almaz; USER+everyone overlap’te tek bildirim.
