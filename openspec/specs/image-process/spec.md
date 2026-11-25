# image-process Specification

## Purpose

Synchronous, HTTP-free image transform: the caller provides a buffer and a list of named profiles; the system returns webp variant bytes for each profile in the catalog. Persistent storage and the file API are outside this capability.

## Requirements

### Requirement: Named profile catalog defines four webp variants
The image process capability MUST expose exactly these named profiles and MUST NOT accept caller-supplied width, height, fit, format, or quality overrides: `thumb` MUST be 64 by 64 pixels with cover fit, webp format, and quality 80; `sm` MUST be 256 by 256 pixels with cover fit, webp format, and quality 80; `md` MUST constrain width to 800 pixels with inside fit, webp format, and quality 80; `lg` MUST constrain width to 1600 pixels with inside fit, webp format, and quality 80. Processing MUST NOT enlarge a source smaller than the requested geometry. Animated sources MUST contribute only the first frame.

#### Scenario: Catalog names are fixed
- **WHEN** a caller requests profiles `thumb` and `md`
- **THEN** the system produces two variants named `thumb` and `md` using the catalog geometry and webp encoding above

#### Scenario: No caller geometry override
- **WHEN** a caller attempts to supply custom width or format instead of a catalog name
- **THEN** the system does not accept that as a profile identity; only the four catalog names are valid profile inputs

### Requirement: Process accepts a buffer and an ordered profile list
A caller MUST be able to process one image buffer with a non-empty list of catalog profile names. On success the system MUST return one result per requested profile, in the same order as the input list. Each result MUST include the profile `name`, the encoded `buffer`, `mimeType` of `image/webp`, a non-negative `byteSize`, and positive integer `width` and `height` of the produced image. The system MUST NOT write to object storage, MUST NOT create or update a `File` row, MUST NOT enqueue a job, and MUST NOT expose an HTTP route for this capability.

#### Scenario: Multiple profiles succeed in order
- **WHEN** a caller processes a valid JPEG buffer with profiles `["sm", "lg"]`
- **THEN** the result has length 2, the first item has `name` `sm` and `mimeType` `image/webp`, and the second item has `name` `lg`

#### Scenario: No persistence side effects
- **WHEN** a caller successfully processes a buffer
- **THEN** no storage object and no database file row are created as a result of that call alone

### Requirement: Invalid profile lists are rejected
An empty profile list MUST be rejected with `VALIDATION_FAILED` and MUST NOT produce variants. A list that contains a name outside the catalog MUST be rejected with `VALIDATION_FAILED` and MUST NOT produce variants. A list that contains the same catalog name more than once MUST be rejected with `VALIDATION_FAILED` and MUST NOT produce variants.

#### Scenario: Empty list
- **WHEN** a caller processes a valid image buffer with an empty profile list
- **THEN** the system rejects with `VALIDATION_FAILED` and returns no variants

#### Scenario: Unknown profile name
- **WHEN** a caller includes `xl` in the profile list
- **THEN** the system rejects with `VALIDATION_FAILED` and returns no variants

#### Scenario: Duplicate profile name
- **WHEN** a caller requests `["thumb", "thumb"]`
- **THEN** the system rejects with `VALIDATION_FAILED` and returns no variants

### Requirement: Unprocessable image input fails with IMAGE_PROCESS_FAILED
When the buffer is empty, is not a decodable raster image of a supported type, or encoding a variant fails, the system MUST reject with `IMAGE_PROCESS_FAILED` and MUST NOT return a partial list of variants. Supported source types for decoding MUST include JPEG, PNG, GIF, and WebP.

#### Scenario: Non-image buffer
- **WHEN** a caller passes a plain-text buffer with a valid profile list
- **THEN** the system rejects with `IMAGE_PROCESS_FAILED` and returns no variants

#### Scenario: Partial results are not returned
- **WHEN** processing fails while producing the second of two requested profiles
- **THEN** the caller receives `IMAGE_PROCESS_FAILED` and no successful first variant is returned as a completed result set
