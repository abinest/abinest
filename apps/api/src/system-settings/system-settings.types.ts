import {
  type SystemSettingGroup,
  type SystemSettingSecretField,
  type SystemSettingValues,
} from "@abinest/contracts";

/** Stored form of a secret field inside a group's JSON row. */
export interface EncryptedSecret {
  $enc: { v: 1; kid: string; iv: string; tag: string; ct: string };
}

export type DecryptedSecret = { state: "set"; value: string } | { state: "unreadable" };

/**
 * Group as consumers inside the API see it: values plus decrypted secrets. An unset or
 * unreadable secret is `undefined`.
 */
export type RuntimeSystemSettings<G extends SystemSettingGroup> = SystemSettingValues<G> &
  Record<SystemSettingSecretField<G>, string | undefined>;

export const SYSTEM_SETTINGS_CHANGED_EVENT = "system-settings.changed";

export interface SystemSettingsChangedEvent {
  group: SystemSettingGroup;
}
