import { pack } from "./pack";

/** Text for the A+C redesign (ADR 0017): the companion's lines and new labels. */
export const ac = pack(
  {
    "ac.home.due": "{pet}'s {item} was due on {date}. A vet can help you catch up.",
    "ac.home.soon": "{pet}'s {item} is due on {date}. I'll remind you the day before.",
    "ac.home.allGood": "Everyone's care is up to date. I'll remind you before the next one.",
    "ac.home.noRecords": "Add {pet}'s vaccines and check-ups, and I'll remind you when each is due.",
    "ac.home.noPets": "Add your pet, and I'll keep track of vaccines and check-ups for you.",
    "ac.home.health": "Health",
    "ac.home.noRecordsTag": "No records",
    "ac.home.nextItem": "{item} · {date}",
    "ac.home.nothingDue": "Nothing due",
    "ac.home.nextVisit": "Next visit",
    "ac.home.morePets": "All pets",
    "ac.settings.themeHint": "Light, dark, or the same as your phone.",
  },
  {
    "ac.home.due": "{pet}-এর {item}-এর তারিখ ({date}) পেরিয়ে গেছে। একজন ভেট আপনাকে সাহায্য করতে পারবেন।",
    "ac.home.soon": "{pet}-এর {item} {date} তারিখে। আগের দিন আমি মনে করিয়ে দেব।",
    "ac.home.allGood": "সবার যত্ন ঠিকঠাক চলছে। পরেরটার আগে আমি মনে করিয়ে দেব।",
    "ac.home.noRecords": "{pet}-এর টিকা আর চেকআপ যোগ করুন, প্রতিটার সময় হলে আমি মনে করিয়ে দেব।",
    "ac.home.noPets": "আপনার পোষা প্রাণী যোগ করুন, টিকা আর চেকআপের হিসাব আমি রাখব।",
    "ac.home.health": "স্বাস্থ্য",
    "ac.home.noRecordsTag": "রেকর্ড নেই",
    "ac.home.nextItem": "{item} · {date}",
    "ac.home.nothingDue": "এখন কিছু বাকি নেই",
    "ac.home.nextVisit": "পরের ভিজিট",
    "ac.home.morePets": "সব পোষা প্রাণী",
    "ac.settings.themeHint": "লাইট, ডার্ক, নাকি আপনার ফোনের মতো।",
  },
);
