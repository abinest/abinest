type DeviceInfo = Pick<Navigator, "userAgent" | "maxTouchPoints">;

export function isIos({ userAgent, maxTouchPoints }: DeviceInfo): boolean {
  // iPadOS sends a desktop Mac user agent by default; only the touch points tell them apart.
  return (
    /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes("Macintosh") && maxTouchPoints > 1)
  );
}

// Stops iOS zooming into focused fields. Not applied elsewhere: Android Chrome would also block pinch zoom.
export function limitViewportScaleOnIos(
  device: DeviceInfo,
  viewport: Pick<HTMLMetaElement, "content"> | null,
): void {
  if (viewport && isIos(device)) {
    viewport.content = `${viewport.content}, maximum-scale=1`;
  }
}
