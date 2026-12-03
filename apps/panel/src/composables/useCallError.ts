import { useI18n } from "vue-i18n";

import { useErrorMessage } from "@/composables/useErrorMessage";
import {
  AudioDeviceError,
  CameraError,
  MicrophoneUnavailableError,
  ScreenShareError,
} from "@/lib/call-media";
import { normalizeError } from "@/lib/problem-detail";

export function useCallError(): { callErrorMessage: (error: unknown) => string } {
  const { t } = useI18n();
  const { messageFor } = useErrorMessage();

  function callErrorMessage(error: unknown): string {
    if (error instanceof MicrophoneUnavailableError) {
      return t("calls.micUnavailable");
    }
    if (error instanceof AudioDeviceError) {
      return error.kind === "audioinput"
        ? t("calls.devices.microphoneFailed")
        : t("calls.devices.speakerFailed");
    }
    if (error instanceof ScreenShareError) {
      return t("calls.screen.failed");
    }
    if (error instanceof CameraError) {
      return t("calls.camera.failed");
    }
    // Anything that is not an API response came from setting up the audio connection.
    return normalizeError(error).code === "unknown" ? t("calls.connectFailed") : messageFor(error);
  }

  return { callErrorMessage };
}
