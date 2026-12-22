/// <reference path="../.astro/types.d.ts" />

interface Window {
  fcDialog?: import("@/scripts/common/global-api").FcDialog;
  fcToast?: import("@/scripts/common/global-api").FcToast;
  fcCodeView?: import("@/scripts/common/global-api").FcCodeView;
  fcShareProject?: import("@/scripts/common/global-api").FcShareProject;
  fcShareVariant?: import("@/scripts/common/global-api").FcShareVariant;
  fcDesignSystem?: import("@/scripts/common/global-api").FcDesignSystem;
  fcPagination?: import("@/scripts/common/global-api").FcPagination;
  fcSettingsDefaults?: import("@/utils/settings-defaults").SettingsDefaults;
}
