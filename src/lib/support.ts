/** Aura's own help desk. A delivery company answers for its own deliveries. */
export const SUPPORT_EMAIL = "support@auralr.com";
export const supportLink = (subject = "AuraSend help") => `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;

export type Report = { id: string; rideId: string; companyName: string; customerName: string; customerPhone: string; driverName: string; plate: string; destinationAddress: string; reason: string; message: string; status: "open" | "closed"; reply: string; createdAt: number; closedAt?: number };
export const REASONS: [string, string][] = [["late", "Late"], ["damaged", "Parcel damaged"], ["missing", "Something missing"], ["not_delivered", "Not delivered"], ["overcharged", "Asked for more money"], ["behaviour", "Rider behaviour"], ["other", "Something else"]];
export const reasonText = (reason: string) => REASONS.find(([k]) => k === reason)?.[1] ?? "Something else";
