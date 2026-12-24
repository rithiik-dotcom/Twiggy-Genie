export const ADDRESS_LABELS = ["home", "work", "other"] as const;
export type AddressLabel = (typeof ADDRESS_LABELS)[number];

export const ADDRESS_NAMES: Record<AddressLabel, string> = {
  home: "Home",
  work: "Work",
  other: "Other",
};
