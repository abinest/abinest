# Spec Delta

## MODIFIED Requirements

### Requirement: Only the uploader deletes a file
A signed-in caller MUST be able to delete a file they uploaded when that file has no `MessageAttachment` row. A successful delete MUST remove the `File` row and the stored object and MUST respond with `204`. A later metadata or content GET for that id MUST return `404` and `FILE_NOT_FOUND`. When the file is attached to a message, `DELETE /files/:id` MUST respond with `409` and `FILE_IN_USE` and MUST NOT remove the row or the object. A missing id, or a file uploaded by someone else, MUST produce `404` and `FILE_NOT_FOUND` and MUST NOT remove the row or the object. A request without a valid session MUST be rejected with `401`. The system MUST NOT expose an operation that lists files or replaces bytes after create.

#### Scenario: Uploader deletes
- **WHEN** the uploader deletes their file that is not attached to a message
- **THEN** the response is `204` and a later content GET returns `404` and `FILE_NOT_FOUND`

#### Scenario: Other user cannot delete
- **WHEN** a signed-in user who did not upload the file deletes it
- **THEN** the system responds with `404` and `FILE_NOT_FOUND` and the file remains

#### Scenario: Attached file cannot be deleted
- **WHEN** the uploader deletes a file that is attached to a message
- **THEN** the system responds with `409` and `FILE_IN_USE` and the file remains
