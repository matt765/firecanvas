export const PROJECT_NAME_MIN = 2;
export const PROJECT_NAME_MAX = 64;
export const VARIANT_NAME_MIN = 1;
export const VARIANT_NAME_MAX = 96;
export const PAGE_NAME_MIN = 1;
export const PAGE_NAME_MAX = 64;

export const RESERVED_NAME_MESSAGE = "This name is reserved by Windows";

/**
 * Windows treats these as devices, with or without an extension, so a folder
 * or file named like one cannot be created or removed in the usual way.
 * https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file
 */
const RESERVED = /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])$/i;

export const isReservedName = (name: string): boolean =>
  RESERVED.test(name.split(".")[0].trim());
