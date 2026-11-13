# Design

## Context

See proposal.md — Why. Mesaj create `MessagesService` transaction’ında sequence + `Message` yazar; commit sonrası realtime ve unread yayınlanır. Bildirimler `NotificationService.notify` + `ProjectNotifier` kalıbıyla feature’dan çağrılır. Panel gövdesi TipTap markdown (`RichMessageField`) ve `renderMessageMarkdown`. CHAT/ANNOUNCEMENT dizininde participant listesi yoktur; PRIVATE/GROUP’ta vardır. Read cursor `RoomParticipant` satırlarıyla tutulur.

## Goals / Non-Goals

**Goals:**

- Create yolunda body parse → doğrula → `MessageMention` aynı transaction.
- Commit sonrası yazar hariç dedupe’lu `message.mentioned` in-app fan-out.
- Oda bazlı aday API + TipTap `@` popover + renderer’da mention basımı.

**Non-Goals:**

- Mentions inbox / stream filtresi, email-SMS kanalı, `@here`, mesaj edit ile mention yeniden sync.
- Proje membership’ini mention kümesi yapmak.

## Decisions

### Schema: USER satırları + tek EVERYONE satırı

`MessageMentionKind` = `USER` | `EVERYONE`. `USER` için `userId` zorunlu; `@@unique([messageId, userId])`. `EVERYONE` için `userId` null; mesaj başına en fazla bir satır create sırasında dedupe ile garanti (PostgreSQL null unique çoklu null’a izin verir; partial unique Prisma create-only ile zorlanmaz).

Alternatif: `@everyone`’ı N `USER` satırına expand etmek — “everyone var mı?” birinci sınıf kaybolur; reddedildi.

### Body token

Kullanıcı: `@[Display](user:<cuid>)`. Global: literal `@everyone`. Shared parse (`@abinest/contracts` veya api-local saf fonksiyon) create ve panel renderer’da aynı şekli tanır. TipTap Mention extension markdown serialize/deserialize bu şekle bağlanır.

Alternatif: düz `@name` — rename ve çakışma kırılgan; reddedildi.

### Create pipeline

```mermaid
sequenceDiagram
  participant Panel
  participant API as MessagesService
  participant DB
  participant Notify as MentionNotifier

  Panel->>API: POST message body
  API->>API: parse mention tokens
  API->>DB: load RoomParticipant ids
  alt invalid target or self
    API-->>Panel: 422 MENTION_INVALID
  else valid
    API->>DB: tx message + MessageMention rows
    API->>API: emit realtime after commit
    API->>Notify: fan-out after commit
    Notify->>DB: Notification per target user
    API-->>Panel: message
  end
```

Doğrulama: her `user:<id>` ∈ room participants ve `id !== authorId`. `@everyone` yalnız index satırı; expand notify’da. Announcement boş body → mention yok.

Fan-out hedefleri = `USER.userId` ∪ (EVERYONE varsa participants) − author; Set ile dedupe. `mentionKind`: doğrudan USER varsa `USER`, değilse `EVERYONE`. `NOTIFICATION_ENABLED` false ise notify no-op; mention satırları durur.

`MentionNotifier` `ProjectNotifier` gibi feature-local; queue fail bir alıcıda diğerlerini kesmez.

### Candidates endpoint

`GET` rooms/:id/mention/search, query `q` optional. Görünürlük mevcut room get ile aynı. Response: `{ everyone: true, users: PublicUser[] }`. `q` yok → users en fazla 5, name asc + id. `q` var → name/email ILIKE, max 20, caller hariç. Panel TanStack Query ile `@` sonrası çağırır.

### Panel

`RichMessageField` TipTap Mention + Suggestion; popover Naive UI veya hafif liste. Open iken Enter submit’i engeller (mevcut keydown’a bağlanır). `renderMessageMarkdown`: mention token’ları sanitize edilmiş span/chip; `user:` link’i http gibi açılmaz.

## Risks / Trade-offs

- [CHAT participant seyrek] → `@everyone` yalnız cursor açmışları kapsar; ürün kararı. Mitigation: spec’te participant kümesi net.
- [Sahte Display text] → id doğrulanır, Display serbest; XSS renderer sanitize ile kesilir.
- [Notify after commit fail] → mention satırı kalır, bildirim eksik; join notifier ile aynı trade-off. Mitigation: per-recipient try/log.
- [MENTION_INVALID yeni kod] → contracts + panel i18n gerekir.

## Migration Plan

1. Prisma schema + `pnpm --filter @abinest/api db:create-migration -- --name message-mentions`.
2. Local/dev: hard reset (backfill yok).
3. Deploy: migration apply ops sürecinde; kod mention’sız body’lerle uyumlu kalır.
4. Rollback: feature flag yok; migration reverse ops kararı. Mention satırları cascade ile message’a bağlı.

## Open Questions

Yok — keşif kararları proposal/specs’e işlendi.
