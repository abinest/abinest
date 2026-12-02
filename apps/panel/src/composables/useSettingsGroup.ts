import {
  type ResolvedSystemSettings,
  type SystemSettingGroup,
  type SystemSettingPatch,
  systemSettingPatchSchema,
  type SystemSettingSecretField,
  type SystemSettingValues,
  systemSettingValuesSchema,
} from "@abinest/contracts";
import { computed, type ComputedRef, type ShallowRef, shallowRef } from "vue";

type SecretName<G extends SystemSettingGroup> = SystemSettingSecretField<G> & string;

export interface SettingChange {
  field: string;
  from: unknown;
  to: unknown;
  /** For a secret, `from` and `to` only say whether a value exists. */
  secret?: boolean;
}

export interface SettingsGroupDraft<G extends SystemSettingGroup> {
  group: G;
  /** Server values with the admin's edits applied. Secret fields are never read from here. */
  values: ComputedRef<SystemSettingValues<G>>;
  /** Per secret: a string replaces the stored value, `null` removes it, absent keeps it. */
  secrets: ShallowRef<Partial<Record<SecretName<G>, string | null>>>;
  /** The changed fields only, or `undefined` when nothing changed. */
  patch: ComputedRef<SystemSettingPatch<G> | undefined>;
  /** Fields the contracts reject, including the cross-field rules that need the whole group. */
  invalidFields: ComputedRef<ReadonlySet<string>>;
  /** `null` is a cleared input; `invalidFields` rejects it where the contract does. */
  set<K extends keyof SystemSettingValues<G>>(
    field: K,
    value: SystemSettingValues<G>[K] | null,
  ): void;
  setSecret(field: SecretName<G>, value: string | null | undefined): void;
  changes: ComputedRef<SettingChange[]>;
  reset(): void;
}

/**
 * The draft of one settings group. Only the admin's edits are held here, on top of the server
 * values, so a save or a refetch shows what the API returned while untouched input survives.
 */
export function useSettingsGroup<G extends SystemSettingGroup>(
  group: G,
  saved: () => ResolvedSystemSettings<G>,
): SettingsGroupDraft<G> {
  type Values = SystemSettingValues<G>;

  const edits = shallowRef<Partial<Values>>({});
  const secrets = shallowRef<Partial<Record<SecretName<G>, string | null>>>({});

  // Safe: the extra secret keys from `saved()` are never read through `values`.
  const values = computed(() => ({ ...saved(), ...edits.value }) as Values);

  function set<K extends keyof Values>(field: K, value: Values[K] | null): void {
    edits.value = { ...edits.value, [field]: value };
  }

  function setSecret(field: SecretName<G>, value: string | null | undefined): void {
    const next = { ...secrets.value };
    if (value === undefined || value === "") {
      delete next[field];
    } else {
      next[field] = value;
    }
    secrets.value = next;
  }

  const patch = computed<SystemSettingPatch<G> | undefined>(() => {
    // Safe: both are plain objects keyed by field name.
    const stored = saved() as Record<string, unknown>;
    const changed = Object.entries(edits.value as Record<string, unknown>).filter(
      ([field, value]) => !sameValue(value, stored[field]),
    );
    const entries = [...changed, ...Object.entries(secrets.value)];
    // Safe: built only from this group's own fields and secrets.
    return entries.length > 0 ? (Object.fromEntries(entries) as SystemSettingPatch<G>) : undefined;
  });

  const invalidFields = computed<ReadonlySet<string>>(() => {
    if (!patch.value) {
      return new Set();
    }
    const stored = saved() as Record<string, unknown>;
    const candidate = Object.fromEntries(
      Object.keys(stored)
        .filter((field) => !isSecretState(stored[field]))
        // Safe: reading one of the group's own value fields by name.
        .map((field) => [field, (values.value as Record<string, unknown>)[field]]),
    );
    const results = [
      systemSettingValuesSchema(group).safeParse(candidate),
      systemSettingPatchSchema(group).safeParse(patch.value),
    ];
    return new Set(
      results.flatMap((result) =>
        result.success ? [] : result.error.issues.map((issue) => String(issue.path[0])),
      ),
    );
  });

  const changes = computed<SettingChange[]>(() => {
    // Safe: both are plain objects keyed by field name.
    const stored = saved() as Record<string, unknown>;
    const fields = Object.entries(edits.value as Record<string, unknown>)
      .filter(([field, value]) => !sameValue(value, stored[field]))
      .map(([field, value]) => ({ field, from: stored[field], to: value }));
    const replaced = Object.entries(secrets.value).map(([field, value]) => {
      const current = stored[field];
      return {
        field,
        // Safe: `isSecretState` has just checked for the `state` key.
        from: isSecretState(current) && (current as { state: string }).state !== "unset",
        to: value !== null,
        secret: true,
      };
    });
    return [...fields, ...replaced];
  });

  function reset(): void {
    edits.value = {};
    secrets.value = {};
  }

  return { group, values, secrets, patch, invalidFields, set, setSecret, changes, reset };
}

/** List settings are sets, so a re-added entry in another position is no change. */
function sameValue(next: unknown, stored: unknown): boolean {
  if (Array.isArray(next) && Array.isArray(stored)) {
    return next.length === stored.length && next.every((item) => stored.includes(item));
  }
  return next === stored;
}

function isSecretState(value: unknown): boolean {
  return typeof value === "object" && value !== null && "state" in value;
}
