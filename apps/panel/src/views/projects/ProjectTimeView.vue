<script setup lang="ts">
import {
  currentWeekIso,
  formatWeekdayDate,
  isCalendarDate,
  type SaveWeekInput,
  type TimesheetEntry,
  type WeekGrid,
  saveWeekSchema,
  shiftWeek,
  weekIsoFromTimestamp,
  weekStartIso,
  weekTimestamp,
} from "@abinest/contracts";
import { ChevronLeftIcon, ChevronRightIcon, Trash2Icon } from "@lucide/vue";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  NAlert,
  NButton,
  NCard,
  NDatePicker,
  NEllipsis,
  NFlex,
  NForm,
  NFormItem,
  NGi,
  NGrid,
  NInputNumber,
  NSelect,
  NTable,
  NText,
  NTooltip,
  useDialog,
  useMessage,
} from "naive-ui";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";

import {
  type DraftRow,
  type WeekdayKey,
  WEEKDAY_KEYS,
  draftFromRows,
  formatHours,
  hoursFromSeconds,
  secondsFromHours,
  snapshotOf,
  toSaveRows,
  weekDates,
} from "./week-grid";

import { projectsApi } from "@/api/projects.api";
import { queryKeys } from "@/api/query-keys";
import { timesheetApi } from "@/api/timesheet.api";
import PageTitle from "@/components/page-title/PageTitle.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const message = useMessage();
const dialog = useDialog();
const { messageFor } = useErrorMessage();

const entryProject = ref(typeof route.query.project === "string" ? route.query.project : "");
const week = computed(() => (typeof route.query.week === "string" ? route.query.week : ""));
const draft = ref<DraftRow[]>([]);
const saved = ref<DraftRow[]>([]);
const saveError = ref<string | null>(null);
const entryPick = ref<string | null>(null);
const entryQuery = ref("");
const entrySearch = ref("");
const entrySelectKey = ref(0);
const entryMenuWanted = ref(false);
const projectMenuWanted = ref(false);

const projectsQuery = useInfiniteQuery({
  queryKey: queryKeys.projects.list,
  queryFn: ({ pageParam }) => projectsApi.list({ limit: 20, cursor: pageParam }),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
});

const projects = computed(() => projectsQuery.data.value?.pages.flatMap((page) => page.data) ?? []);
const projectOptions = computed(() =>
  projects.value.map((project) => ({ label: project.name, value: project.slug })),
);
const projectsLoaded = computed(
  () =>
    !projectsQuery.isPending.value &&
    !projectsQuery.isFetchingNextPage.value &&
    !projectsQuery.hasNextPage.value &&
    !projectsQuery.isError.value,
);
const projectMenuOpen = computed(() => projectMenuWanted.value && projectsLoaded.value);

const dates = computed(() => (isCalendarDate(week.value) ? weekDates(week.value) : []));
const columns = computed(() =>
  WEEKDAY_KEYS.flatMap((day, index) => {
    const iso = dates.value[index];
    return iso ? [{ day, iso }] : [];
  }),
);
const isDirty = computed(
  () => snapshotOf(draft.value, dates.value) !== snapshotOf(saved.value, dates.value),
);

const MAX_DAY_SECONDS = 86_400;

function dayOver(seconds: number): boolean {
  return seconds > MAX_DAY_SECONDS;
}

function sumSeconds(values: (number | null | undefined)[]): number {
  return values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
}

function rowTotal(row: DraftRow): number {
  return sumSeconds(dates.value.map((iso) => row.seconds[iso]));
}

const dayTotals = computed(() =>
  columns.value.map((column) => sumSeconds(draft.value.map((row) => row.seconds[column.iso]))),
);
const weekTotal = computed(() => sumSeconds(dayTotals.value));

const gridQuery = useQuery({
  queryKey: computed(() => queryKeys.timesheet.week(week.value)),
  queryFn: () => timesheetApi.get(week.value),
  enabled: computed(() => week.value.length > 0),
});

const weekValue = computed(() => (isCalendarDate(week.value) ? weekTimestamp(week.value) : null));
const canAddEntry = computed(
  () =>
    entryProject.value.length > 0 &&
    (entryQuery.value.trim().length > 0 || Boolean(entryPick.value?.trim())),
);

const entriesQuery = useQuery({
  queryKey: computed(() => queryKeys.timesheet.entries(entryProject.value, entrySearch.value)),
  queryFn: () => timesheetApi.entries(entryProject.value, entrySearch.value || undefined),
  enabled: computed(() => entryProject.value.length > 0),
  placeholderData: (previousData, previousQuery) => {
    if (previousQuery?.queryKey[2] !== entryProject.value) {
      return undefined;
    }
    return previousData;
  },
});

const catalog = computed(() => entriesQuery.data.value ?? []);
const entryOptions = computed(() => {
  const used = new Set(
    draft.value.filter((row) => row.projectSlug === entryProject.value).map((row) => row.title),
  );
  return catalog.value
    .filter((entry) => !used.has(entry.title))
    .map((entry) => ({ label: entry.title, value: entry.id }));
});
const entryMenuOpen = computed(() => entryMenuWanted.value && !entriesQuery.isPending.value);
function dayLabel(day: WeekdayKey): string {
  if (!isCalendarDate(week.value)) {
    return "";
  }
  return formatWeekdayDate(week.value, day, locale.value);
}

function timeRoute(nextWeek: string) {
  const query: Record<string, string> = {};
  const project = typeof route.query.project === "string" ? route.query.project : "";
  if (project) {
    query.project = project;
  }
  if (nextWeek) {
    query.week = nextWeek;
  }
  return { name: "time" as const, query };
}

watch(
  () =>
    projectsQuery.hasNextPage.value &&
    !projectsQuery.isFetchingNextPage.value &&
    !projectsQuery.isFetchNextPageError.value,
  (shouldFetch) => {
    if (shouldFetch) {
      void projectsQuery.fetchNextPage();
    }
  },
);

watch(
  () => week.value,
  (currentWeek) => {
    const nextWeek = isCalendarDate(currentWeek) ? weekStartIso(currentWeek) : currentWeekIso();
    if (nextWeek === currentWeek) {
      return;
    }
    void router.replace(timeRoute(nextWeek));
  },
  { immediate: true },
);

watch(
  () => (typeof route.query.project === "string" ? route.query.project : ""),
  (next) => {
    if (next === entryProject.value) {
      return;
    }
    entryProject.value = next;
    entrySearch.value = "";
    entryPick.value = null;
    entryQuery.value = "";
  },
);

watch(
  () => gridQuery.data.value,
  (grid) => {
    if (!grid || isDirty.value) {
      return;
    }
    applyGrid(grid);
  },
);

const saveWeek = useMutation({
  mutationFn: (input: SaveWeekInput) => timesheetApi.save(week.value, input),
  onSuccess: (grid) => {
    saveError.value = null;
    message.success(t("time.saved"));
    applyGrid(grid);
    queryClient.setQueryData(queryKeys.timesheet.week(week.value), grid);
  },
  onError: (error: unknown) => {
    saveError.value = messageFor(error);
  },
});

function applyGrid(grid: WeekGrid): void {
  const nextDates = weekDates(grid.week);
  draft.value = draftFromRows(grid.rows, nextDates);
  saved.value = draftFromRows(grid.rows, nextDates);
}

function copyDraft(rows: DraftRow[]): DraftRow[] {
  return rows.map((row) => ({ ...row, seconds: { ...row.seconds } }));
}

function confirmDiscard(): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: boolean) => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(value);
    };

    dialog.warning({
      title: t("time.unsavedTitle"),
      content: t("time.unsavedConfirm"),
      positiveText: t("time.discard"),
      negativeText: t("common.cancel"),
      onPositiveClick: () => {
        finish(true);
      },
      onNegativeClick: () => {
        finish(false);
      },
      onClose: () => {
        finish(false);
      },
    });
  });
}

async function goToWeek(next: string): Promise<void> {
  if (!next || next === week.value) {
    return;
  }
  if (isDirty.value) {
    const discard = await confirmDiscard();
    if (!discard) {
      return;
    }
    draft.value = copyDraft(saved.value);
  }
  await router.replace(timeRoute(next));
}

function shift(weeks: number): void {
  if (!isCalendarDate(week.value)) {
    return;
  }
  void goToWeek(shiftWeek(week.value, weeks));
}

function onPickWeek(value: number | null): void {
  if (value === null) {
    return;
  }
  void goToWeek(weekIsoFromTimestamp(value));
}

function onEntrySearch(value: string): void {
  entryQuery.value = value;
  const trimmed = value.trim();
  entrySearch.value = trimmed.length >= 3 ? trimmed : "";
}

function onEntryMenu(show: boolean): void {
  entryMenuWanted.value = show;
}

function onProjectMenu(show: boolean): void {
  projectMenuWanted.value = show;
}

function onProject(value: string | number | null): void {
  const next = typeof value === "string" ? value : "";
  if (next === entryProject.value) {
    return;
  }
  entryProject.value = next;
  entrySearch.value = "";
  entryPick.value = null;
  entryQuery.value = "";
  entryMenuWanted.value = false;
}

function setHours(row: DraftRow, iso: string, hours: number | null): void {
  row.seconds[iso] = secondsFromHours(hours);
}

function blankSeconds(): Record<string, number | null> {
  return Object.fromEntries(dates.value.map((iso) => [iso, null]));
}

function addEntry(): void {
  const project = projects.value.find((item) => item.slug === entryProject.value);
  const typed = entryQuery.value.trim();
  const picked = catalog.value.find((entry) => entry.id === entryPick.value);
  const usePicked = Boolean(picked && (typed.length === 0 || typed === picked.title));
  const title = usePicked ? (picked?.title ?? "") : typed;
  if (!project || !title) {
    return;
  }

  const existing = usePicked ? picked : catalog.value.find((entry) => entry.title === typed);
  const taken = draft.value.some(
    (row) => row.projectSlug === project.slug && row.title.trim() === title,
  );

  if (existing) {
    addExisting(existing, project);
  } else if (!taken) {
    draft.value.push({
      key: crypto.randomUUID(),
      entryId: null,
      projectSlug: project.slug,
      projectName: project.name,
      title,
      description: "",
      seconds: blankSeconds(),
    });
  }

  entryPick.value = null;
  entryQuery.value = "";
  entrySearch.value = "";
  entryMenuWanted.value = false;
  entrySelectKey.value += 1;
}

function addExisting(entry: TimesheetEntry, project: { slug: string; name: string }): void {
  if (
    draft.value.some(
      (row) =>
        row.projectSlug === project.slug && (row.entryId === entry.id || row.title === entry.title),
    )
  ) {
    return;
  }
  draft.value.push({
    key: entry.id,
    entryId: entry.id,
    projectSlug: project.slug,
    projectName: project.name,
    title: entry.title,
    description: entry.description ?? "",
    seconds: blankSeconds(),
  });
}

function removeRow(key: string): void {
  draft.value = draft.value.filter((row) => row.key !== key);
}

function onSave(): void {
  const parsed = saveWeekSchema.safeParse({ rows: toSaveRows(draft.value, dates.value) });
  if (!parsed.success) {
    saveError.value = t("errors.VALIDATION_FAILED");
    return;
  }
  saveError.value = null;
  saveWeek.mutate(parsed.data);
}

function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (!isDirty.value) {
    return;
  }
  event.preventDefault();
  event.returnValue = "";
}

onMounted(() => {
  globalThis.addEventListener("beforeunload", onBeforeUnload);
});

onUnmounted(() => {
  globalThis.removeEventListener("beforeunload", onBeforeUnload);
});

onBeforeRouteLeave(() => {
  if (!isDirty.value) {
    return true;
  }
  return confirmDiscard();
});
</script>

<template>
  <NFlex vertical :size="20">
    <PageTitle :title="t('time.title')" />
    <NText v-if="projectsQuery.isError.value" type="error">
      {{ messageFor(projectsQuery.error.value) }}
    </NText>

    <NAlert v-if="isDirty" type="warning" :show-icon="true">
      {{ t("time.unsaved") }}
    </NAlert>

    <NGrid :cols="2">
      <NGi>
        <NForm inline label-placement="top" :show-feedback="false">
          <NFormItem :label="t('time.project')" :show-feedback="false">
            <NSelect
              class="project-select"
              :value="entryProject || null"
              :options="projectOptions"
              :placeholder="t('time.project')"
              :loading="!projectsLoaded && !projectsQuery.isError.value"
              :show="projectMenuOpen"
              filterable
              @update:show="onProjectMenu"
              @update:value="onProject"
            />
          </NFormItem>
          <NFormItem :label="t('time.work')" :show-feedback="false">
            <NSelect
              :key="entrySelectKey"
              v-model:value="entryPick"
              class="entry-select"
              remote
              :disabled="!entryProject"
              :options="entryOptions"
              :placeholder="t('time.entry')"
              :loading="entryProject.length > 0 && entriesQuery.isPending.value"
              :show="entryMenuOpen"
              filterable
              tag
              clearable
              @update:show="onEntryMenu"
              @search="onEntrySearch"
            />
          </NFormItem>
          <NFormItem label=" " :show-feedback="false">
            <NButton type="primary" secondary :disabled="!canAddEntry" @click="addEntry">
              {{ t("time.addRow") }}
            </NButton>
          </NFormItem>
        </NForm>
        <NText v-if="!projectsQuery.isPending.value && projects.length === 0" depth="3">
          {{ t("projects.empty") }}
        </NText>
      </NGi>
      <NGi class="week-controls">
        <NButton
          secondary
          :disabled="!week"
          :aria-label="t('time.previousWeek')"
          @click="shift(-1)"
        >
          <ChevronLeftIcon :size="18" />
        </NButton>
        <NDatePicker
          class="week-picker"
          :value="weekValue"
          type="week"
          @update:value="onPickWeek"
        />
        <NButton secondary :disabled="!week" :aria-label="t('time.nextWeek')" @click="shift(1)">
          <ChevronRightIcon :size="18" />
        </NButton>
      </NGi>
    </NGrid>

    <NText v-if="gridQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <NText v-else-if="gridQuery.isError.value" type="error">
      {{ messageFor(gridQuery.error.value) }}
    </NText>

    <template v-else>
      <NCard size="small">
        <NTable class="timesheet-table" :bordered="false" striped size="small">
          <thead>
            <tr>
              <th class="work-column">{{ t("time.work") }}</th>
              <th v-for="column in columns" :key="column.iso" class="day-column">
                <NFlex vertical :size="0">
                  <NText strong>{{ t(`time.days.${column.day}`) }}</NText>
                  <NText class="day-label" depth="3">{{ dayLabel(column.day) }}</NText>
                </NFlex>
              </th>
              <th class="total-column">{{ t("time.total") }}</th>
              <th class="actions-column" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in draft" :key="row.key">
              <td>
                <NFlex class="entry-label" vertical :size="0">
                  <NEllipsis class="entry-ellipsis">{{ row.title }}</NEllipsis>
                  <NEllipsis class="entry-ellipsis">
                    <NText class="project-label" depth="3">{{ row.projectName }}</NText>
                  </NEllipsis>
                </NFlex>
              </td>
              <td v-for="column in columns" :key="`${row.key}-${column.iso}`">
                <NInputNumber
                  :value="hoursFromSeconds(row.seconds[column.iso] ?? null)"
                  :min="0"
                  :max="24"
                  :step="0.25"
                  :show-button="false"
                  placeholder="-"
                  class="timesheet-input"
                  @update:value="(hours) => setHours(row, column.iso, hours)"
                />
              </td>
              <td>
                <NText>{{ formatHours(rowTotal(row)) }}</NText>
              </td>
              <td>
                <NButton
                  quaternary
                  circle
                  type="error"
                  size="small"
                  :aria-label="t('time.removeRow')"
                  @click="removeRow(row.key)"
                >
                  <Trash2Icon :size="16" />
                </NButton>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td>
                <NText strong>{{ t("time.total") }}</NText>
              </td>
              <td v-for="(column, index) in columns" :key="`total-${column.iso}`">
                <NTooltip v-if="dayOver(dayTotals[index] ?? 0)">
                  <template #trigger>
                    <span>
                      <NText strong type="warning">{{ formatHours(dayTotals[index] ?? 0) }}</NText>
                    </span>
                  </template>
                  {{ t("time.dayOver") }}
                </NTooltip>
                <NText v-else strong>{{ formatHours(dayTotals[index] ?? 0) }}</NText>
              </td>
              <td>
                <NText strong>{{ formatHours(weekTotal) }}</NText>
              </td>
              <td />
            </tr>
          </tfoot>
        </NTable>

        <NFlex class="save-controls" justify="end" align="center" :size="12">
          <NText v-if="saveError" type="error">{{ saveError }}</NText>
          <NButton
            type="primary"
            :disabled="!isDirty"
            :loading="saveWeek.isPending.value"
            @click="onSave"
          >
            {{ t("time.save") }}
          </NButton>
        </NFlex>
      </NCard>
    </template>
  </NFlex>
</template>

<style scoped>
.project-select {
  width: 220px;
}

.entry-select {
  width: 280px;
}

.week-controls {
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  gap: 8px;
}

.week-picker {
  width: 140px;
}

.timesheet-table {
  width: 100%;
  table-layout: fixed;
}

.work-column {
  width: 15%;
}

.day-column {
  width: 6ch;
}

.day-label,
.project-label {
  font-size: 12px;
}

.total-column {
  width: 5ch;
}

.actions-column {
  width: 40px;
}

.entry-label,
.entry-ellipsis {
  min-width: 0;
}

.timesheet-input {
  width: 100%;
  text-align: center;
}

.timesheet-input :deep(.n-input-wrapper) {
  padding-left: 0 !important;
  padding-right: 0 !important ;
}

.save-controls {
  margin-top: 16px;
}
</style>
