# Tasks

## 1. Sözleşme

- [x] 1.1 `packages/contracts/src/errors/error-code.ts` içine `WORKSPACE_NOT_FOUND`, `ROOM_NOT_FOUND`, `MESSAGE_NOT_FOUND`, `ROOM_KIND_INVALID`, `ROOM_INSUFFICIENT_ROLE`, `ROOM_LAST_OWNER`, `ROOM_PARTICIPANT_EXISTS` ekle ve varsayılan status'leri sırasıyla 404, 404, 404, 409, 403, 409, 409 yap. `pnpm --filter @abinest/contracts typecheck` geçtiğini doğrula.
- [x] 1.2 `packages/contracts/src/workspaces/` ve `rooms/` altında workspace, oda, katılımcı, dizin, `POST /rooms/private`, `POST /rooms/group` Zod şemalarını ekle. Oda türü `ANNOUNCEMENT | CHAT | PRIVATE | GROUP`. Mesaj yazarı `{ id, email, name }`. `packages/contracts/src/index.ts` re-export etsin. `pnpm --filter @abinest/contracts typecheck` geçtiğini doğrula.
- [x] 1.3 `packages/contracts/src/messages/` altında mesaj öğesi, imleçli liste, duyuru kökü oluşturma (`title` 1–120, `body` en fazla 4000, `parentId` yok), sohbet gövdesi (1–4000, `title`/`parentId` yok) ve cevap (`parentId` + `body`) şemalarını ekle. `pnpm --filter @abinest/contracts typecheck` geçtiğini doğrula.

## 2. Prisma

- [x] 2.1 `schema.prisma` içine `RoomKind`, `RoomParticipantRole`, `Workspace`, `Room`, `RoomParticipant`, `Message` ekle. `Project.workspaces` ve `User` üzerinde `messages` / `roomParticipants` ilişkilerini bağla. `directKey` olmasın. `pnpm --filter @abinest/api exec prisma validate` geçtiğini doğrula.
- [x] 2.2 `pnpm --filter @abinest/api db:create-migration -- --name chat-rooms` çalıştır. Migration SQL'ini elle yazma veya düzeltme. `pnpm --filter @abinest/api db:generate` çalıştır.

## 3. Slug

- [x] 3.1 `slugifyName(name, fallback)` yardımcısını `apps/api/src/common/slug.ts` içine taşı. `slugifyProjectName` `fallback: "project"` ile sarmalasın. `slug.spec.ts` mevcut proje örneklerini ve `workspace` / `room` fallback'lerini doğrulasın. `pnpm --filter @abinest/api test -- slug.spec.ts` geçtiğini doğrula.

## 4. Workspace ve proje odaları

- [x] 4.1 `apps/api/src/workspaces/` modülünü ekle: `POST/PATCH/DELETE /projects/:slug/workspaces/:workspaceSlug?`. Admin oluşturur/adlandırır/siler; üye `403 PROJECT_INSUFFICIENT_ROLE`; yabancı proje `404 PROJECT_NOT_FOUND`; silme workspace + odalar + mesajları cascade eder, projeyi silmez; slug `claimSlug` proje içinde. `workspaces.service.spec.ts` bu dalları Prisma mock ile doğrulasın. `pnpm --filter @abinest/api test -- workspaces.service.spec.ts` geçtiğini doğrula.
- [x] 4.2 Aynı modüle `POST/PATCH/DELETE /projects/:slug/workspaces/:workspaceSlug/rooms/:roomSlug?` ekle. Kind yalnız `ANNOUNCEMENT` veya `CHAT`; `PRIVATE`/`GROUP` `422`; katılımcı satırı yazılmasın; kind güncellemesi `422`; silme oda + mesajları silsin, workspace kalsın. Spec'teki üye/admin/404 dallarını `workspaces.service.spec.ts` içinde doğrula. `pnpm --filter @abinest/api test -- workspaces.service.spec.ts` geçtiğini doğrula.

## 5. Dizin, 1-1 ve grup

- [x] 5.1 `apps/api/src/rooms/` içinde `GET /directory` ekle: üye olunan projeler (ad sıralı) + workspace + `ANNOUNCEMENT`/`CHAT` odaları; çağıranın `PRIVATE`/`GROUP` odaları katılımcılarla; yabancı proje ve yabancı özel oda yok; `hiddenAt` dolu özel/grup oda dizininde kalsın; 1-1 `Room.name` yerine diğer kullanıcıyı dönsün. `rooms.service.spec.ts` bu birleştirmeyi doğrulasın. `pnpm --filter @abinest/api test -- rooms.service.spec.ts` geçtiğini doğrula.
- [x] 5.2 `POST /rooms/private` find-or-create: yoksa bir `PRIVATE` oda + iki `MEMBER` katılımcı; varsa aynı oda, üçüncü satır yok; self `422`; bilinmeyen kullanıcı `404 USER_NOT_FOUND`; katılımcı ekleme/çıkarma `409 ROOM_KIND_INVALID`. Spec senaryolarını `rooms.service.spec.ts` içinde doğrula. `pnpm --filter @abinest/api test -- rooms.service.spec.ts` geçtiğini doğrula.
- [x] 5.3 `POST /rooms/group`, `POST /rooms/:id/participants`, `DELETE /rooms/:id/participants/:userId`: en az iki diğer kullanıcı; çağıran `OWNER`; aynı küme ikinci grup açabilir; `MEMBER` leave eder, başkasını ekleyemez (`403 ROOM_INSUFFICIENT_ROLE`); son `OWNER` `409 ROOM_LAST_OWNER`; iki kişi kalınca kind `GROUP` kalır. `pnpm --filter @abinest/api test -- rooms.service.spec.ts` geçtiğini doğrula.
- [x] 5.4 `GET /rooms/:id`, `PATCH /rooms/:id/read`, `PATCH /rooms/:id/hidden`: proje odasını üye görür, yabancı `404 ROOM_NOT_FOUND`; özel/grupta yalnız katılımcı; `lastReadAt` yalnız çağıranın satırı; gizle odayı silmez; workspace odasında hide/read `409 ROOM_KIND_INVALID`. `pnpm --filter @abinest/api test -- rooms.service.spec.ts` geçtiğini doğrula.

## 6. Mesajlar

- [x] 6.1 `apps/api/src/messages/` içinde `GET/POST /rooms/:id/messages`: chat/1-1/grup düz akış, `createdAt desc`, imleç sayfa; duyuru listesi yalnız kökler; `CHAT` gövde 1–4000, `title`/`parentId` yok; duyuru kökünde `title` zorunlu; üye yazar, yabancı `404 ROOM_NOT_FOUND`; özel/grupta katılımcı gerekir. `messages.service.spec.ts` bu dalları doğrulasın. `pnpm --filter @abinest/api test -- messages.service.spec.ts` geçtiğini doğrula.
- [x] 6.2 `GET /messages/:id/replies` ve duyuru cevabı: `parentId` aynı odadaki kök; cevaba cevap `404 MESSAGE_NOT_FOUND`; chat/1-1/grup `parentId` veya replies `409 ROOM_KIND_INVALID`; varsayılan sıra `createdAt asc`; mesaj PATCH/DELETE ucu olmasın. `pnpm --filter @abinest/api test -- messages.service.spec.ts` geçtiğini doğrula.

## 7. Kablo ve Bruno

- [x] 7.1 `WorkspacesModule`, `RoomsModule`, `MessagesModule` `AppModule` import listesine ekle. Controller path'lerinin design.md tablosuyla örtüştüğünü doğrula.
- [x] 7.2 `bruno/` altında directory, workspaces, rooms, messages klasörleri ve her yeni uç için bir `.bru` ekle: `{{baseUrl}}`, bearer `{{accessToken}}`, örnek gövde sözleşmeyle aynı. Klasörlerin ve `.bru` dosyalarının durduğunu doğrula.

## 8. Doğrulama

- [x] 8.1 `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck` ve `pnpm --filter @abinest/api test` geçtiğini doğrula. Panel dosyasına dokunulmadığını `git diff -- apps/panel` boş (veya bu değişikliğe ait olmaması) ile doğrula.
