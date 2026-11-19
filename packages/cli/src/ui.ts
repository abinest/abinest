import * as clack from "@clack/prompts";

export interface UiSpinner {
  start(message: string): void;
  stop(message: string): void;
  fail(message: string): void;
}

/** What `abinest create` needs from a terminal; `null` from a prompt means the author cancelled. */
export interface CreateUi {
  intro(title: string): void;
  text(options: {
    message: string;
    defaultValue: string;
    validate?: (value: string) => string | undefined;
  }): Promise<string | null>;
  confirm(options: { message: string; initialValue: boolean }): Promise<boolean | null>;
  spinner(): UiSpinner;
  warn(message: string): void;
  cancel(message: string): void;
  outro(message: string): void;
}

export function createClackUi(): CreateUi {
  return {
    intro: (title) => {
      clack.intro(title);
    },
    text: async (options) => {
      const answer = await clack.text({
        message: options.message,
        placeholder: options.defaultValue,
        defaultValue: options.defaultValue,
        validate: (value) => options.validate?.(value ?? options.defaultValue),
      });
      return clack.isCancel(answer) ? null : answer;
    },
    confirm: async (options) => {
      const answer = await clack.confirm(options);
      return clack.isCancel(answer) ? null : answer;
    },
    spinner: () => {
      const spinner = clack.spinner();
      return {
        start: (message) => {
          spinner.start(message);
        },
        stop: (message) => {
          spinner.stop(message);
        },
        fail: (message) => {
          spinner.error(message);
        },
      };
    },
    warn: (message) => {
      clack.log.warn(message);
    },
    cancel: (message) => {
      clack.cancel(message);
    },
    outro: (message) => {
      clack.outro(message);
    },
  };
}
