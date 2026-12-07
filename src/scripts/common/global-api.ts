export interface FcDialogOptions {
  title?: string;
  text?: string;
  label?: string;
  value?: string;
  choices?: { value: string; label: string }[];
  suffix?: string;
  /** Paths shown under the text, each in its own box with a copy button. */
  paths?: { label: string; value: string }[];
  maxLength?: number;
  confirmLabel?: string;
  danger?: boolean;
  dismissOnly?: boolean;
  /** A long text gets a wider box. */
  wide?: boolean;
  onConfirm?: (
    value: string,
  ) => string | null | undefined | Promise<string | null | undefined>;
  onCancel?: () => void;
}

export interface FcDialog {
  open: (config: FcDialogOptions) => Promise<boolean>;
}

export interface FcToast {
  (message: string, tone?: string): void;
  afterReload: (message: string) => void;
}

export interface FcCodeView {
  open: (target: {
    slug: string;
    file: string;
    path?: string;
    page?: string;
  }) => void;
}

export interface FcShareProject {
  open: (target: {
    slug: string;
    name?: string;
    path?: string;
    page?: string;
  }) => void;
}

export interface FcShareVariant {
  open: (target: {
    slug: string;
    file: string;
    path?: string;
    width?: number | string;
    height?: number | string;
    screenHeight?: number | string;
    page?: string;
  }) => void;
}

export interface FcDesignSystem {
  open: () => void;
}

export interface FcPagination {
  render: (page: number, pages: number, arrangeable?: boolean) => void;
}
