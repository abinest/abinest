import { defineStore } from "pinia";
import { ref } from "vue";

/** Public identity fields used by the readonly person preview and dialog. */
export interface PersonIdentity {
  id: string;
  email: string;
  name: string | null;
  avatarUpdatedAt: string | Date | null;
}

/** Client UI state for the shared person-profile dialog host. */
export const usePersonProfileStore = defineStore("personProfile", () => {
  const dialogPerson = ref<PersonIdentity | null>(null);

  function openDialog(person: PersonIdentity): void {
    dialogPerson.value = person;
  }

  function closeDialog(): void {
    dialogPerson.value = null;
  }

  return {
    dialogPerson,
    openDialog,
    closeDialog,
  };
});
