// The preview page is for reviewing components; production only shows it on request.
export function isUiPreviewEnabled(env: { NODE_ENV?: string; NFV_UI_PREVIEW?: string }): boolean {
  return env.NODE_ENV !== "production" || env.NFV_UI_PREVIEW === "1";
}
