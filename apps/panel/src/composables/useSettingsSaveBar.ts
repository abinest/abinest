import {
  type InjectionKey,
  inject,
  onBeforeUnmount,
  provide,
  type Ref,
  shallowReactive,
} from "vue";

export interface SaveBarChange {
  field: string;
  label: string;
  from: string;
  to: string;
}

export interface SaveBarEntry {
  label(): string;
  changes(): SaveBarChange[];
  dirty: Readonly<Ref<boolean>>;
  invalid: Readonly<Ref<boolean>>;
  error: Readonly<Ref<string | null>>;
  /** Resolves to whether the changes were stored. */
  save(): Promise<boolean>;
  reset(): void;
}

const saveBarKey: InjectionKey<Set<SaveBarEntry>> = Symbol("settings-save-bar");

export function provideSettingsSaveBar(): Set<SaveBarEntry> {
  const entries = shallowReactive(new Set<SaveBarEntry>());
  provide(saveBarKey, entries);
  return entries;
}

export function useSaveBarEntry(entry: SaveBarEntry): void {
  const entries = inject(saveBarKey, null);
  entries?.add(entry);
  onBeforeUnmount(() => entries?.delete(entry));
}
