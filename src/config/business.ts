import { businessSchema, type BusinessConfig } from "./schema.ts";

/**
 * ✏️ Business rules: prices, commissions and time windows. Money is integer
 * poisha (৳1 = 100). Change here, not in code. See jotno-plan.md → Business model.
 */
/** Minutes a vet has to answer a paid chat or quick help before the owner gets their money back. */
const REPLY_MINUTES = 60;

const business: BusinessConfig = {
  consult: {
    // Launch offer: 10% for the first months to bring vets in (plan: 15–20% later).
    commissionBps: 1_000,
    openHours: 24,
    replyWindowMinutes: REPLY_MINUTES,
    // No reply after 15 minutes: the owner may wait, pick another vet (the money moves) or take it back.
    switchAfterMinutes: 15,
    // Or the owner waits longer for this vet: an hour at a time, the refund at most 4 hours after opening.
    extraWaitMinutes: 60,
    maxWaitMinutes: 240,
    transferHoldMinutes: 30,
    handoffGraceMinutes: 10,
    intakePhotos: 3,
    minFee: 10_000,
    maxFee: 300_000,
    call: { enabled: true, ringSeconds: 45, staleSeconds: 90, replySeconds: 30 },
    // About 180 KB a minute at 24 kbps: 2 minutes is a few hundred KB, far under the cap.
    voice: { enabled: true, maxSeconds: 120, minSeconds: 1, maxMb: 3 },
    // The vet sets a lower follow-up price within these limits: never free, Jotno keeps at least ৳20.
    followUp: {
      minShareBps: 3_000,
      minFee: 10_000,
      minDays: 3,
      maxDays: 30,
      defaultDays: 7,
      minCommission: 2_000,
      rxGraceDays: 3,
    },
  },
  appointment: { bookingFee: 5_000, daysAhead: 14, leadMinutes: 60, reminderHours: 3 },
  payout: { minimum: 50_000, weekday: 2 },
  featured: {
    packs: [
      { days: 7, price: 30_000 },
      { days: 30, price: 100_000 },
    ],
    maxPerDistrict: 3,
    bookAheadDays: 60,
  },
  shop: {
    deliveryInside: 6_000,
    deliveryOutside: 12_000,
    freeDeliveryFrom: 200_000,
    homeDistrictId: 47,
    galleryMax: 5,
    deliveryDays: { inside: { min: 1, max: 3 }, outside: { min: 2, max: 5 } },
    returnDays: 3,
  },
  // A vet's own codes: up to half off their chats, paid from the vet's share (Jotno's commission stays on the full fee).
  vetCoupon: { enabled: true, maxBps: 5_000, maxDays: 90, maxUses: 500, perVet: 20 },
  // ৳99 quick help: the vet gets ৳70, Jotno ৳29. No answer in time: free retry or money back.
  quick: {
    enabled: true,
    fee: 9_900,
    vetShare: 7_000,
    answerMinutes: REPLY_MINUTES,
    repushMinutes: 10,
    convertMinutes: 20,
    openMinutes: 120,
    ownerMessages: 6,
    photos: 3,
  },
  referral: {
    signupPoints: 5,
    firstPaidPoints: 25,
    welcomePoints: 20,
    signupMonthlyCap: 10,
    pointsExpireDays: 180,
    orderSpendBps: 500,
    commissionSpendBps: 5_000,
    vetOwnClientBps: 500,
    vetOwnClientLevel: "star",
    levels: { star: 3, gold: 10, platinum: 25 },
    multiplierBps: { star: 10_000, gold: 15_000, platinum: 20_000 },
    goldFeaturedDays: 7,
    watchPerDay: 5,
  },
  availableHours: 6,
  // "Busy for an hour", and offline for an hour after a chat went unanswered (not a penalty: owners see the truth).
  busyMinutes: 60,
  emergencyHotline: undefined,
};

export const businessConfig = businessSchema.parse(business);
